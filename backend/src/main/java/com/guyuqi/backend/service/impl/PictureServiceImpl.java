package com.guyuqi.backend.service.impl;

import cn.hutool.core.collection.CollUtil;
import cn.hutool.core.date.DateUtil;
import cn.hutool.core.util.ObjUtil;
import cn.hutool.core.util.StrUtil;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.exception.ThrowUtils;
import com.guyuqi.backend.manager.CosManager;
import com.guyuqi.backend.manager.auth.SpaceUserAuthManager;
import com.guyuqi.backend.manager.auth.model.SpaceUserPermissionConstant;
import com.guyuqi.backend.manager.FileManager;
import com.guyuqi.backend.manager.upload.FilePictureUpload;
import com.guyuqi.backend.manager.upload.PictureUploadTemplate;
import com.guyuqi.backend.manager.upload.UrlPictureUpload;
import com.guyuqi.backend.model.dto.file.UploadPictureResult;
import com.guyuqi.backend.model.dto.picture.PictureBatchUploadRequest;
import com.guyuqi.backend.model.dto.picture.PictureQueryRequest;
import com.guyuqi.backend.model.dto.picture.PictureReviewRequest;
import com.guyuqi.backend.model.dto.picture.PictureUploadByBatchRequest;
import com.guyuqi.backend.model.dto.picture.PictureUploadRequest;
import com.guyuqi.backend.model.entity.Picture;
import com.guyuqi.backend.model.entity.Space;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.model.enums.PictureReviewStatusEnum;
import com.guyuqi.backend.model.vo.picture.PictureVO;
import com.guyuqi.backend.model.vo.user.UserVO;
import com.guyuqi.backend.model.dto.log.LogAddRequest;
import com.guyuqi.backend.service.LogService;
import com.guyuqi.backend.service.PictureService;
import com.guyuqi.backend.mapper.PictureMapper;
import com.guyuqi.backend.service.SpaceService;
import com.guyuqi.backend.service.UserService;
import com.guyuqi.backend.utils.ColorSimilarUtils;
import org.springframework.context.annotation.Lazy;
import jakarta.annotation.Resource;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import net.bytebuddy.implementation.bytecode.Throw;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.select.Elements;
import org.springframework.beans.BeanUtils;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.awt.*;
import java.io.IOException;
import java.util.*;
import java.util.List;
import java.util.stream.Collectors;

