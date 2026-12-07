package com.guyuqi.backend.controller;

import cn.hutool.core.io.FileUtil;
import cn.hutool.core.util.RandomUtil;
import cn.hutool.core.util.StrUtil;
import cn.hutool.json.JSONUtil;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.guyuqi.backend.annotation.AuthCheck;
import com.guyuqi.backend.common.BaseResponse;
import com.guyuqi.backend.common.DeleteRequest;
import com.guyuqi.backend.common.ResultUtils;
import com.guyuqi.backend.constant.UserConstant;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.exception.ThrowUtils;
import com.guyuqi.backend.manager.auth.SpaceUserAuthManager;
import com.guyuqi.backend.manager.auth.StpKit;
import com.guyuqi.backend.manager.auth.annotation.SaSpaceCheckPermission;
import com.guyuqi.backend.manager.auth.model.SpaceUserPermissionConstant;
import com.guyuqi.backend.model.dto.picture.*;
import com.guyuqi.backend.manager.CosManager;
import com.guyuqi.backend.model.entity.Picture;
import com.guyuqi.backend.model.entity.Space;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.model.enums.PictureReviewStatusEnum;
import com.guyuqi.backend.model.vo.picture.PictureReviewStatsVO;
import com.guyuqi.backend.model.vo.picture.PictureTagCategory;
import com.guyuqi.backend.model.vo.picture.PictureVO;
import com.guyuqi.backend.model.dto.log.LogAddRequest;
import com.guyuqi.backend.service.LogService;
import com.guyuqi.backend.service.PictureService;
import com.guyuqi.backend.service.SpaceService;
import com.guyuqi.backend.service.UserService;
import com.guyuqi.backend.service.CreditService;
import com.guyuqi.backend.utils.SafeImageDownloadUtils;
import jakarta.annotation.Resource;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.BeanUtils;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.util.DigestUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.security.Principal;
import java.io.File;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.TimeUnit;

/**
 * 图片接口
 */
@Slf4j
@RestController
@RequestMapping("/picture")
public class PictureController {

    @Resource
    private UserService userService;

    @Resource
    private CreditService credits;

    @Resource
    private PictureService pictureService;

    @Resource
    private CosManager cosManager;

    @Resource
    private StringRedisTemplate stringRedisTemplate;

    @Resource
    private SpaceService spaceService;

    @Resource
    private SpaceUserAuthManager spaceUserAuthManager;

    @Resource
    private LogService logService;

    private static final Set<String> SEARCH_IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp", "gif");

    private static final long MAX_SEARCH_IMAGE_BYTES = 10L * 1024 * 1024;

    private static final int DEFAULT_COLOR_SEARCH_LIMIT = 24;

    private final Cache<String, String> LOCAL_CACHE =
            Caffeine.newBuilder().initialCapacity(1024)
                    .maximumSize(10000L)
                    // 缓存 5 分钟移除
                    .expireAfterWrite(5L, TimeUnit.MINUTES)
                    .build();

