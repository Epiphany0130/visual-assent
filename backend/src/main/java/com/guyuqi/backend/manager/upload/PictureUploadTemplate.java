package com.guyuqi.backend.manager.upload;

import cn.hutool.core.collection.CollUtil;
import cn.hutool.core.date.DateUtil;
import cn.hutool.core.io.FileUtil;
import cn.hutool.core.util.NumberUtil;
import cn.hutool.core.util.RandomUtil;
import cn.hutool.core.util.StrUtil;
import cn.hutool.http.HttpResponse;
import cn.hutool.http.HttpStatus;
import cn.hutool.http.HttpUtil;
import cn.hutool.http.Method;
import com.guyuqi.backend.config.CosClientConfig;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.exception.ThrowUtils;
import com.guyuqi.backend.manager.CosManager;
import com.guyuqi.backend.model.dto.file.UploadPictureResult;
import com.guyuqi.backend.service.AiService;
import com.guyuqi.backend.service.CreditService;
import com.guyuqi.backend.utils.ColorSimilarUtils;
import com.qcloud.cos.exception.CosServiceException;
import com.qcloud.cos.model.PutObjectResult;
import com.qcloud.cos.model.ciModel.persistence.CIObject;
import com.qcloud.cos.model.ciModel.persistence.ImageInfo;
import com.qcloud.cos.model.ciModel.persistence.ProcessResults;
import jakarta.annotation.Resource;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import cn.hutool.json.JSONUtil;

import java.io.File;
import java.net.MalformedURLException;
import java.net.URL;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Map;

@Service
@Slf4j
public abstract class PictureUploadTemplate {
  
    @Resource
    private CosClientConfig cosClientConfig;
  
    @Resource
    private CosManager cosManager;

    @Resource
    private AiService aiService;

    @Resource
    private CreditService credits;

    /**
     * 模板方法 定义上传流程
     *
     * @param inputSource 输入源
     * @param uploadPathPrefix 上传路径前缀
     * @return 图片上传结果
     */
    public UploadPictureResult uploadPicture(Object inputSource, String uploadPathPrefix) {
        return uploadPicture(inputSource, uploadPathPrefix, null);
    }

    /**
     * 模板方法 定义上传流程（支持盲水印）
     *
     * @param inputSource   输入源
     * @param uploadPathPrefix 上传路径前缀
     * @param watermarkText 盲水印文字内容（如用户 ID），为 null 则不添加盲水印
     * @return 图片上传结果
     */
    public UploadPictureResult uploadPicture(Object inputSource, String uploadPathPrefix, String watermarkText) {
        return uploadPicture(inputSource, uploadPathPrefix, watermarkText, null);
    }