/**
* @author guyuqi
* @description 针对表【picture(图片)】的数据库操作Service实现
* @createDate 2026-06-09 08:44:37
*/
@Slf4j
@Service
public class PictureServiceImpl extends ServiceImpl<PictureMapper, Picture>
    implements PictureService{

    @Resource
    private UserService userService;

    @Lazy
    @Resource
    private SpaceService spaceService;

    @Resource
    private FilePictureUpload filePictureUpload;

    @Resource
    private UrlPictureUpload urlPictureUpload;

    @Resource
    private CosManager cosManager;

    @Resource
    private TransactionTemplate transactionTemplate;

    @Resource
    private LogService logService;

    @Resource
    private SpaceUserAuthManager spaceUserAuthManager;

    /**
     * 上传图片
     *
     * @param inputSource 输入流
     * @param pictureUploadRequest 图片上传请求对象
     * @param loginUser 登录用户信息
     * @return 图片视图对象
     */
    @Override
    public PictureVO uploadPicture(Object inputSource, PictureUploadRequest pictureUploadRequest, User loginUser) {
        ThrowUtils.throwIf(loginUser == null, ErrorCode.NO_AUTH_ERROR);
        // 校验空间是否存在
        Long spaceId = null;
        if (pictureUploadRequest != null) {
            spaceId = pictureUploadRequest.getSpaceId();
        }
        if (spaceId != null) {
            Space space = spaceService.getById(spaceId);
            ThrowUtils.throwIf(space == null, ErrorCode.NOT_FOUND_ERROR, "空间不存在");
            // 与 @SaSpaceCheckPermission 保持一致：空间 owner/admin/editor 均拥有 picture:upload。
            List<String> permissionList = spaceUserAuthManager.getPermissionList(space, loginUser);
            ThrowUtils.throwIf(!permissionList.contains(SpaceUserPermissionConstant.PICTURE_UPLOAD),
                    ErrorCode.NO_AUTH_ERROR, "没有空间上传权限");
            // 校验额度
            ThrowUtils.throwIf(space.getTotalCount() >= space.getMaxCount(),
                    ErrorCode.OPERATION_ERROR, "空间条数不足");
            ThrowUtils.throwIf(space.getTotalSize() >= space.getMaxSize(),
                    ErrorCode.OPERATION_ERROR, "空间大小不足");
        }
        // 用于判断是新增还是更新图片
        Long pictureId;
        if (pictureUploadRequest != null) {
            pictureId = pictureUploadRequest.getId();
        } else {
            pictureId = null;
        }
        Picture oldPicture;
        // 如果是更新图片，需要校验图片是否存在
        if (pictureId != null) {
            oldPicture = this.getById(pictureId);
            ThrowUtils.throwIf(oldPicture == null, ErrorCode.NOT_FOUND_ERROR, "图片不存在");
            // 仅本人或管理员可编辑
            ThrowUtils.throwIf(!oldPicture.getUserId().equals(loginUser.getId()) && !userService.isAdmin(loginUser),
                    ErrorCode.NO_AUTH_ERROR, "仅本人和管理员可编辑");
            // 校验空间是否一致
            // 没传 spaceId，则复用原有的 spaceId
            if(spaceId == null) {
                if(oldPicture.getSpaceId() != null) {
                    spaceId = oldPicture.getSpaceId();
                }
            } else {
                // 传了 spaceId，必须和原图保持一致
                ThrowUtils.throwIf(ObjUtil.notEqual(spaceId, oldPicture.getSpaceId()), ErrorCode.PARAMS_ERROR, "空间 id 不一致");
            }
        } else {
            oldPicture = null;
        }
        // 上传图片，得到信息
        // 按照用户 id 划分目录 => 按照空间划分目录
        String uploadPathPrefix;
        if(spaceId == null) {
            uploadPathPrefix = String.format("public/%s", loginUser.getId());
        }  else {
            uploadPathPrefix = String.format("space/%s", spaceId);
        }
        // 根据 inputSource 的类型，区分上传方式
        PictureUploadTemplate pictureUploadTemplate = filePictureUpload;
        if(inputSource instanceof String) {
            pictureUploadTemplate = urlPictureUpload;
        }
        // 更改为使用模板上传（附带用户 ID 盲水印）
        UploadPictureResult uploadPictureResult = pictureUploadTemplate.uploadPicture(inputSource, uploadPathPrefix, String.valueOf(loginUser.getId()));
        // 构造要入库的图片信息
        Picture picture = new Picture();
        picture.setUrl(uploadPictureResult.getUrl());
        picture.setThumbnailUrl(uploadPictureResult.getThumbnailUrl());
        picture.setTags(uploadPictureResult.getTags());
        picture.setOcrResult(uploadPictureResult.getOcrResult());
        picture.setDominantColor(uploadPictureResult.getDominantColor());
        picture.setDominantColorHex(uploadPictureResult.getDominantColorHex());
        picture.setColorInfo(uploadPictureResult.getColorInfo());
        picture.setAiAnalysis(uploadPictureResult.getAiAnalysis());
        // 支持外层传递图片名称
        String picName = uploadPictureResult.getPicName();
        if(pictureUploadRequest != null && StrUtil.isNotBlank(pictureUploadRequest.getPicName())) {
            picName = pictureUploadRequest.getPicName();
        }
        picture.setName(picName);
        picture.setPicSize(uploadPictureResult.getPicSize());
        picture.setPicWidth(uploadPictureResult.getPicWidth());
        picture.setPicHeight(uploadPictureResult.getPicHeight());
        picture.setPicScale(uploadPictureResult.getPicScale());
        picture.setPicFormat(uploadPictureResult.getPicFormat());
        picture.setUserId(loginUser.getId());
        // 补充审核参数
        fillReviewParams(picture, loginUser);
        picture.setSpaceId(spaceId);
        // 如果 pictureId 不为空，表示更新，否则是新增
        if (pictureId != null) {
            // 如果是更新，需要补充 id 和编辑时间
            picture.setId(pictureId);
            picture.setEditTime(new Date());
        }
        // 开启事务：保存图片 + 更新额度
        Long finalSpaceId = spaceId;
        transactionTemplate.execute(status -> {
            // 1. 保存图片
            boolean result = this.saveOrUpdate(picture);
            ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR, "图片上传失败");

            // 2. 更新空间额度
            if (finalSpaceId != null) {
                boolean update;
                if (pictureId != null) {
                    // 更新图片：totalSize 加差值，totalCount 不变
                    update = spaceService.lambdaUpdate()
                            .eq(Space::getId, finalSpaceId)
                            .setSql("totalSize = totalSize - " + oldPicture.getPicSize() + " + " + picture.getPicSize())
                            .update();
                } else {
                    // 新增图片：totalSize 加新大小，totalCount + 1
                    update = spaceService.lambdaUpdate()
                            .eq(Space::getId, finalSpaceId)
                            .setSql("totalSize = totalSize + " + picture.getPicSize())
                            .setSql("totalCount = totalCount + 1")
                            .update();
                }
                ThrowUtils.throwIf(!update, ErrorCode.OPERATION_ERROR, "额度更新失败");
            }
            return picture;
        });
        // 更新时清理旧文件
        if (oldPicture != null) {
            clearPictureFile(oldPicture);
        }
        // 记录上传日志
        LogAddRequest logAddRequest = new LogAddRequest();
        logAddRequest.setUserId(loginUser.getId());
        logAddRequest.setUserName(loginUser.getUserName());
        logAddRequest.setOperationType("upload");
        logAddRequest.setTargetType("picture");
        logAddRequest.setTargetId(picture.getId());
        logAddRequest.setTargetName(picture.getName());
        logAddRequest.setSpaceId(spaceId);
        logAddRequest.setStatus(1);
        logService.addLog(logAddRequest);
        return PictureVO.objToVo(picture);
    }

    /**
     * 构造图片查询条件
     *
     * @param pictureQueryRequest 图片查询请求对象
     * @return 图片查询条件包装器
     */
    @Override
    public QueryWrapper<Picture> getQueryWrapper(PictureQueryRequest pictureQueryRequest) {
        QueryWrapper<Picture> queryWrapper = new QueryWrapper<>();
        if (pictureQueryRequest == null) {
            return queryWrapper;
        }
        // 从对象中取值
        Long id = pictureQueryRequest.getId();
        String name = pictureQueryRequest.getName();
        String introduction = pictureQueryRequest.getIntroduction();
        String category = pictureQueryRequest.getCategory();
        List<String> tags = pictureQueryRequest.getTags();
        Long picSize = pictureQueryRequest.getPicSize();
        Integer picWidth = pictureQueryRequest.getPicWidth();
        Integer picHeight = pictureQueryRequest.getPicHeight();
        Double picScale = pictureQueryRequest.getPicScale();
        String picFormat = pictureQueryRequest.getPicFormat();
        String searchText = pictureQueryRequest.getSearchText();
        Long userId = pictureQueryRequest.getUserId();
        String sortField = pictureQueryRequest.getSortField();
        String sortOrder = pictureQueryRequest.getSortOrder();
        Integer reviewStatus = pictureQueryRequest.getReviewStatus();
        String reviewMessage = pictureQueryRequest.getReviewMessage();
        Long reviewerId = pictureQueryRequest.getReviewerId();
        String dominantColor = pictureQueryRequest.getDominantColor();
        Long spaceId = pictureQueryRequest.getSpaceId();
        boolean nullSpaceId = pictureQueryRequest.isNullSpaceId();

        // 从多字段中搜索
        if (StrUtil.isNotBlank(searchText)) {
            // 需要拼接查询条件
            queryWrapper.and(qw -> qw.like("name", searchText)
                    .or()
                    .like("introduction", searchText)
                    .or()
                    .like("ocrResult", searchText)
                    .or()
                    .like("dominantColor", searchText)
                    .or()
                    .like("tags", searchText)
            );
        }
        queryWrapper.eq(ObjUtil.isNotEmpty(id), "id", id);
        queryWrapper.eq(ObjUtil.isNotEmpty(userId), "userId", userId);
        queryWrapper.like(StrUtil.isNotBlank(name), "name", name);
        queryWrapper.like(StrUtil.isNotBlank(introduction), "introduction", introduction);
        queryWrapper.like(StrUtil.isNotBlank(picFormat), "picFormat", picFormat);
        queryWrapper.eq(StrUtil.isNotBlank(category), "category", category);
        queryWrapper.eq(ObjUtil.isNotEmpty(picWidth), "picWidth", picWidth);
        queryWrapper.eq(ObjUtil.isNotEmpty(picHeight), "picHeight", picHeight);
        queryWrapper.eq(ObjUtil.isNotEmpty(picSize), "picSize", picSize);
        queryWrapper.eq(ObjUtil.isNotEmpty(picScale), "picScale", picScale);
        queryWrapper.eq(ObjUtil.isNotEmpty(reviewStatus), "reviewStatus", reviewStatus);
        queryWrapper.like(StrUtil.isNotBlank(reviewMessage), "reviewMessage", reviewMessage);
        queryWrapper.eq(ObjUtil.isNotEmpty(reviewerId), "reviewerId", reviewerId);
        queryWrapper.eq(StrUtil.isNotBlank(dominantColor), "dominantColor", dominantColor);
        queryWrapper.eq(ObjUtil.isNotEmpty(spaceId), "spaceId", spaceId);
        queryWrapper.isNull(nullSpaceId, "spaceId");
        // JSON 数组查询
        if (CollUtil.isNotEmpty(tags)) {
            for (String tag : tags) {
                queryWrapper.apply("JSON_CONTAINS(tags, {0})", "\"" + tag + "\"");
            }
        }
        // 排序
        queryWrapper.orderBy(StrUtil.isNotEmpty(sortField), sortOrder.equals("ascend"), sortField);
        return queryWrapper;
    }

    /**
     * 获取图片视图对象
     *
     * @param picture 图片实体对象
     * @param request HTTP 请求对象
     * @return 图片视图对象
     */
    @Override
    public PictureVO getPictureVO(Picture picture, HttpServletRequest request) {
        // 对象转封装类
        PictureVO pictureVO = PictureVO.objToVo(picture);
        // 关联查询用户信息
        Long userId = picture.getUserId();
        if (userId != null && userId > 0) {
            User user = userService.getById(userId);
            UserVO userVO = userService.getUserVO(user);
            pictureVO.setUser(userVO);
        }
        return pictureVO;
    }

    /**
     * 分页获取图片封装
     *
     * @param picturePage 图片分页对象
     * @param request HTTP 请求对象
     * @return 图片视图对象分页
     */
    @Override
    public Page<PictureVO> getPictureVOPage(Page<Picture> picturePage, HttpServletRequest request) {
        List<Picture> pictureList = picturePage.getRecords();
        Page<PictureVO> pictureVOPage = new Page<>(picturePage.getCurrent(), picturePage.getSize(), picturePage.getTotal());
        if (CollUtil.isEmpty(pictureList)) {
            return pictureVOPage;
        }
        // 对象列表 => 封装对象列表
        List<PictureVO> pictureVOList = pictureList.stream().map(PictureVO::objToVo).collect(Collectors.toList());
        // 1. 关联查询用户信息
        Set<Long> userIdSet = pictureList.stream().map(Picture::getUserId).collect(Collectors.toSet());
        Map<Long, List<User>> userIdUserListMap = userService.listByIds(userIdSet).stream()
                .collect(Collectors.groupingBy(User::getId));
        // 2. 填充信息
        pictureVOList.forEach(pictureVO -> {
            Long userId = pictureVO.getUserId();
            User user = null;
            if (userIdUserListMap.containsKey(userId)) {
                user = userIdUserListMap.get(userId).get(0);
            }
            pictureVO.setUser(userService.getUserVO(user));
        });
        pictureVOPage.setRecords(pictureVOList);
        return pictureVOPage;
    }

    /**
     * 图片校验
     *
     * @param picture 图片实体对象
     */
    @Override
    public void validPicture(Picture picture) {
        ThrowUtils.throwIf(picture == null, ErrorCode.PARAMS_ERROR);
        // 从对象中取值
        Long id = picture.getId();
        String url = picture.getUrl();
        String introduction = picture.getIntroduction();
        // 修改数据时，id 不能为空，有参数则校验
        ThrowUtils.throwIf(ObjUtil.isNull(id), ErrorCode.PARAMS_ERROR, "id 不能为空");
        if (StrUtil.isNotBlank(url)) {
            ThrowUtils.throwIf(url.length() > 1024, ErrorCode.PARAMS_ERROR, "url 过长");
        }
        if (StrUtil.isNotBlank(introduction)) {
            ThrowUtils.throwIf(introduction.length() > 800, ErrorCode.PARAMS_ERROR, "简介过长");
        }
    }

    /**
     * 图片审核
     *
     * @param pictureReviewRequest 图片审核请求对象
     * @param loginUser            登录用户信息
     */
    @Override
    public void doPictureReview(PictureReviewRequest pictureReviewRequest, User loginUser) {
        // 校验参数
        ThrowUtils.throwIf(pictureReviewRequest == null, ErrorCode.PARAMS_ERROR);
        Long id = pictureReviewRequest.getId();
        Integer reviewStatus = pictureReviewRequest.getReviewStatus();
        PictureReviewStatusEnum reviewStatusEnum = PictureReviewStatusEnum.getEnumByValue(reviewStatus);
        String reviewMessage = pictureReviewRequest.getReviewMessage();
        ThrowUtils.throwIf(id == null
                        || reviewStatusEnum == null
                        || PictureReviewStatusEnum.REVIEWING.equals(reviewStatusEnum)
                , ErrorCode.PARAMS_ERROR);

        // 判断图片是否存在
        Picture oldPicture = this.getById(id);
        ThrowUtils.throwIf(oldPicture == null, ErrorCode.NOT_FOUND_ERROR);
        // 已是该状态
        ThrowUtils.throwIf(oldPicture.getReviewStatus().equals(reviewStatus)
                , ErrorCode.PARAMS_ERROR, "请勿重复审核");
        // 更新审核状态
        Picture updatePicture = new Picture();
        BeanUtils.copyProperties(pictureReviewRequest, updatePicture);
        updatePicture.setReviewerId(loginUser.getId());
        updatePicture.setReviewTime(new Date());
        boolean result = this.updateById(updatePicture);
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR);
        // 记录审核日志
        LogAddRequest logAddRequest = new LogAddRequest();
        logAddRequest.setUserId(loginUser.getId());
        logAddRequest.setUserName(loginUser.getUserName());
        logAddRequest.setOperationType("approve");
        logAddRequest.setTargetType("picture");
        logAddRequest.setTargetId(oldPicture.getId());
        logAddRequest.setTargetName(oldPicture.getName());
        logAddRequest.setStatus(1);
        logService.addLog(logAddRequest);
    }

    /**
     * 补充审核参数
     *
     * @param picture   图片
     * @param loginUser 当前登录用户
     */
    @Override
    public void fillReviewParams(Picture picture, User loginUser) {
        if (userService.isAdmin(loginUser)) {
            // 管理员自动过审
            picture.setReviewStatus(PictureReviewStatusEnum.PASS.getValue());
            picture.setReviewerId(loginUser.getId());
            picture.setReviewMessage("管理员自动过审");
            picture.setReviewTime(new Date());
        } else {
            // 非管理员，创建或编辑都要改为待审核
            picture.setReviewStatus(PictureReviewStatusEnum.REVIEWING.getValue());
        }
    }

    /**
     * 批量抓取和创建图片
     *
     * @param pictureUploadByBatchRequest 批量图片抓取请求对象
     * @param loginUser 登录用户信息
     * @return 成功创建的图片数
     */
    @Override
    public Integer uploadPictureByBatch(PictureUploadByBatchRequest pictureUploadByBatchRequest, User loginUser) {
        // 校验参数
        String searchText = pictureUploadByBatchRequest.getSearchText();
        Integer count = pictureUploadByBatchRequest.getCount();
        ThrowUtils.throwIf(count > 30, ErrorCode.PARAMS_ERROR, "批量上传数量不能超过 30");
        String namePrefix = pictureUploadByBatchRequest.getNamePrefix();
        // 名称前缀默认等于搜索关键词
        if(StrUtil.isBlank(namePrefix)) {
            namePrefix = searchText;
        }
        // 抓取内容
        String fetchUrl = String.format("https://cn.bing.com/images/search?q=%s&mmasync=1", searchText);
        Document document;
        try {
            document = Jsoup.connect(fetchUrl).get();
        } catch (IOException e) {
            log.error("获取页面失败", e);
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "获取页面失败");
        }
        Element div = document.getElementsByClass("dgControl").first();
        if(ObjUtil.isNull(div)) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "获取元素失败");
        }
        Elements imgElementList = div.select("img.mimg");
        int uploadCount = 0;
        for (Element imgElement : imgElementList) {
            String fileUrl = imgElement.attr("src");
            if(StrUtil.isBlank(fileUrl)) {
                log.info("当前链接为空，已跳过: {}", fileUrl);
                continue;
            }
            // 处理图片上传地址，防止出现转义问题
            int questionMarkIndex = fileUrl.indexOf("?");
            if(questionMarkIndex > -1) {
                fileUrl = fileUrl.substring(0, questionMarkIndex);
            }
            // 上传图片
            PictureUploadRequest pictureUploadRequest = new PictureUploadRequest();
            pictureUploadRequest.setFileUrl(fileUrl);
            if(StrUtil.isNotBlank(namePrefix)) {
                // 名称前缀_上传人_日期_序号
                pictureUploadRequest.setPicName(namePrefix + "_" + loginUser.getUserName() + "_" + DateUtil.formatDate(new Date()) + "_" + (uploadCount + 1));
            }
            try {
                PictureVO pictureVO = this.uploadPicture(fileUrl, pictureUploadRequest, loginUser);
                log.info("图片上传成功，id = {}", pictureVO.getId());
                uploadCount++;
            } catch (Exception e) {
                log.error("图片上传失败", e);
                continue;
            }
            if(uploadCount >= count) {
                break;
            }
        }
        return uploadCount;
    }

    /**
     * 批量上传图片（本地文件），自动按规范命名
     * 命名规则：项目名称_上传人_日期_序号
     *
     * @param files 上传的图片文件数组
     * @param pictureBatchUploadRequest 批量上传请求对象
     * @param loginUser 登录用户信息
     * @return 成功上传的图片视图对象列表
     */
    @Override
    public List<PictureVO> uploadPictureByFiles(MultipartFile[] files,
                                                PictureBatchUploadRequest pictureBatchUploadRequest,
                                                User loginUser) {
        ThrowUtils.throwIf(files == null || files.length == 0, ErrorCode.PARAMS_ERROR, "上传文件不能为空");
        ThrowUtils.throwIf(pictureBatchUploadRequest == null, ErrorCode.PARAMS_ERROR, "请求参数不能为空");
        // 项目名称只用于命名前缀，未填写时使用默认值，避免前端单文件上传被 40000 拦截。
        String projectName = StrUtil.blankToDefault(pictureBatchUploadRequest.getProjectName(), "未命名项目");
        Long spaceId = pictureBatchUploadRequest.getSpaceId();
        String userName = loginUser.getUserName();
        String dateStr = DateUtil.formatDate(new Date());
        // 查询当天该用户已上传的图片数量，作为起始序号
        long todayCount = this.lambdaQuery()
                .eq(Picture::getUserId, loginUser.getId())
                .ge(Picture::getCreateTime, DateUtil.beginOfDay(new Date()))
                .count();
        List<PictureVO> result = new java.util.ArrayList<>();
        int uploadCount = 0;
        String firstErrorMessage = null;
        for (int i = 0; i < files.length; i++) {
            MultipartFile file = files[i];
            // 跳过空文件
            if (file == null || file.isEmpty()) {
                log.info("第 {} 个文件为空，已跳过", i + 1);
                if (firstErrorMessage == null) {
                    firstErrorMessage = "上传文件不能为空";
                }
                continue;
            }
            // 构造文件名：项目名称_上传人_日期_序号
            String picName = projectName + "_" + userName + "_" + dateStr + "_" + (todayCount + uploadCount + 1);
            PictureUploadRequest pictureUploadRequest = new PictureUploadRequest();
            pictureUploadRequest.setPicName(picName);
            // 关键：批量接口必须把 spaceId 继续传给单文件上传，否则会误传到公共图库。
            pictureUploadRequest.setSpaceId(spaceId);
            try {
                PictureVO pictureVO = this.uploadPicture(file, pictureUploadRequest, loginUser);
                log.info("图片上传成功，id = {}", pictureVO.getId());
                result.add(pictureVO);
                uploadCount++;
            } catch (Exception e) {
                log.error("图片上传失败，文件名：{}", file.getOriginalFilename(), e);
                if (firstErrorMessage == null) {
                    firstErrorMessage = e instanceof BusinessException && StrUtil.isNotBlank(e.getMessage())
                            ? e.getMessage() : "图片上传失败";
                }
            }
        }
        // 单文件失败必须抛错，避免前端把空数组当成“上传成功”。
        if (result.isEmpty()) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR,
                    StrUtil.blankToDefault(firstErrorMessage, "图片上传失败"));
        }
        return result;
    }

    /**
     * 图片清理
     *
     * @param oldPicture 旧图片数据
     */
    @Async
    @Override
    public void clearPictureFile(Picture oldPicture) {
        // 判断该图片是否被多条记录使用
        String pictureUrl = oldPicture.getUrl();
        long count = this.lambdaQuery()
                .eq(Picture::getUrl, pictureUrl)
                .count();
        // 有不止一条记录用到了该图片，不清理
        if (count > 1) {
            return;
        }
        // 对象存储清理失败不应让已经完成的数据库删除/更新回滚或报错。
        try {
            // FIXME 注意，这里的 url 包含了域名，实际上只要传 key 值（存储路径）就够了
            cosManager.deleteObject(oldPicture.getUrl());
            // 清理缩略图
            String thumbnailUrl = oldPicture.getThumbnailUrl();
            if (StrUtil.isNotBlank(thumbnailUrl)) {
                cosManager.deleteObject(thumbnailUrl);
            }
        } catch (Exception e) {
            log.warn("清理图片文件失败，pictureId={}, url={}", oldPicture.getId(), oldPicture.getUrl(), e);
        }
    }

    /**
     * 检查图片权限
     *
     * @param loginUser 当前登录用户
     * @param picture 图片
     */
    @Override
    public void checkPictureAuth(User loginUser, Picture picture) {
        Long spaceId = picture.getSpaceId();
        if (spaceId == null) {
            // 公共图库，仅本人或管理员可操作
            if (!picture.getUserId().equals(loginUser.getId()) && !userService.isAdmin(loginUser)) {
                throw new BusinessException(ErrorCode.NO_AUTH_ERROR);
            }
        } else {
            // 私有空间，仅空间管理员可操作
            if (!picture.getUserId().equals(loginUser.getId())) {
                throw new BusinessException(ErrorCode.NO_AUTH_ERROR);
            }
        }
    }

    /**
     * 删除图片
     *
     * @param pictureId 图片 id
     * @param loginUser 当前登录用户
     */
    @Override
    public void deletePicture(long pictureId, User loginUser) {
        ThrowUtils.throwIf(pictureId <= 0, ErrorCode.PARAMS_ERROR);
        ThrowUtils.throwIf(loginUser == null, ErrorCode.NO_AUTH_ERROR);
        // 判断是否存在
        Picture oldPicture = this.getById(pictureId);
        ThrowUtils.throwIf(oldPicture == null, ErrorCode.NOT_FOUND_ERROR);
        // 校验权限
        // 已经改为使用注解鉴权
        // checkPictureAuth(loginUser, oldPicture);
        // 开启事务
        transactionTemplate.execute(status -> {
            // 操作数据库
            boolean result = this.removeById(pictureId);
            ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR);
            // 释放额度
            Long spaceId = oldPicture.getSpaceId();
            if (spaceId != null) {
                boolean update = spaceService.lambdaUpdate()
                        .eq(Space::getId, spaceId)
                        .setSql("totalSize = totalSize - " + oldPicture.getPicSize())
                        .setSql("totalCount = totalCount - 1")
                        .update();
                ThrowUtils.throwIf(!update, ErrorCode.OPERATION_ERROR, "额度更新失败");
            }
            return true;
        });
        // 异步清理文件
        this.clearPictureFile(oldPicture);
        // 记录删除日志
        LogAddRequest logAddRequest = new LogAddRequest();
        logAddRequest.setUserId(loginUser.getId());
        logAddRequest.setUserName(loginUser.getUserName());
        logAddRequest.setOperationType("delete");
        logAddRequest.setTargetType("picture");
        logAddRequest.setTargetId(oldPicture.getId());
        logAddRequest.setTargetName(oldPicture.getName());
        logAddRequest.setSpaceId(oldPicture.getSpaceId());
        logAddRequest.setStatus(1);
        logService.addLog(logAddRequest);
    }


    /**
     * 按颜色搜索图片（支持公共图库和私有空间）
     *
     * @param spaceId 空间 id（可选，为空时查询公共图库）
     * @param picColor 目标颜色（十六进制）
     * @param loginUser 当前登录用户
     * @return 相似颜色的图片列表
     */
    @Override
    public List<PictureVO> searchPictureByColor(Long spaceId, String picColor, User loginUser) {
        // 1. 校验参数
        ThrowUtils.throwIf(StrUtil.isBlank(picColor), ErrorCode.PARAMS_ERROR);
        ThrowUtils.throwIf(loginUser == null, ErrorCode.NO_AUTH_ERROR);
        // 2. 如果指定了空间，校验空间权限
        if (spaceId != null) {
            Space space = spaceService.getById(spaceId);
            ThrowUtils.throwIf(space == null, ErrorCode.NOT_FOUND_ERROR, "空间不存在");
            if (!loginUser.getId().equals(space.getUserId())) {
                throw new BusinessException(ErrorCode.NO_AUTH_ERROR, "没有空间访问权限");
            }
        }
        // 3. 查询图片（必须有主色调）
        // 如果指定了空间，查询该空间的图片；否则查询公共图库（spaceId 为 null）
        List<Picture> pictureList;
        if (spaceId != null) {
            pictureList = this.lambdaQuery()
                    .eq(Picture::getSpaceId, spaceId)
                    .isNotNull(Picture::getDominantColorHex)
                    .list();
        } else {
            // 公共图库：spaceId 为 null 且已审核通过
            pictureList = this.lambdaQuery()
                    .isNull(Picture::getSpaceId)
                    .eq(Picture::getReviewStatus, PictureReviewStatusEnum.PASS.getValue())
                    .isNotNull(Picture::getDominantColorHex)
                    .list();
        }
        // 如果没有图片，直接返回空列表
        if (CollUtil.isEmpty(pictureList)) {
            return Collections.emptyList();
        }
        // 将目标颜色转为 Color 对象；非法颜色返回参数错误而不是 50000。
        Color targetColor;
        try {
            targetColor = Color.decode(picColor);
        } catch (NumberFormatException e) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "颜色格式错误，需为 #RRGGBB");
        }
        // 4. 计算相似度并排序
        List<Picture> sortedPictures = pictureList.stream()
                .sorted(Comparator.comparingDouble(picture -> {
                    // 提取图片主色调
                    String hexColor = picture.getDominantColorHex();
                    // 没有主色调的图片放到最后
                    if (StrUtil.isBlank(hexColor)) {
                        return Double.MAX_VALUE;
                    }
                    try {
                        Color pictureColor = Color.decode(hexColor);
                        // 越大越相似
                        return -ColorSimilarUtils.calculateSimilarity(targetColor, pictureColor);
                    } catch (NumberFormatException e) {
                        return Double.MAX_VALUE;
                    }
                }))
                // 取前 12 个
                .limit(12)
                .collect(Collectors.toList());

        // 转换为 PictureVO
        return sortedPictures.stream()
                .map(PictureVO::objToVo)
                .collect(Collectors.toList());
    }

}




