package com.guyuqi.backend.service.impl;

import cn.hutool.core.collection.CollUtil;
import cn.hutool.core.date.DateUtil;
import cn.hutool.core.util.ObjUtil;
import cn.hutool.core.util.StrUtil;
import cn.hutool.json.JSONArray;
import cn.hutool.json.JSONObject;
import cn.hutool.json.JSONUtil;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.guyuqi.backend.config.CosClientConfig;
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
import com.guyuqi.backend.model.dto.picture.PictureReviewBatchRequest;
import com.guyuqi.backend.model.dto.picture.PictureReviewRequest;
import com.guyuqi.backend.model.dto.picture.PictureUploadByBatchRequest;
import com.guyuqi.backend.model.dto.picture.PictureUploadRequest;
import com.guyuqi.backend.model.entity.Picture;
import com.guyuqi.backend.model.entity.Space;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.model.enums.PictureReviewStatusEnum;
import com.guyuqi.backend.model.vo.picture.PictureReviewStatsVO;
import com.guyuqi.backend.model.vo.picture.PictureVO;
import com.guyuqi.backend.model.vo.user.UserVO;
import com.guyuqi.backend.model.dto.log.LogAddRequest;
import com.guyuqi.backend.service.AiService;
import com.guyuqi.backend.service.CreditService;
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
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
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

    /** AI 审核标记前缀；管理后台用它筛选和统计需要人工复核的图片。 */
    private static final String AI_FLAG_PREFIX = "AI 审核标记：";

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

    @Resource
    private CosClientConfig cosClientConfig;

    @Resource
    private AiService aiService;

    @Resource
    private CreditService credits;

    /** 以图搜图临时文件所在目录，不会被映射为图库图片。 */
    private static final String SEARCH_TEMP_PREFIX = "_search_temp/";

    /** 颜色搜索允许的最大色差（CIEDE2000），超过视为不匹配。 */
    private static final double COLOR_MATCH_MAX_DELTA_E = 22.0;

    private static final int COLOR_SEARCH_MAX_LIMIT = 50;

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
        UploadPictureResult uploadPictureResult = pictureUploadTemplate.uploadPicture(inputSource, uploadPathPrefix,
                String.valueOf(loginUser.getId()), loginUser.getId());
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
        Boolean aiFlagged = pictureQueryRequest.getAiFlagged();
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
                    .like("tags", searchText)
                    .or(!nullSpaceId, extended -> extended.like("ocrResult", searchText)
                            .or().like("dominantColor", searchText))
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
        if (Boolean.TRUE.equals(aiFlagged)) {
            queryWrapper.eq("reviewStatus", PictureReviewStatusEnum.REVIEWING.getValue());
            queryWrapper.likeRight("reviewMessage", AI_FLAG_PREFIX);
        }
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
        boolean ascending = "ascend".equalsIgnoreCase(sortOrder);
        queryWrapper.orderBy(StrUtil.isNotEmpty(sortField), ascending, sortField);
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
            if (user != null) {
                UserVO userVO = userService.getUserVO(user);
                pictureVO.setUser(userVO);
            }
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
            if (user != null) {
                pictureVO.setUser(userService.getUserVO(user));
            }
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

    @Override
    public int doPictureReviewBatch(PictureReviewBatchRequest request, User loginUser) {
        ThrowUtils.throwIf(request == null, ErrorCode.PARAMS_ERROR);
        List<Long> ids = request.getIds();
        ThrowUtils.throwIf(CollUtil.isEmpty(ids), ErrorCode.PARAMS_ERROR, "请选择要审核的图片");
        ThrowUtils.throwIf(ids.size() > 100, ErrorCode.PARAMS_ERROR, "单次最多审核 100 张图片");
        ThrowUtils.throwIf(ids.stream().anyMatch(id -> id == null || id <= 0), ErrorCode.PARAMS_ERROR);

        Integer reviewStatus = request.getReviewStatus();
        PictureReviewStatusEnum reviewStatusEnum = PictureReviewStatusEnum.getEnumByValue(reviewStatus);
        ThrowUtils.throwIf(reviewStatusEnum == null
                        || PictureReviewStatusEnum.REVIEWING.equals(reviewStatusEnum),
                ErrorCode.PARAMS_ERROR, "审核状态不合法");
        String reviewMessage = StrUtil.subPre(StrUtil.trimToEmpty(request.getReviewMessage()), 500);
        if (PictureReviewStatusEnum.REJECT.equals(reviewStatusEnum)) {
            ThrowUtils.throwIf(StrUtil.isBlank(reviewMessage),
                    ErrorCode.PARAMS_ERROR, "批量拒绝时必须填写审核意见");
        }
        if (StrUtil.isBlank(reviewMessage)) {
            reviewMessage = "管理员审核通过";
        }

        List<Long> distinctIds = new ArrayList<>(new LinkedHashSet<>(ids));
        List<Picture> pictures = this.listByIds(distinctIds);
        ThrowUtils.throwIf(pictures.size() != distinctIds.size(), ErrorCode.NOT_FOUND_ERROR, "部分图片不存在");

        Date now = new Date();
        for (Picture picture : pictures) {
            picture.setReviewStatus(reviewStatus);
            picture.setReviewMessage(reviewMessage);
            picture.setReviewerId(loginUser.getId());
            picture.setReviewTime(now);
        }
        boolean result = this.updateBatchById(pictures);
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR, "批量审核失败");

        LogAddRequest logAddRequest = new LogAddRequest();
        logAddRequest.setUserId(loginUser.getId());
        logAddRequest.setUserName(loginUser.getUserName());
        logAddRequest.setOperationType(reviewStatusEnum == PictureReviewStatusEnum.PASS ? "approve" : "reject");
        logAddRequest.setTargetType("picture");
        logAddRequest.setTargetName("批量审核 " + pictures.size() + " 张图片");
        logAddRequest.setStatus(1);
        logService.addLog(logAddRequest);
        return pictures.size();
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
            return;
        }

        AiModeration moderation = parseAiModeration(picture.getAiAnalysis());
        if (moderation == null) {
            // AI 分析失败或历史图片没有审核结果时，保持人工审核兜底。
            picture.setReviewStatus(PictureReviewStatusEnum.REVIEWING.getValue());
            picture.setReviewMessage("待人工审核（AI 审核未返回结果）");
            return;
        }
        if (moderation.safe()) {
            picture.setReviewStatus(PictureReviewStatusEnum.PASS.getValue());
            picture.setReviewMessage(limitReviewMessage("AI 审核通过：" + moderation.reason()));
            picture.setReviewTime(new Date());
            return;
        }
        String categories = StrUtil.isBlank(moderation.categories())
                ? ""
                : "（" + moderation.categories() + "）";
        picture.setReviewStatus(PictureReviewStatusEnum.REVIEWING.getValue());
        picture.setReviewMessage(limitReviewMessage(AI_FLAG_PREFIX + moderation.reason() + categories));
        picture.setReviewTime(new Date());
    }

    @Override
    public PictureReviewStatsVO getReviewStats() {
        PictureReviewStatsVO stats = new PictureReviewStatsVO();
        stats.setPendingCount(this.lambdaQuery()
                .eq(Picture::getReviewStatus, PictureReviewStatusEnum.REVIEWING.getValue())
                .count());
        stats.setAiFlaggedCount(this.lambdaQuery()
                .eq(Picture::getReviewStatus, PictureReviewStatusEnum.REVIEWING.getValue())
                .likeRight(Picture::getReviewMessage, AI_FLAG_PREFIX)
                .count());
        return stats;
    }

    private AiModeration parseAiModeration(String aiAnalysis) {
        if (StrUtil.isBlank(aiAnalysis)) {
            return null;
        }
        try {
            JSONObject root = JSONUtil.parseObj(aiAnalysis);
            JSONObject moderation = root.getJSONObject("moderation");
            if (moderation == null || moderation.get("safe") == null) {
                return null;
            }
            boolean safe = moderation.getBool("safe", false);
            String reason = StrUtil.blankToDefault(moderation.getStr("reason"),
                    safe ? "未发现违规内容" : "AI 标记疑似违规内容");
            JSONArray categories = moderation.getJSONArray("categories");
            String categoryText = categories == null ? "" : categories.stream()
                    .map(String::valueOf)
                    .filter(StrUtil::isNotBlank)
                    .collect(Collectors.joining("、"));
            return new AiModeration(safe, reason, categoryText);
        } catch (Exception e) {
            log.warn("解析 AI 审核结果失败, aiAnalysis={}", aiAnalysis, e);
            return null;
        }
    }

    private String limitReviewMessage(String message) {
        return StrUtil.subPre(message, 500);
    }

    private record AiModeration(boolean safe, String reason, String categories) {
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
     * 按颜色搜索图片（公共图库或指定空间）
     *
     * <p>使用 CIEDE2000 色差，只返回色差不超过阈值的图片；没有匹配时返回空列表，
     * 不再无条件返回前 N 张。公共图库允许匿名访问，空间搜索要求具有 picture:view 权限。</p>
     */
    @Override
    public List<PictureVO> searchPictureByColor(Long spaceId, String picColor, User loginUser, int limit) {
        String normalizedColor = ColorSimilarUtils.normalizeHex(picColor);
        ThrowUtils.throwIf(normalizedColor == null, ErrorCode.PARAMS_ERROR, "颜色格式错误，需为 #RRGGBB");
        Color targetColor = ColorSimilarUtils.parseHex(normalizedColor);
        ThrowUtils.throwIf(targetColor == null, ErrorCode.PARAMS_ERROR, "颜色格式错误，需为 #RRGGBB");

        List<Picture> pictureList;
        if (spaceId != null) {
            ThrowUtils.throwIf(loginUser == null, ErrorCode.NO_AUTH_ERROR, "空间图片搜索需要登录");
            Space space = spaceService.getById(spaceId);
            ThrowUtils.throwIf(space == null, ErrorCode.NOT_FOUND_ERROR, "空间不存在");
            List<String> permissionList = spaceUserAuthManager.getPermissionList(space, loginUser);
            ThrowUtils.throwIf(!permissionList.contains(SpaceUserPermissionConstant.PICTURE_VIEW),
                    ErrorCode.NO_AUTH_ERROR, "没有空间访问权限");
            pictureList = this.lambdaQuery()
                    .eq(Picture::getSpaceId, spaceId)
                    .isNotNull(Picture::getDominantColorHex)
                    .ne(Picture::getDominantColorHex, "")
                    .list();
        } else {
            // 公共图库：spaceId 为 null 且已审核通过
            pictureList = this.lambdaQuery()
                    .isNull(Picture::getSpaceId)
                    .eq(Picture::getReviewStatus, PictureReviewStatusEnum.PASS.getValue())
                    .isNotNull(Picture::getDominantColorHex)
                    .ne(Picture::getDominantColorHex, "")
                    .list();
        }
        if (CollUtil.isEmpty(pictureList)) {
            return Collections.emptyList();
        }

        int safeLimit = clamp(limit, 1, COLOR_SEARCH_MAX_LIMIT);
        return pictureList.stream()
                .map(picture -> new PictureColorMatch(picture, dominantDeltaE(picture, targetColor)))
                .filter(match -> match.deltaE() <= COLOR_MATCH_MAX_DELTA_E)
                .sorted(Comparator.comparingDouble(PictureColorMatch::deltaE))
                .limit(safeLimit)
                .map(match -> this.getPictureVO(match.picture(), null))
                .collect(Collectors.toList());
    }

    @Override
    public List<Picture> listPublicPicturesByCosUris(List<String> cosUris, int limit) {
        if (CollUtil.isEmpty(cosUris) || limit <= 0) {
            return Collections.emptyList();
        }
        String host = StrUtil.removeSuffix(cosClientConfig.getHost(), "/");
        String bucket = cosClientConfig.getBucket();
        // 1. 完整 URL 精确匹配（COS host 与数据库 URL 一致时命中）
        Map<String, Integer> urlOrder = new LinkedHashMap<>();
        // 2. 对象 key 主干/文件名匹配（兼容 CDN 自定义域名、原图/webp/缩略图变体）
        Map<String, Integer> tokenOrder = new LinkedHashMap<>();
        int order = 0;
        for (String uri : cosUris) {
            String key = extractCosKey(uri, bucket);
            if (StrUtil.isBlank(key) || key.startsWith(SEARCH_TEMP_PREFIX)) {
                continue;
            }
            for (String candidateKey : candidateCosKeys(key)) {
                urlOrder.putIfAbsent(host + "/" + candidateKey, order);
            }
            String stem = cosKeyStem(key);
            tokenOrder.putIfAbsent(stem, order);
            String fileName = key.substring(key.lastIndexOf('/') + 1);
            tokenOrder.putIfAbsent(fileName, order);
            order++;
        }
        if (urlOrder.isEmpty()) {
            return Collections.emptyList();
        }

        Set<String> urls = urlOrder.keySet();
        List<Picture> matches = this.lambdaQuery()
                .and(wrapper -> {
                    wrapper.in(Picture::getUrl, urls)
                            .or()
                            .in(Picture::getThumbnailUrl, urls);
                    for (String token : tokenOrder.keySet()) {
                        // 兼容 richardgu.xyz 这类自定义 CDN：数据库 URL 的 host/path 前缀
                        // 可能与 COS key 不同，但对象 key 的主干或文件名通常保持一致。
                        String pattern = "%" + escapeLike("/" + token)
                                + (token.contains(".") ? "" : ".%");
                        wrapper.or().apply("url LIKE {0}", pattern)
                                .or().apply("thumbnailUrl LIKE {0}", pattern);
                    }
                })
                .isNull(Picture::getSpaceId)
                .eq(Picture::getReviewStatus, PictureReviewStatusEnum.PASS.getValue())
                .list();
        if (CollUtil.isEmpty(matches)) {
            return Collections.emptyList();
        }

        Map<Long, Integer> pictureOrder = new HashMap<>();
        for (Picture picture : matches) {
            int best = Integer.MAX_VALUE;
            if (picture.getUrl() != null && urlOrder.containsKey(picture.getUrl())) {
                best = Math.min(best, urlOrder.get(picture.getUrl()));
            }
            if (picture.getThumbnailUrl() != null && urlOrder.containsKey(picture.getThumbnailUrl())) {
                best = Math.min(best, urlOrder.get(picture.getThumbnailUrl()));
            }
            for (Map.Entry<String, Integer> entry : tokenOrder.entrySet()) {
                if (containsKeyToken(picture.getUrl(), entry.getKey())
                        || containsKeyToken(picture.getThumbnailUrl(), entry.getKey())) {
                    best = Math.min(best, entry.getValue());
                }
            }
            if (best != Integer.MAX_VALUE) {
                pictureOrder.put(picture.getId(), best);
            }
        }
        return matches.stream()
                .filter(picture -> pictureOrder.containsKey(picture.getId()))
                .sorted(Comparator.comparingInt(picture -> pictureOrder.get(picture.getId())))
                .limit(limit)
                .collect(Collectors.toList());
    }

    @Override
    public List<String> listPublicColorPalette(int limit) {
        int safeLimit = clamp(limit, 1, 20);
        QueryWrapper<Picture> queryWrapper = new QueryWrapper<>();
        queryWrapper.select("dominantColorHex", "COUNT(*) AS cnt")
                .isNull("spaceId")
                .eq("reviewStatus", PictureReviewStatusEnum.PASS.getValue())
                .isNotNull("dominantColorHex")
                .ne("dominantColorHex", "")
                .groupBy("dominantColorHex")
                .orderByDesc("cnt")
                // 多取一些候选，再按色差挑出彼此有区分度的颜色。
                .last("LIMIT " + Math.max(50, safeLimit * 8));
        List<Map<String, Object>> rows = baseMapper.selectMaps(queryWrapper);
        List<String> candidates = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            for (Object value : row.values()) {
                if (value instanceof String raw) {
                    String hex = ColorSimilarUtils.normalizeHex(raw);
                    if (hex != null) {
                        candidates.add(hex);
                        break;
                    }
                }
            }
        }
        return pickDiversePalette(candidates, safeLimit);
    }

    /**
     * 从出现频率较高的主色中挑出彼此有区分度的颜色，避免色板全是相近的灰/棕。
     */
    static List<String> pickDiversePalette(List<String> candidates, int limit) {
        List<String> palette = new ArrayList<>();
        List<Color> chosenColors = new ArrayList<>();
        for (String candidate : candidates) {
            String hex = ColorSimilarUtils.normalizeHex(candidate);
            if (hex == null || palette.contains(hex)) {
                continue;
            }
            Color color = ColorSimilarUtils.parseHex(hex);
            if (color == null) {
                continue;
            }
            boolean distinct = chosenColors.stream()
                    .allMatch(chosen -> ColorSimilarUtils.calculateDeltaE(chosen, color) > 20.0);
            if (distinct) {
                palette.add(hex);
                chosenColors.add(color);
                if (palette.size() >= limit) {
                    return palette;
                }
            }
        }
        // 数据库里的主色如果太集中，允许用相近色补足数量。
        for (String candidate : candidates) {
            String hex = ColorSimilarUtils.normalizeHex(candidate);
            if (hex != null && !palette.contains(hex)) {
                palette.add(hex);
                if (palette.size() >= limit) {
                    return palette;
                }
            }
        }
        return palette;
    }

    @Override
    public int backfillDominantColors(int limit, long operatorId) {
        int safeLimit = clamp(limit, 1, 50);
        List<Picture> pictures = this.lambdaQuery()
                .and(wrapper -> wrapper.isNull(Picture::getDominantColorHex)
                        .or()
                        .eq(Picture::getDominantColorHex, ""))
                .last("LIMIT " + safeLimit)
                .list();
        int updated = 0;
        for (Picture picture : pictures) {
            try {
                Map<String, String> insight = credits.charge(operatorId, CreditService.Action.IMAGE_ANALYSIS,
                        () -> aiService.analyzeImage(picture.getUrl()),
                        result -> ColorSimilarUtils.normalizeHex(result.get("dominantHex")) != null);
                String hex = ColorSimilarUtils.normalizeHex(insight.get("dominantHex"));
                if (hex == null) {
                    continue;
                }
                Picture update = new Picture();
                update.setId(picture.getId());
                update.setDominantColorHex(hex);
                String colorName = insight.get("dominantColor");
                if (StrUtil.isNotBlank(colorName)) {
                    update.setDominantColor(colorName);
                }
                String colorInfo = insight.get("colorInfo");
                if (StrUtil.isNotBlank(colorInfo)) {
                    update.setColorInfo(colorInfo);
                }
                if (this.updateById(update)) {
                    updated++;
                }
            } catch (BusinessException e) {
                if (e.getCode() == ErrorCode.INSUFFICIENT_CREDITS.getCode()) {
                    if (updated == 0) throw e;
                    break;
                }
                log.warn("补全图片主色失败, pictureId={}", picture.getId(), e);
            } catch (Exception e) {
                log.warn("补全图片主色失败, pictureId={}", picture.getId(), e);
            }
        }
        return updated;
    }

    /**
     * 只按主色计算色差。
     *
     * <p>不能拿 colorInfo 里的任意一种颜色参与匹配，否则一张蓝色海景图里只要
     * 有一小块深色礁石，就会被“深色搜索”命中，与“按主色检索”的语义不符。</p>
     */
    static double dominantDeltaE(Picture picture, Color targetColor) {
        if (picture == null) {
            return Double.MAX_VALUE;
        }
        return deltaEForHex(picture.getDominantColorHex(), targetColor);
    }

    private static double deltaEForHex(String hex, Color targetColor) {
        Color color = ColorSimilarUtils.parseHex(hex);
        if (color == null) {
            return Double.MAX_VALUE;
        }
        return ColorSimilarUtils.calculateDeltaE(targetColor, color);
    }

    /**
     * 从 cos://bucket/key 中提取对象 key。
     */
    static String extractCosKey(String uri, String bucket) {
        if (StrUtil.isBlank(uri) || StrUtil.isBlank(bucket)) {
            return null;
        }
        String prefix = "cos://" + bucket + "/";
        if (!uri.startsWith(prefix)) {
            return null;
        }
        String key = uri.substring(prefix.length());
        int queryIndex = key.indexOf('?');
        if (queryIndex > -1) {
            key = key.substring(0, queryIndex);
        }
        int exclIndex = key.indexOf('!');
        if (exclIndex > -1) {
            key = key.substring(0, exclIndex);
        }
        try {
            key = URLDecoder.decode(key.replace("+", "%2B"), StandardCharsets.UTF_8);
        } catch (Exception ignored) {
            // 保留原始 key，避免解码失败导致完全匹配不上。
        }
        while (key.startsWith("/")) {
            key = key.substring(1);
        }
        return key;
    }

    /**
     * 数据库里存的是压缩后的 webp 地址，而数据集可能返回原图或缩略图，
     * 这里生成等价的候选 key，尽量把同一个对象映射回数据库记录。
     */
    static Set<String> candidateCosKeys(String key) {
        LinkedHashSet<String> candidates = new LinkedHashSet<>();
        candidates.add(key);
        String withoutThumbnail = key.replaceFirst("_thumbnail(\\.[^./]+)$", "$1");
        candidates.add(withoutThumbnail);

        int slashIndex = withoutThumbnail.lastIndexOf('/');
        int dotIndex = withoutThumbnail.lastIndexOf('.');
        String mainName;
        String extension;
        if (dotIndex > slashIndex) {
            mainName = withoutThumbnail.substring(0, dotIndex);
            extension = withoutThumbnail.substring(dotIndex + 1).toLowerCase(Locale.ROOT);
        } else {
            mainName = withoutThumbnail;
            extension = "";
        }
        if ("webp".equals(extension)) {
            for (String candidateExtension : List.of("jpg", "jpeg", "png", "gif")) {
                candidates.add(mainName + "." + candidateExtension);
            }
        } else if (!extension.isEmpty()) {
            candidates.add(mainName + ".webp");
        }
        return candidates;
    }

    static String cosKeyStem(String key) {
        String withoutThumbnail = key.replaceFirst("_thumbnail(\\.[^./]+)$", "$1");
        int slashIndex = withoutThumbnail.lastIndexOf('/');
        int dotIndex = withoutThumbnail.lastIndexOf('.');
        if (dotIndex > slashIndex) {
            return withoutThumbnail.substring(0, dotIndex);
        }
        return withoutThumbnail;
    }

    private static boolean containsKeyToken(String url, String token) {
        if (url == null || StrUtil.isBlank(token)) {
            return false;
        }
        int queryIndex = url.indexOf('?');
        String path = queryIndex > -1 ? url.substring(0, queryIndex) : url;
        return path.endsWith("/" + token) || path.contains("/" + token + ".");
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    private int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    private record PictureColorMatch(Picture picture, double deltaE) {
    }

}