    public UploadPictureResult uploadPicture(Object inputSource, String uploadPathPrefix,
                                             String watermarkText, Long analysisUserId) {
        // 校验图片
        validPicture(inputSource);
        // 图片上传地址
        String uuid = RandomUtil.randomString(16);
        String originFilename = getOriginalFilename(inputSource);
        String uploadFilename = String.format("%s_%s.%s", DateUtil.formatDate(new Date()), uuid,
                FileUtil.getSuffix(originFilename));
        String uploadPath = String.format("/%s/%s", uploadPathPrefix, uploadFilename);
        File file = null;
        try {
            // 创建临时文件
            file = File.createTempFile(uploadPath, null);
            // 处理文件来源
            processFile(inputSource, file);
            // 上传图片（附带盲水印）
            PutObjectResult putObjectResult = cosManager.putPictureObject(uploadPath, file, watermarkText);
            // 获取图片信息对象
            ImageInfo imageInfo = putObjectResult.getCiUploadResult().getOriginalInfo().getImageInfo();
            // 获取图片处理结果
            ProcessResults processResults = putObjectResult.getCiUploadResult().getProcessResults();
            List<CIObject> objectList = processResults == null ? null : processResults.getObjectList();
            UploadPictureResult result;
            if (CollUtil.isNotEmpty(objectList)) {
                // 获取压缩之后得到的文件信息
                CIObject compressedCiobject = objectList.get(0);
                // 缩略图默认等于原图
                CIObject thumbnailCiObject = compressedCiobject;
                // 如果有缩略图，则获取缩略图的信息
                if (objectList.size() > 1) {
                    thumbnailCiObject = objectList.get(1);
                }
                // 封装压缩图的返回结果
                result = buildResult(originFilename, compressedCiobject, thumbnailCiObject);
            } else {
                result = buildResult(imageInfo, originFilename, file, uploadPath);
            }

            Map<String, String> aiInsight = analysisUserId == null ? Map.of()
                    : analyzeUpload(analysisUserId, file, uploadPath, result, CollUtil.isNotEmpty(objectList));
            // AI 不可用或返回非法颜色时，仍以本地量化结果支持按色检索。
            String dominantColorHex = ColorSimilarUtils.normalizeHex(aiInsight.get("dominantHex"));
            if (dominantColorHex == null) {
                dominantColorHex = ColorSimilarUtils.extractDominantColorHex(file);
            }
            result.setDominantColor(StrUtil.blankToDefault(aiInsight.get("dominantColor"), dominantColorHex));
            result.setDominantColorHex(dominantColorHex);
            result.setColorInfo(aiInsight.get("colorInfo"));
            result.setAiAnalysis(aiInsight.get("aiAnalysis"));
            return result;
        } catch (Exception e) {
            log.error("图片上传到对象存储失败", e);
            if (e instanceof CosServiceException cosServiceException) {
                // 凭证失效/权限不足时给出可操作的提示，避免前端只看到“上传失败”。
                int statusCode = cosServiceException.getStatusCode();
                if (statusCode == 401 || statusCode == 403) {
                    throw new BusinessException(ErrorCode.SYSTEM_ERROR,
                            "对象存储访问被拒绝，请检查 COS 凭证配置");
                }
            }
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, "上传失败");
        } finally {
            this.deleteTempFile(file);
        }
    }

    private Map<String, String> analyzeUpload(long userId, File file, String key,
                                              UploadPictureResult result, boolean hasProcessedImage) {
        try {
            return credits.charge(userId, CreditService.Action.IMAGE_ANALYSIS, () -> {
                if (hasProcessedImage) {
                    List<String> labels = cosManager.detectImageLabel(key);
                    if (!labels.isEmpty()) {
                        result.setTags(JSONUtil.toJsonStr(labels));
                    }
                    result.setOcrResult(cosManager.recognizeText(key));
                }
                return aiService.analyzeImage(file, result.getUrl());
            }, insight -> insight.containsKey("aiAnalysis")
                    || StrUtil.isNotBlank(result.getTags()) || StrUtil.isNotBlank(result.getOcrResult()));
        } catch (BusinessException e) {
            if (e.getCode() != ErrorCode.INSUFFICIENT_CREDITS.getCode()) {
                throw e;
            }
            return Map.of();
        }
    }

    private UploadPictureResult buildResult(ImageInfo imageInfo, String originFilename, File file, String uploadPath) {
        UploadPictureResult uploadPictureResult = new UploadPictureResult();
        int picWidth = imageInfo.getWidth();
        int picHeight = imageInfo.getHeight();
        double picScale = NumberUtil.round(picWidth * 1.0 / picHeight, 2).doubleValue();
        uploadPictureResult.setPicName(FileUtil.mainName(originFilename));
        uploadPictureResult.setPicWidth(picWidth);
        uploadPictureResult.setPicHeight(picHeight);
        uploadPictureResult.setPicScale(picScale);
        uploadPictureResult.setPicFormat(imageInfo.getFormat());
        uploadPictureResult.setPicSize(FileUtil.size(file));
        uploadPictureResult.setUrl(pictureUrl(uploadPath));
        return uploadPictureResult;
    }

    private UploadPictureResult buildResult(String originFilename, CIObject compressedCiObject, CIObject thumbnailCiObject) {
        UploadPictureResult uploadPictureResult = new UploadPictureResult();
        int picWidth = compressedCiObject.getWidth();
        int picHeight = compressedCiObject.getHeight();
        double picScale = NumberUtil.round(picWidth * 1.0 / picHeight, 2).doubleValue();
        uploadPictureResult.setPicName(FileUtil.mainName(originFilename));
        uploadPictureResult.setPicWidth(picWidth);
        uploadPictureResult.setPicHeight(picHeight);
        uploadPictureResult.setPicScale(picScale);
        uploadPictureResult.setPicFormat(compressedCiObject.getFormat());
        uploadPictureResult.setPicSize(compressedCiObject.getSize().longValue());
        // 设置图片为压缩后的地址
        uploadPictureResult.setUrl(pictureUrl(compressedCiObject.getKey()));
        // 设置缩略图
        uploadPictureResult.setThumbnailUrl(pictureUrl(thumbnailCiObject.getKey()));
        return uploadPictureResult;
    }

    private String pictureUrl(String key) {
        return StrUtil.removeSuffix(cosClientConfig.getHost(), "/") + "/" + StrUtil.removePrefix(key, "/");
    }

    /**
     * 删除临时文件
     */
    public void deleteTempFile(File file) {
        if (file == null) {
            return;
        }
        // 删除临时文件
        boolean deleteResult = file.delete();
        if (!deleteResult) {
            log.error("file delete error, filepath = {}", file.getAbsolutePath());
        }
    }

    /**
     * 处理输入源并生成本地临时文件
     *
     * @param inputSource 输入源
     */
    protected abstract void processFile(Object inputSource, File file) throws Exception;

    /**
     * 获取输入源的原始文件名
     *
     * @param inputSource 输入源
     * @return 原始文件名
     */
    protected abstract String getOriginalFilename(Object inputSource);

    /**
     * 校验输入源
     *
     * @param inputSource 输入源
     */
    protected abstract void validPicture(Object inputSource);
}