    /**
     * 上传图片（可重新上传）
     *
     * @param multipartFile 上传的图片文件
     * @param pictureUploadRequest 图片上传请求对象
     * @param request HTTP 请求对象
     * @return 图片视图对象
     */
    @PostMapping("/upload")
    @SaSpaceCheckPermission(value = SpaceUserPermissionConstant.PICTURE_UPLOAD)
//    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    public BaseResponse<PictureVO> uploadPicture(
            @RequestPart("file") MultipartFile multipartFile,
            PictureUploadRequest pictureUploadRequest,
            HttpServletRequest request) {
        User loginUser = userService.getLoginUser(request);
        PictureVO pictureVO = pictureService.uploadPicture(multipartFile, pictureUploadRequest, loginUser);
        return ResultUtils.success(pictureVO);
    }

    /**
     * 通过 URL 上传图片（可重新上传）
     *
     * @param pictureUploadRequest 图片上传请求对象
     * @param request HTTP 请求对象
     * @return 图片视图对象
     */
    @PostMapping("/upload/url")
    @SaSpaceCheckPermission(value = SpaceUserPermissionConstant.PICTURE_UPLOAD)
    public BaseResponse<PictureVO> uploadPictureByUrl(
            @RequestBody PictureUploadRequest pictureUploadRequest,
            HttpServletRequest request) {
        User loginUser = userService.getLoginUser(request);
        String fileUrl = pictureUploadRequest.getFileUrl();
        PictureVO pictureVO = pictureService.uploadPicture(fileUrl, pictureUploadRequest, loginUser);
        return ResultUtils.success(pictureVO);
    }

    /**
     * 批量抓取图片
     *
     * @param pictureUploadByBatchRequest 图片批量抓取请求对象
     * @param request HTTP 请求对象
     * @return 上传成功的图片数量
     */
    @PostMapping("/upload/batch")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    public BaseResponse<Integer> uploadPictureByBatch(@RequestBody PictureUploadByBatchRequest pictureUploadByBatchRequest,
                                                      HttpServletRequest request) {
        ThrowUtils.throwIf(pictureUploadByBatchRequest == null, ErrorCode.PARAMS_ERROR);
        User loginUser = userService.getLoginUser(request);
        Integer uploadCount = pictureService.uploadPictureByBatch(pictureUploadByBatchRequest, loginUser);
        return ResultUtils.success(uploadCount);
    }

    /**
     * 批量上传图片（本地文件），自动按规范命名
     * 命名规则：项目名称_上传人_日期_序号
     *
     * @param files 上传的图片文件数组
     * @param pictureBatchUploadRequest 批量上传请求对象
     * @param request HTTP 请求对象
     * @return 成功上传的图片视图对象列表
     */
    @PostMapping("/upload/batch/files")
    @SaSpaceCheckPermission(value = SpaceUserPermissionConstant.PICTURE_UPLOAD)
    public BaseResponse<List<PictureVO>> uploadPictureByFiles(
            @RequestPart("files") MultipartFile[] files,
            PictureBatchUploadRequest pictureBatchUploadRequest,
            HttpServletRequest request) {
        User loginUser = userService.getLoginUser(request);
        List<PictureVO> pictureVOList = pictureService.uploadPictureByFiles(files, pictureBatchUploadRequest, loginUser);
        return ResultUtils.success(pictureVOList);
    }

    /**
     * 删除图片
     *
     * @param deleteRequest 删除请求
     * @param request HTTP 请求对象
     * @return 是否删除成功
     */
    @PostMapping("/delete")
    @SaSpaceCheckPermission(value = SpaceUserPermissionConstant.PICTURE_DELETE)
    public BaseResponse<Boolean> deletePicture(@RequestBody DeleteRequest deleteRequest, HttpServletRequest request) {
        if (deleteRequest == null || deleteRequest.getId() <= 0) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        User loginUser = userService.getLoginUser(request);
        long id = deleteRequest.getId();
        pictureService.deletePicture(id, loginUser);
        return ResultUtils.success(true);
    }

    /**
     * 更新图片（仅管理员可用）
     *
     * @param pictureUpdateRequest 图片更新请求对象
     * @return 更新结果
     */
    @PostMapping("/update")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    public BaseResponse<Boolean> updatePicture(@RequestBody PictureUpdateRequest pictureUpdateRequest, HttpServletRequest request) {
        if (pictureUpdateRequest == null || pictureUpdateRequest.getId() <= 0) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        // 将实体类和 DTO 进行转换
        Picture picture = new Picture();
        BeanUtils.copyProperties(pictureUpdateRequest, picture);
        // 注意将 list 转为 string
        picture.setTags(JSONUtil.toJsonStr(pictureUpdateRequest.getTags()));
        // 数据校验
        pictureService.validPicture(picture);
        // 判断是否存在
        long id = pictureUpdateRequest.getId();
        Picture oldPicture = pictureService.getById(id);
        ThrowUtils.throwIf(oldPicture == null, ErrorCode.NOT_FOUND_ERROR);
        // 补充审核参数
        User loginUser = userService.getLoginUser(request);
        pictureService.fillReviewParams(picture, loginUser);
        // 操作数据库
        boolean result = pictureService.updateById(picture);
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR);
        return ResultUtils.success(true);
    }

    /**
     * 根据 id 获取图片（仅管理员可用）
     *
     * @param id 图片 id
     * @param request HTTP 请求对象
     * @return 图片实体对象
     */
    @GetMapping("/get")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    public BaseResponse<Picture> getPictureById(long id, HttpServletRequest request) {
        ThrowUtils.throwIf(id <= 0, ErrorCode.PARAMS_ERROR);
        // 查询数据库
        Picture picture = pictureService.getById(id);
        ThrowUtils.throwIf(picture == null, ErrorCode.NOT_FOUND_ERROR);
        // 获取封装类
        return ResultUtils.success(picture);
    }

    /**
     * 根据 id 获取图片（封装类）
     *
     * @param id 图片 id
     * @param request HTTP 请求对象
     * @return 图片视图对象
     */
    @GetMapping("/get/vo")
    public BaseResponse<PictureVO> getPictureVOById(long id, HttpServletRequest request) {
        ThrowUtils.throwIf(id <= 0, ErrorCode.PARAMS_ERROR);
        // 查询数据库
        Picture picture = pictureService.getById(id);
        ThrowUtils.throwIf(picture == null, ErrorCode.NOT_FOUND_ERROR);
        // 空间的图片，需要校验权限
        Space space = null;
        Long spaceId = picture.getSpaceId();
        if (spaceId != null) {
            boolean hasPermission = StpKit.SPACE.hasPermission(SpaceUserPermissionConstant.PICTURE_VIEW);
            ThrowUtils.throwIf(!hasPermission, ErrorCode.NO_AUTH_ERROR);
            space = spaceService.getById(spaceId);
            ThrowUtils.throwIf(space == null, ErrorCode.NOT_FOUND_ERROR, "空间不存在");
        }
        // 获取权限列表
        User loginUser = userService.getLoginUser(request);
        List<String> permissionList = spaceUserAuthManager.getPermissionList(space, loginUser);
        PictureVO pictureVO = pictureService.getPictureVO(picture, request);
        pictureVO.setPermissionList(permissionList);
        // 获取封装类
        return ResultUtils.success(pictureVO);
    }


    /**
     * 分页获取图片列表（仅管理员可用）
     *
     * @param pictureQueryRequest 图片查询请求对象
     * @return 图片分页列表
     */
    @PostMapping("/list/page")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    public BaseResponse<Page<PictureVO>> listPictureByPage(@RequestBody PictureQueryRequest pictureQueryRequest,
                                                           HttpServletRequest request) {
        long current = pictureQueryRequest.getCurrent();
        long size = pictureQueryRequest.getPageSize();
        // 管理端需要按 reviewStatus 筛选，不能强制覆盖为“已通过”；
        // 该接口本身有 @AuthCheck，返回 VO 便于前端直接展示上传者信息。
        Page<Picture> picturePage = pictureService.page(new Page<>(current, size),
                pictureService.getQueryWrapper(pictureQueryRequest));
        return ResultUtils.success(pictureService.getPictureVOPage(picturePage, request));
    }

    /**
     * 分页获取图片列表（封装类）
     *
     * @param pictureQueryRequest 图片查询请求对象
     * @param request HTTP 请求对象
     * @return 图片视图对象分页
     */
    @PostMapping("/list/page/vo")
    public BaseResponse<Page<PictureVO>> listPictureVOByPage(@RequestBody PictureQueryRequest pictureQueryRequest,
                                                             HttpServletRequest request) {
        long current = pictureQueryRequest.getCurrent();
        long size = pictureQueryRequest.getPageSize();
        // 限制爬虫
        ThrowUtils.throwIf(size > 20, ErrorCode.PARAMS_ERROR);
        // 空间权限校验
        Long spaceId = pictureQueryRequest.getSpaceId();
        // 公开图库
        if (spaceId == null) {
            // 普通用户默认只能查看已过审的公开数据
            pictureQueryRequest.setReviewStatus(PictureReviewStatusEnum.PASS.getValue());
            pictureQueryRequest.setNullSpaceId(true);
        } else {
            boolean hasPermission = StpKit.SPACE.hasPermission(SpaceUserPermissionConstant.PICTURE_VIEW);
            ThrowUtils.throwIf(!hasPermission, ErrorCode.NO_AUTH_ERROR);
            // 已经改为使用注解鉴权
//            // 私有空间
//            User loginUser = userService.getLoginUser(request);
//            Space space = spaceService.getById(spaceId);
//            ThrowUtils.throwIf(space == null, ErrorCode.NOT_FOUND_ERROR, "空间不存在");
//            if (!loginUser.getId().equals(space.getUserId())) {
//                throw new BusinessException(ErrorCode.NO_AUTH_ERROR, "没有空间权限");
//            }
        }
        // 查询数据库
        Page<Picture> picturePage = pictureService.page(new Page<>(current, size),
                pictureService.getQueryWrapper(pictureQueryRequest));
        // 获取封装类
        return ResultUtils.success(pictureService.getPictureVOPage(picturePage, request));
    }

    /**
     * 使用缓存分页查询图片列表
     *
     * @param pictureQueryRequest 图片查询请求对象
     * @param request HTTP 请求对象
     * @param principal 当前用户信息
     * @return 图片视图对象分页
     */
    @PostMapping("/list/page/vo/cache")
    @Deprecated
    public BaseResponse<Page<PictureVO>> listPictureVOByPageWithCache(@RequestBody PictureQueryRequest pictureQueryRequest,
                                                                      HttpServletRequest request, Principal principal) {
        long current = pictureQueryRequest.getCurrent();
        long size = pictureQueryRequest.getPageSize();
        // 限制爬虫
        ThrowUtils.throwIf(size > 20, ErrorCode.PARAMS_ERROR);
        // 普通用户默认只能查看已经过审的数据
        pictureQueryRequest.setReviewStatus(PictureReviewStatusEnum.PASS.getValue());
        // 构建缓存 Key
        String queryCondition = JSONUtil.toJsonStr(pictureQueryRequest);
        String hashKey = DigestUtils.md5DigestAsHex(queryCondition.getBytes());
//        String redisKey = "visualAssets:listPictureVOByPage:" + hashKey;
        String cacheKey = "listPictureVOByPage:" + hashKey;
//        // 从缓存中查询
//        ValueOperations<String, String> valueOps = stringRedisTemplate.opsForValue();
//        String cachedValue = valueOps.get(redisKey);
        // 1. 先从本地缓存中查找
        String cachedValue = LOCAL_CACHE.getIfPresent(cacheKey);
        if(cachedValue != null) {
            // 如果缓存命中，返回结果
            Page<PictureVO> cachePage = JSONUtil.toBean(cachedValue, Page.class);
            return ResultUtils.success(cachePage);
        }
        // 2. 本地缓存未命中，查询 Redis 分布式缓存
        ValueOperations<String, String> opsForValue = stringRedisTemplate.opsForValue();
        cachedValue = opsForValue.get(cacheKey);
        if(cachedValue != null) {
            // 如果 Redis 缓存命中，存入本地缓存并返回结果
            LOCAL_CACHE.put(cacheKey, cachedValue);
            Page<PictureVO> cachePage = JSONUtil.toBean(cachedValue, Page.class);
            return ResultUtils.success(cachePage);
        }
        // 3. 两层缓存都未命中，查询数据库
        Page<Picture> picturePage = pictureService.page(new Page<>(current, size),
                pictureService.getQueryWrapper(pictureQueryRequest));
        // 获取封装类
        Page<PictureVO> pictureVOPage = pictureService.getPictureVOPage(picturePage, request);
//        // 存入 Redis 缓存
//        String cacheValue = JSONUtil.toJsonStr(pictureVOPage);
        // 4. 更新缓存
        String cacheValue = JSONUtil.toJsonStr(pictureVOPage);
        // 5 - 10 分钟随机过期，防止雪崩
        int cacheExpireTime = 300 + RandomUtil.randomInt(0, 300);
        opsForValue.set(cacheKey, cacheValue, cacheExpireTime, TimeUnit.SECONDS);
        // 写入本地缓存
        LOCAL_CACHE.put(cacheKey, cacheValue);
        // 返回结果
        return ResultUtils.success(pictureVOPage);
    }

    /**
     * 编辑图片（给用户使用）
     *
     * @param pictureEditRequest 图片编辑请求对象
     * @param request HTTP 请求对象
     * @return 编辑结果
     */
    @PostMapping("/edit")
    @SaSpaceCheckPermission(value = SpaceUserPermissionConstant.PICTURE_EDIT)
    public BaseResponse<Boolean> editPicture(@RequestBody PictureEditRequest pictureEditRequest, HttpServletRequest request) {
        if (pictureEditRequest == null || pictureEditRequest.getId() <= 0) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        // 在此处将实体类和 DTO 进行转换
        Picture picture = new Picture();
        BeanUtils.copyProperties(pictureEditRequest, picture);
        // 注意将 list 转为 string
        picture.setTags(JSONUtil.toJsonStr(pictureEditRequest.getTags()));
        // 设置编辑时间
        picture.setEditTime(new Date());
        // 数据校验
        pictureService.validPicture(picture);
        User loginUser = userService.getLoginUser(request);
        // 判断是否存在
        long id = pictureEditRequest.getId();
        Picture oldPicture = pictureService.getById(id);
        ThrowUtils.throwIf(oldPicture == null, ErrorCode.NOT_FOUND_ERROR);
        // 空间图片的编辑权限已由 @SaSpaceCheckPermission(picture:edit) 校验；
        // 公共图库由 StpInterfaceImpl 按“本人或管理员”返回权限，无需再硬编码 owner 判断。
        // 补充审核参数
        pictureService.fillReviewParams(picture, loginUser);
        // 操作数据库
        boolean result = pictureService.updateById(picture);
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR);
        // 记录编辑日志
        LogAddRequest logAddRequest = new LogAddRequest();
        logAddRequest.setUserId(loginUser.getId());
        logAddRequest.setUserName(loginUser.getUserName());
        logAddRequest.setOperationType("edit");
        logAddRequest.setTargetType("picture");
        logAddRequest.setTargetId(oldPicture.getId());
        logAddRequest.setTargetName(oldPicture.getName());
        logAddRequest.setSpaceId(oldPicture.getSpaceId());
        logAddRequest.setStatus(1);
        logService.addLog(logAddRequest);
        return ResultUtils.success(true);
    }

    /**
     * 获取图片标签和分类列表
     *
     * @return 图片标签和分类列表
     */
    @GetMapping("/tag_category")
    public BaseResponse<PictureTagCategory> listPictureTagCategory() {
        PictureTagCategory pictureTagCategory = new PictureTagCategory();
        // 与图库内容对齐的通用标签（内容为准），不再使用「搞笑/校园/简历」这类与画面无关的词。
        List<String> tagList = Arrays.asList("自然", "城市", "建筑", "夜景", "动物", "人物", "交通", "静物", "室内");
        List<String> categoryList = Arrays.asList("模板", "电商", "表情包", "素材", "海报");
        pictureTagCategory.setTagList(tagList);
        pictureTagCategory.setCategoryList(categoryList);
        return ResultUtils.success(pictureTagCategory);
    }

    /**
     * 管理后台审核统计（待审核数、AI 标记数）。
     *
     * @return 审核统计
     */
    @GetMapping("/review/stats")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    public BaseResponse<PictureReviewStatsVO> getReviewStats() {
        return ResultUtils.success(pictureService.getReviewStats());
    }

    /**
     * 图片审核（仅管理员可用）
     *
     * @param pictureReviewRequest 图片审核请求对象
     * @param request              HTTP 请求对象
     * @return 审核结果
     */
    @PostMapping("/review")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    public BaseResponse<Boolean> doPictureReview(@RequestBody PictureReviewRequest pictureReviewRequest,
                                                 HttpServletRequest request) {
        ThrowUtils.throwIf(pictureReviewRequest == null, ErrorCode.PARAMS_ERROR);
        User loginUser = userService.getLoginUser(request);
        pictureService.doPictureReview(pictureReviewRequest, loginUser);
        return ResultUtils.success(true);
    }

    /**
     * 批量审核图片（仅管理员可用）。
     *
     * @param request 批量审核请求
     * @param httpRequest HTTP 请求
     * @return 成功处理的图片数
     */
    @PostMapping("/review/batch")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    public BaseResponse<Integer> doPictureReviewBatch(@RequestBody PictureReviewBatchRequest request,
                                                      HttpServletRequest httpRequest) {
        User loginUser = userService.getLoginUser(httpRequest);
        return ResultUtils.success(pictureService.doPictureReviewBatch(request, loginUser));
    }

    /**
     * 上传图片以图搜图（临时文件，不入库）
     *
     * <p>需要登录：该接口会触发 COS 智能检索和图片存储，不适合完全公开。</p>
     */
    @PostMapping("/search/image")
    public BaseResponse<List<PictureVO>> searchByImageUpload(
            @RequestPart("file") MultipartFile file,
            @RequestParam(defaultValue = "10") int limit,
            @RequestParam(defaultValue = "80") int threshold,
            HttpServletRequest request) {
        User loginUser = userService.getLoginUser(request);
        ThrowUtils.throwIf(file == null || file.isEmpty(), ErrorCode.PARAMS_ERROR, "图片文件不能为空");
        ThrowUtils.throwIf(file.getSize() > MAX_SEARCH_IMAGE_BYTES, ErrorCode.PARAMS_ERROR, "图片大小不能超过 10MB");
        String ext = resolveUploadExtension(file);
        String tempKey = "_search_temp/" + System.currentTimeMillis() + "_"
                + RandomUtil.randomString(16) + "." + ext;
        String reservation = credits.reserve(loginUser.getId(), CreditService.Action.IMAGE_SEARCH);
        boolean success = false;
        File tempFile = null;
        try {
            tempFile = File.createTempFile("search_", "." + ext);
            file.transferTo(tempFile);
            String tempUrl = cosManager.uploadTempSearchImage(tempKey, tempFile);
            List<PictureVO> matches = doSearchByImage(loginUser, tempUrl, limit, threshold, request);
            success = true;
            return ResultUtils.success(matches);
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            log.error("以图搜图上传失败", e);
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "以图搜图失败，请稍后重试");
        } finally {
            if (tempFile != null) {
                tempFile.delete();
            }
            cleanupTempSearchObject(tempKey);
            credits.finish(reservation, success);
        }
    }

    /**
     * 通过 URL 以图搜图（临时文件，不入库）
     */
    @GetMapping("/search/image")
    public BaseResponse<List<PictureVO>> searchByImage(
            @RequestParam String imageUrl,
            @RequestParam(defaultValue = "10") int limit,
            @RequestParam(defaultValue = "80") int threshold,
            HttpServletRequest request) {
        User loginUser = userService.getLoginUser(request);
        ThrowUtils.throwIf(StrUtil.isBlank(imageUrl), ErrorCode.PARAMS_ERROR, "图片 URL 不能为空");
        String ext = resolveUrlExtension(imageUrl);
        String tempKey = "_search_temp/" + System.currentTimeMillis() + "_"
                + RandomUtil.randomString(16) + "." + ext;
        String reservation = credits.reserve(loginUser.getId(), CreditService.Action.IMAGE_SEARCH);
        boolean success = false;
        File tempFile = null;
        try {
            tempFile = File.createTempFile("search_", "." + ext);
            SafeImageDownloadUtils.download(imageUrl, tempFile, MAX_SEARCH_IMAGE_BYTES);
            String tempUrl = cosManager.uploadTempSearchImage(tempKey, tempFile);
            List<PictureVO> matches = doSearchByImage(loginUser, tempUrl, limit, threshold, request);
            success = true;
            return ResultUtils.success(matches);
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            log.error("以图搜图 URL 失败, imageUrl={}", imageUrl, e);
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "以图搜图失败，请稍后重试");
        } finally {
            if (tempFile != null) {
                tempFile.delete();
            }
            cleanupTempSearchObject(tempKey);
            credits.finish(reservation, success);
        }
    }

    /**
     * 按照颜色搜索图片（公共图库允许匿名访问）
     */
    @PostMapping("/search/color")
    public BaseResponse<List<PictureVO>> searchPictureByColor(
            @RequestBody SearchPictureByColorRequest searchPictureByColorRequest,
            HttpServletRequest request) {
        ThrowUtils.throwIf(searchPictureByColorRequest == null, ErrorCode.PARAMS_ERROR);
        String picColor = searchPictureByColorRequest.getPicColor();
        Long spaceId = searchPictureByColorRequest.getSpaceId();
        // 空间搜索在 Service 内要求登录并校验 picture:view；公共图库允许匿名。
        User loginUser = userService.getLoginUserOrNull(request);
        int limit = searchPictureByColorRequest.getLimit() == null
                ? DEFAULT_COLOR_SEARCH_LIMIT
                : searchPictureByColorRequest.getLimit();
        List<PictureVO> result = pictureService.searchPictureByColor(spaceId, picColor, loginUser, limit);
        return ResultUtils.success(result);
    }

    /**
     * 获取公共图库的主色板，供前端颜色搜索使用。
     */
    @GetMapping("/color_palette")
    public BaseResponse<List<String>> listColorPalette(@RequestParam(defaultValue = "8") int limit) {
        return ResultUtils.success(pictureService.listPublicColorPalette(limit));
    }

    /**
     * 为缺少主色的历史图片补全主色（仅管理员）。
     */
    @PostMapping("/backfill/color")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    public BaseResponse<Integer> backfillDominantColors(@RequestParam(defaultValue = "10") int limit,
                                                       HttpServletRequest request) {
        return ResultUtils.success(pictureService.backfillDominantColors(limit, userService.getLoginUser(request).getId()));
    }

    /**
     * 执行以图搜图并把 COS 结果映射成公共图库图片。
     */
    private List<PictureVO> doSearchByImage(User loginUser, String tempUrl, int limit,
                                            int threshold, HttpServletRequest request) {
        int safeLimit = clamp(limit, 1, 50);
        int safeThreshold = clamp(threshold, 1, 100);
        // 多取一些结果：数据库侧还要过滤私有空间、未审核图片和缩略图/原图副本。
        int fetchLimit = Math.min(100, Math.max(safeLimit * 5, safeLimit + 10));
        List<String> cosUris = cosManager.searchByImage(tempUrl, fetchLimit, safeThreshold);
        List<PictureVO> result = new java.util.ArrayList<>();
        if (!cosUris.isEmpty()) {
            for (Picture matchPicture : pictureService.listPublicPicturesByCosUris(cosUris, safeLimit)) {
                result.add(pictureService.getPictureVO(matchPicture, request));
            }
        }
        LogAddRequest logAddRequest = new LogAddRequest();
        logAddRequest.setUserId(loginUser.getId());
        logAddRequest.setUserName(loginUser.getUserName());
        logAddRequest.setOperationType("search");
        logAddRequest.setTargetType("picture");
        logAddRequest.setTargetName("以图搜图");
        logAddRequest.setStatus(1);
        try {
            logService.addLog(logAddRequest);
        } catch (Exception e) {
            // 搜图日志失败不应让用户拿不到搜索结果。
            log.warn("记录以图搜图日志失败", e);
        }
        return result;
    }

    private void cleanupTempSearchObject(String tempKey) {
        try {
            cosManager.deleteObject(tempKey);
        } catch (Exception e) {
            log.warn("清理临时搜图文件失败: {}", tempKey, e);
        }
    }

    private String resolveUploadExtension(MultipartFile file) {
        String ext = FileUtil.getSuffix(file.getOriginalFilename());
        if (StrUtil.isBlank(ext)) {
            String contentType = file.getContentType();
            if (contentType != null) {
                ext = switch (contentType.toLowerCase(Locale.ROOT)) {
                    case "image/jpeg" -> "jpg";
                    case "image/png" -> "png";
                    case "image/webp" -> "webp";
                    case "image/gif" -> "gif";
                    default -> "";
                };
            }
        }
        ext = ext == null ? "" : ext.toLowerCase(Locale.ROOT);
        ThrowUtils.throwIf(!SEARCH_IMAGE_EXTENSIONS.contains(ext), ErrorCode.PARAMS_ERROR,
                "仅支持 JPG、PNG、WebP、GIF 格式的图片");
        return ext;
    }

    private String resolveUrlExtension(String imageUrl) {
        String path = imageUrl;
        int queryIndex = path.indexOf('?');
        if (queryIndex > -1) {
            path = path.substring(0, queryIndex);
        }
        int slashIndex = path.lastIndexOf('/');
        int dotIndex = path.lastIndexOf('.');
        if (dotIndex > slashIndex) {
            String ext = path.substring(dotIndex + 1).toLowerCase(Locale.ROOT);
            if (SEARCH_IMAGE_EXTENSIONS.contains(ext)) {
                return ext;
            }
        }
        return "jpg";
    }

    private int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }
}
