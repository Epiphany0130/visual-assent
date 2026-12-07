package com.guyuqi.backend.service.impl;

import cn.hutool.core.date.DateUtil;
import cn.hutool.core.util.StrUtil;
import cn.hutool.http.HttpUtil;
import cn.hutool.json.JSONObject;
import cn.hutool.json.JSONUtil;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.exception.ThrowUtils;
import com.guyuqi.backend.manager.CosManager;
import com.guyuqi.backend.manager.auth.SpaceUserAuthManager;
import com.guyuqi.backend.manager.auth.model.SpaceUserPermissionConstant;
import com.guyuqi.backend.manager.ai.TencentImageGenerateManager;
import com.guyuqi.backend.manager.ai.DashScopeImageEditManager;
import com.guyuqi.backend.manager.upload.AiPictureUpload;
import com.guyuqi.backend.mapper.AiGenerateTaskMapper;
import com.guyuqi.backend.model.dto.ai.AiGenerateTaskQueryRequest;
import com.guyuqi.backend.model.dto.ai.ImageEditRequest;
import com.guyuqi.backend.model.dto.ai.PromptOptimizeResponse;
import com.guyuqi.backend.model.dto.ai.TaskStatusResponse;
import com.guyuqi.backend.model.dto.picture.PictureUploadRequest;
import com.guyuqi.backend.model.dto.file.UploadPictureResult;
import com.guyuqi.backend.model.entity.AiGenerateTask;
import com.guyuqi.backend.model.entity.Picture;
import com.guyuqi.backend.model.entity.Space;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.model.dto.log.LogAddRequest;
import com.guyuqi.backend.model.vo.ai.AiGenerateTaskVO;
import com.guyuqi.backend.model.vo.picture.PictureVO;
import com.guyuqi.backend.service.AiGenerateService;
import com.guyuqi.backend.service.CreditService;
import com.guyuqi.backend.service.LogService;
import com.guyuqi.backend.service.PictureService;
import com.guyuqi.backend.service.UserService;
import com.guyuqi.backend.service.SpaceService;
import com.guyuqi.backend.utils.SafeImageDownloadUtils;
import com.guyuqi.backend.utils.ImageDimensions;
import jakarta.annotation.Resource;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.concurrent.CompletableFuture;

/**
 * AI 绘图服务实现类
 */
@Slf4j
@Service
public class AiGenerateServiceImpl implements AiGenerateService {

    private static final Set<String> EXPANSION_RATIOS = Set.of("1:1", "4:3", "3:4", "16:9", "9:16");
    private static final Map<String, String> EXPANSION_DIRECTIONS = Map.of(
            "left", "仅向左侧", "right", "仅向右侧",
            "up", "仅向上方", "down", "仅向下方", "center", "沿需要延展的轴对称");

    @Resource
    private SpaceService spaceService;

    @Resource
    private SpaceUserAuthManager spaceUserAuthManager;

    @Resource
    private ChatClient.Builder chatClientBuilder;

    @Resource
    private TencentImageGenerateManager tencentImageGenerateManager;

    @Resource
    private DashScopeImageEditManager dashScopeImageEditManager;

    @Value("${ai.image-edit.provider}")
    private String imageEditProvider;

    @Resource
    private AiGenerateTaskMapper aiGenerateTaskMapper;

    @Resource
    private AiPictureUpload aiPictureUpload;

    @Resource
    private CosManager cosManager;

    @Resource
    private PictureService pictureService;

    @Resource
    private LogService logService;

    @Resource
    private UserService userService;

    @Resource
    private CreditService credits;

    @Resource
    private TransactionTemplate transactions;

    private static final String SYSTEM_PROMPT = """
            你是一个专业的 AI 绘图 prompt 优化助手。你的任务是将用户简单的图片描述，优化为一段更详细、更专业的 AI 绘图 prompt。

            优化规则：
            1. 保留用户描述的核心意图和主体内容
            2. 补充画面风格（如：写实摄影、插画、3D 渲染、水彩画等）
            3. 补充光影效果和氛围（如：柔光、逆光、暖色调、冷色调等）
            4. 补充构图方式（如：特写、全景、俯瞰、对称构图等）
            5. 补充细节描述（如：材质、纹理、背景元素等）
            6. 输出纯文本，不要返回 JSON，不要返回 Markdown，不要返回解释文字
            7. 优化后的 prompt 应控制在 100-200 字以内

            示例：
            输入：科技感蓝色背景
            输出：一张具有未来科技感的蓝色抽象背景图，深蓝色渐变至亮蓝色，带有发光的几何线条和数据流光效，画面中心有微弱的光晕扩散效果，整体风格为科技感数字艺术，构图对称均衡，高清画质，适合用作宣传海报背景
            """;

    /**
     * 优化用户输入的 prompt，提升生图质量
     *
     * @param prompt 用户原始描述
     * @return 优化后的 prompt
     */
    @Override
    public PromptOptimizeResponse optimizePrompt(String prompt, long userId) {
        String optimized = credits.charge(userId, CreditService.Action.PROMPT,
                () -> requestOptimizedPrompt(prompt), StrUtil::isNotBlank);
        PromptOptimizeResponse response = new PromptOptimizeResponse();
        response.setOptimizedPrompt(StrUtil.blankToDefault(optimized, prompt));
        return response;
    }

    private String requestOptimizedPrompt(String prompt) {
        try {
            ChatClient chatClient = chatClientBuilder.build();

            String result = chatClient.prompt()
                    .system(SYSTEM_PROMPT)
                    .user("请优化以下绘图描述：" + prompt)
                    .call()
                    .content();

            if (result == null || result.isBlank()) {
                log.warn("MiMO 返回空结果, prompt={}", prompt);
                return null;
            }

            // 去除可能的 Markdown 代码块包裹
            String optimized = result.strip();
            if (optimized.startsWith("```")) {
                optimized = optimized.replaceAll("^```[a-zA-Z]*\\n?", "").replaceAll("\\n?```$", "").strip();
            }

            return optimized;
        } catch (Exception e) {
            log.error("Prompt 优化失败", e);
            return null;
        }
    }

    /**
     * 提交图片生成任务（异步执行）
     *
     * @param userId  用户 id
     * @param prompt  生图 prompt
     * @param width   图片宽度
     * @param height  图片高度
     * @return 任务 id
     */
    @Override
    public Long submitImageGenerateTask(Long userId, String prompt, Integer width, Integer height) {
        JSONObject params = new JSONObject().set("width", width).set("height", height);
        return submitTask(userId, prompt, params, CreditService.Action.GENERATE);
    }

    @Override
    public Long submitImageEditTask(ImageEditRequest request, User loginUser) {
        ThrowUtils.throwIf(request.pictureId() == null || request.pictureId() <= 0, ErrorCode.PARAMS_ERROR);
        Picture picture = pictureService.getById(request.pictureId());
        ThrowUtils.throwIf(picture == null || picture.getSpaceId() == null, ErrorCode.NOT_FOUND_ERROR, "空间素材不存在");
        Space space = spaceService.getById(picture.getSpaceId());
        ThrowUtils.throwIf(space == null, ErrorCode.NOT_FOUND_ERROR, "空间不存在");
        List<String> permissions = spaceUserAuthManager.getPermissionList(space, loginUser);
        ThrowUtils.throwIf(!permissions.contains(SpaceUserPermissionConstant.PICTURE_EDIT)
                        || !permissions.contains(SpaceUserPermissionConstant.PICTURE_UPLOAD),
                ErrorCode.NO_AUTH_ERROR, "需要素材编辑和上传权限");
        ThrowUtils.throwIf(StrUtil.isBlank(picture.getUrl()), ErrorCode.OPERATION_ERROR, "原图不可用");

        JSONObject params = new JSONObject().set("sourcePictureId", picture.getId())
                .set("sourceSpaceId", picture.getSpaceId());
        String prompt;
        if ("edit".equals(request.mode())) {
            prompt = StrUtil.trim(request.prompt());
            ThrowUtils.throwIf(StrUtil.isBlank(prompt) || prompt.length() > 500,
                    ErrorCode.PARAMS_ERROR, "请输入 1 至 500 字的编辑指令");
        } else if ("expand".equals(request.mode())) {
            String ratio = request.ratio();
            String direction = request.direction();
            ThrowUtils.throwIf(ratio == null || !EXPANSION_RATIOS.contains(ratio)
                            || direction == null || (!EXPANSION_DIRECTIONS.containsKey(direction)
                            && !DashScopeImageEditManager.isAnchor(direction)),
                    ErrorCode.PARAMS_ERROR, "请选择有效的扩图比例和方向");
            if (!"aliyun".equals(imageEditProvider)) {
                validateExpansion(picture.getPicWidth(), picture.getPicHeight(), ratio, direction);
            }
            params.set("ratio", ratio).set("direction", direction);
            String placement = EXPANSION_DIRECTIONS.get(direction);
            if (placement == null) {
                String anchor = direction.replace("top", "上").replace("middle", "中").replace("bottom", "下")
                        .replace("left", "左").replace("center", "中").replace("right", "右").replace("_", "");
                placement = "固定在新画布的" + anchor + "位置并向其余区域";
            }
            prompt = "将原图" + placement
                    + "扩展到 " + ratio + "，保留原图的主体、构图和比例，沿原有透视自然延续边缘，仅补全场景背景，避免添加新人物或重复肢体。";
        } else {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "请选择 AI 编辑或扩图");
        }
        if ("aliyun".equals(imageEditProvider)) {
            dashScopeImageEditManager.checkConfiguration();
        }
        params.set("provider", imageEditProvider);
        return submitTask(loginUser.getId(), prompt, params,
                "expand".equals(request.mode()) ? CreditService.Action.EXPAND : CreditService.Action.EDIT);
    }

    private void validateExpansion(Integer width, Integer height, String ratio, String direction) {
        if (DashScopeImageEditManager.isAnchor(direction)
                || width == null || height == null || width <= 0 || height <= 0) {
            return;
        }
        String[] parts = ratio.split(":");
        long delta = Long.parseLong(parts[0]) * height - Long.parseLong(parts[1]) * width;
        ThrowUtils.throwIf(delta == 0, ErrorCode.PARAMS_ERROR, "目标比例需要与原图不同");
        boolean horizontal = "left".equals(direction) || "right".equals(direction);
        ThrowUtils.throwIf(!"center".equals(direction) && horizontal != (delta > 0),
                ErrorCode.PARAMS_ERROR, "扩展方向与目标比例不匹配");
    }

    private Long submitTask(Long userId, String prompt, JSONObject params, CreditService.Action action) {
        AiGenerateTask task = new AiGenerateTask();
        task.setUserId(userId);
        task.setOriginalPrompt(prompt);
        task.setOptimizedPrompt(prompt);
        task.setStatus(0);
        transactions.executeWithoutResult(status -> {
            String reservation = credits.reserve(userId, action);
            params.set("creditReservation", reservation);
            task.setModelParams(params.toString());
            ThrowUtils.throwIf(aiGenerateTaskMapper.insert(task) != 1,
                    ErrorCode.OPERATION_ERROR, "创建生图任务失败");
            credits.linkTask(reservation, task.getId());
        });
        try {
            CompletableFuture.runAsync(() -> doGenerateImage(task.getId()));
        } catch (RuntimeException rejected) {
            task.setStatus(3);
            task.setErrorMsg("图片任务提交失败，请稍后重试");
            settleTask(task);
            throw rejected;
        }

        // 记录 AI 生图提交日志
        LogAddRequest logAddRequest = new LogAddRequest();
        logAddRequest.setUserId(userId);
        logAddRequest.setOperationType("ai_generate");
        logAddRequest.setTargetType("ai_generate_task");
        logAddRequest.setTargetId(task.getId());
        logAddRequest.setTargetName(prompt);
        logAddRequest.setStatus(1);
        try {
            logService.addLog(logAddRequest);
        } catch (Exception e) {
            log.warn("记录图片任务提交日志失败, taskId={}", task.getId(), e);
        }

        return task.getId();
    }

    /**
     * 异步执行图片生成
     */
    public void doGenerateImage(Long taskId) {
        AiGenerateTask task = aiGenerateTaskMapper.selectById(taskId);
        if (task == null || !Integer.valueOf(0).equals(task.getStatus())) {
            return;
        }

        long startTime = System.currentTimeMillis();
        try {
            if (credits.recoverTask(task.getUserId(), taskId)) {
                return;
            }
            int claimed = aiGenerateTaskMapper.update(null, new LambdaUpdateWrapper<AiGenerateTask>()
                    .eq(AiGenerateTask::getId, taskId)
                    .eq(AiGenerateTask::getStatus, 0)
                    .set(AiGenerateTask::getStatus, 1));
            if (claimed != 1) {
                return;
            }

            // 提交到腾讯混元
            JSONObject modelParams = JSONUtil.parseObj(task.getModelParams());
            Long sourcePictureId = modelParams.getLong("sourcePictureId");
            if (sourcePictureId != null) {
                Picture source = pictureService.getById(sourcePictureId);
                if (source == null || !Objects.equals(source.getSpaceId(), modelParams.getLong("sourceSpaceId"))) {
                    throw new BusinessException(ErrorCode.NOT_FOUND_ERROR, "原图已移除");
                }
                boolean useDashScope = "aliyun".equals(modelParams.getStr("provider"));
                String ratio = modelParams.getStr("ratio");
                String resultUrl = useDashScope
                        ? generateDashScopeEdit(source, task.getOptimizedPrompt(), ratio, modelParams.getStr("direction"))
                        : tencentImageGenerateManager.editImage(source.getUrl(), task.getOptimizedPrompt(), ratio);
                completeTask(task, resultUrl, startTime, true, useDashScope ? ".png" : ".jpg",
                        useDashScope ? ratio : null);
                return;
            }
            int width = modelParams.getInt("width", 1024);
            int height = modelParams.getInt("height", 1024);
            String remoteId = tencentImageGenerateManager.submitTask(task.getOptimizedPrompt(), width, height);
            log.info("生图任务已提交, taskId={}, remoteId={}", taskId, remoteId);

            // 轮询等待结果（最多等待 5 分钟）
            int maxAttempts = 60;
            for (int i = 0; i < maxAttempts; i++) {
                Thread.sleep(5000); // 每 5 秒查一次

                JSONObject queryResult = tencentImageGenerateManager.queryTask(remoteId);

                String status = queryResult.getStr("status");
                log.info("生图任务轮询, remoteId={}, status={}", remoteId, status);

                if ("completed".equals(status) || "done".equals(status) || "succeed".equals(status)) {
                    // 生成成功，从 data 数组中提取图片 URL
                    String imageUrl = null;
                    Object dataObj = queryResult.get("data");
                    if (dataObj instanceof cn.hutool.json.JSONArray dataArray && !dataArray.isEmpty()) {
                        JSONObject firstItem = dataArray.getJSONObject(0);
                        imageUrl = firstItem.getStr("url");
                    } else if (dataObj instanceof JSONObject dataJson) {
                        imageUrl = dataJson.getStr("url");
                        if (imageUrl == null) imageUrl = dataJson.getStr("image_url");
                    }

                    completeTask(task, imageUrl, startTime, false, ".png", null);
                    return;
                } else if ("failed".equals(status) || "error".equals(status)) {
                    task.setStatus(3); // 失败
                    task.setErrorMsg(queryResult.getStr("message", queryResult.getStr("error")));
                    task.setCostTime(System.currentTimeMillis() - startTime);
                    settleTask(task);
                    log.error("生图失败, taskId={}, error={}", taskId, task.getErrorMsg());
                    return;
                }
                // 其他状态继续轮询
            }

            // 超时
            task.setStatus(3);
            task.setErrorMsg("生图超时");
            task.setCostTime(System.currentTimeMillis() - startTime);
            settleTask(task);
            log.error("生图超时, taskId={}", taskId);

        } catch (Exception e) {
            log.error("生图异常, taskId={}", taskId, e);
            task.setStatus(3);
            task.setErrorMsg(e instanceof BusinessException ? e.getMessage() : "图片生成失败，请稍后重试");
            task.setCostTime(System.currentTimeMillis() - startTime);
            settleTask(task);
        }
    }

    private boolean settleTask(AiGenerateTask task) {
        return Boolean.TRUE.equals(transactions.execute(status -> {
            String reservation = JSONUtil.parseObj(task.getModelParams()).getStr("creditReservation");
            if (reservation != null && !credits.finish(reservation, task.getStatus() == 2)) {
                return false;
            }
            ThrowUtils.throwIf(aiGenerateTaskMapper.updateById(task) != 1,
                    ErrorCode.OPERATION_ERROR, "保存图片任务状态失败");
            return true;
        }));
    }

    private String generateDashScopeEdit(Picture source, String prompt, String ratio, String direction)
            throws IOException, InterruptedException {
        if (ratio == null) {
            return dashScopeImageEditManager.editImage(source.getUrl(), prompt);
        }
        File temporarySource = File.createTempFile("ai_expand_source_", ".img");
        ImageDimensions dimensions;
        try {
            cosManager.downloadPicture(source.getUrl(), temporarySource);
            dimensions = ImageDimensions.read(temporarySource);
        } finally {
            Files.deleteIfExists(temporarySource.toPath());
        }
        validateExpansion(dimensions.width(), dimensions.height(), ratio, direction);
        JSONObject expansion = dashScopeImageEditManager.prepareExpansion(
                dimensions.width(), dimensions.height(), ratio, direction);
        return dashScopeImageEditManager.expandImage(source.getUrl(), prompt, expansion);
    }

    private void completeTask(AiGenerateTask task, String imageUrl, long startTime, boolean sourceEdit,
                              String suffix, String targetRatio) throws IOException {
        File tempFile = File.createTempFile("ai_gen_", suffix);
        try {
            if (sourceEdit) {
                SafeImageDownloadUtils.download(imageUrl, tempFile);
            } else {
                HttpUtil.downloadFile(imageUrl, tempFile);
            }
            if (targetRatio != null && !ImageDimensions.read(tempFile).matchesRatio(targetRatio)) {
                throw new BusinessException(ErrorCode.OPERATION_ERROR, "扩图结果未达到所选画幅比例，请重新生成。");
            }
            String owner = String.valueOf(task.getUserId());
            UploadPictureResult result = aiPictureUpload.uploadPicture(tempFile, "ai_generate/" + owner, owner);
            task.setImageUrl(result.getUrl());
            task.setStatus(2);
            task.setCostTime(System.currentTimeMillis() - startTime);
            if (!settleTask(task)) {
                cleanupGeneratedImage(result.getUrl());
            }
        } finally {
            try {
                Files.deleteIfExists(tempFile.toPath());
            } catch (IOException e) {
                log.warn("无法清理 AI 生成临时文件, taskId={}", task.getId(), e);
            }
        }
    }

    /**
     * 把生成的图片保存到公共图库或指定空间。
     */
    @Override
    @Transactional
    public PictureVO saveGeneratedPicture(Long taskId, Long spaceId, String picName, User loginUser) {
        AiGenerateTask task = lockTaskForUser(taskId, loginUser);
        if (task.getPictureId() != null) {
            Picture existing = pictureService.getById(task.getPictureId());
            ThrowUtils.throwIf(existing == null, ErrorCode.NOT_FOUND_ERROR, "已保存的图片不存在");
            return pictureService.getPictureVO(existing, null);
        }
        ThrowUtils.throwIf(task.getStatus() == null || task.getStatus() != 2,
                ErrorCode.OPERATION_ERROR, "任务尚未生成完成，无法保存");
        String imageUrl = task.getImageUrl();
        ThrowUtils.throwIf(StrUtil.isBlank(imageUrl), ErrorCode.OPERATION_ERROR, "生成图片不存在");

        Long sourceSpaceId = StrUtil.isBlank(task.getModelParams()) ? null
                : JSONUtil.parseObj(task.getModelParams()).getLong("sourceSpaceId");
        ThrowUtils.throwIf(sourceSpaceId != null && !sourceSpaceId.equals(spaceId),
                ErrorCode.NO_AUTH_ERROR, "编辑结果只能另存到原素材空间");
        PictureUploadRequest uploadRequest = new PictureUploadRequest();
        uploadRequest.setFileUrl(imageUrl);
        uploadRequest.setSpaceId(spaceId);
        uploadRequest.setPicName(resolvePictureName(task, picName));
        // 复用普通上传流程：校验空间权限/额度、生成缩略图与分析数据。
        PictureVO pictureVO = pictureService.uploadPicture(imageUrl, uploadRequest, loginUser);

        task.setPictureId(pictureVO.getId());
        task.setImageUrl(pictureVO.getUrl());
        ThrowUtils.throwIf(aiGenerateTaskMapper.updateById(task) != 1,
                ErrorCode.OPERATION_ERROR, "保存生成任务失败");
        cleanupAfterCommit(imageUrl);
        return pictureVO;
    }

    /**
     * 放弃保存生成结果，并清理临时文件。
     */
    @Override
    @Transactional
    public boolean discardGeneratedPicture(Long taskId, User loginUser) {
        AiGenerateTask task = lockTaskForUser(taskId, loginUser);
        ThrowUtils.throwIf(task.getPictureId() != null,
                ErrorCode.OPERATION_ERROR, "图片已保存，不能放弃");
        ThrowUtils.throwIf(task.getStatus() == null || task.getStatus() != 2,
                ErrorCode.OPERATION_ERROR, "任务尚未生成完成，无法放弃");
        // updateById 默认忽略 null 字段，放弃时必须显式清空 imageUrl/pictureId。
        aiGenerateTaskMapper.update(null, new LambdaUpdateWrapper<AiGenerateTask>()
                .eq(AiGenerateTask::getId, taskId)
                .set(AiGenerateTask::getStatus, 4)
                .set(AiGenerateTask::getImageUrl, null)
                .set(AiGenerateTask::getPictureId, null)
                .set(AiGenerateTask::getUpdateTime, new Date()));
        cleanupAfterCommit(task.getImageUrl());
        return true;
    }

    private AiGenerateTask lockTaskForUser(Long taskId, User loginUser) {
        ThrowUtils.throwIf(taskId == null || taskId <= 0, ErrorCode.PARAMS_ERROR, "任务 id 无效");
        AiGenerateTask task = aiGenerateTaskMapper.selectOne(new LambdaQueryWrapper<AiGenerateTask>()
                .eq(AiGenerateTask::getId, taskId)
                .eq(AiGenerateTask::getUserId, loginUser.getId())
                .last("FOR UPDATE"));
        ThrowUtils.throwIf(task == null, ErrorCode.NOT_FOUND_ERROR, "任务不存在");
        return task;
    }

    private void cleanupAfterCommit(String imageUrl) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                cleanupGeneratedImage(imageUrl);
            }
        });
    }

    private String resolvePictureName(AiGenerateTask task, String picName) {
        if (StrUtil.isNotBlank(picName)) {
            return StrUtil.subPre(picName.trim(), 128);
        }
        String prompt = StrUtil.blankToDefault(task.getOriginalPrompt(), "AI生成");
        return StrUtil.subPre("AI生成_" + prompt, 128);
    }

    private void cleanupGeneratedImage(String imageUrl) {
        if (StrUtil.isBlank(imageUrl)) {
            return;
        }
        try {
            cosManager.deleteAiGeneratedImage(imageUrl);
        } catch (Exception e) {
            // 清理失败不应影响保存/放弃已经完成的结果。
            log.warn("清理 AI 生成临时图片失败, url={}", imageUrl, e);
        }
    }

    @Override
    public Page<AiGenerateTaskVO> listTaskPage(AiGenerateTaskQueryRequest request) {
        long current = Math.max(1, request == null ? 1 : request.getCurrent());
        long size = Math.min(100, Math.max(1, request == null ? 10 : request.getPageSize()));
        LambdaQueryWrapper<AiGenerateTask> wrapper = new LambdaQueryWrapper<>();
        if (request != null) {
            wrapper.eq(request.getUserId() != null, AiGenerateTask::getUserId, request.getUserId());
            wrapper.eq(request.getStatus() != null, AiGenerateTask::getStatus, request.getStatus());
            if (StrUtil.isNotBlank(request.getSearchText())) {
                String keyword = request.getSearchText().trim();
                wrapper.and(qw -> qw.like(AiGenerateTask::getOriginalPrompt, keyword)
                        .or()
                        .like(AiGenerateTask::getOptimizedPrompt, keyword)
                        .or()
                        .like(AiGenerateTask::getErrorMsg, keyword));
            }
        }
        wrapper.orderByDesc(AiGenerateTask::getCreateTime);
        Page<AiGenerateTask> page = aiGenerateTaskMapper.selectPage(new Page<>(current, size), wrapper);
        List<AiGenerateTaskVO> records = page.getRecords().stream().map(task -> {
            AiGenerateTaskVO vo = new AiGenerateTaskVO();
            BeanUtils.copyProperties(task, vo);
            return vo;
        }).collect(Collectors.toList());
        Set<Long> userIds = records.stream()
                .map(AiGenerateTaskVO::getUserId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (!userIds.isEmpty()) {
            Map<Long, User> userMap = userService.listByIds(userIds).stream()
                    .collect(Collectors.toMap(User::getId, user -> user));
            for (AiGenerateTaskVO vo : records) {
                User user = userMap.get(vo.getUserId());
                if (user != null) {
                    vo.setUserAccount(user.getUserAccount());
                    vo.setUserName(user.getUserName());
                }
            }
        }
        Page<AiGenerateTaskVO> voPage = new Page<>(page.getCurrent(), page.getSize(), page.getTotal());
        voPage.setRecords(records);
        return voPage;
    }

    /**
     * 查询生图任务状态
     *
     * @param taskId 任务 id
     * @return 任务状态
     */
    @Override
    public TaskStatusResponse queryTaskStatus(Long taskId, User loginUser) {
        AiGenerateTask task = aiGenerateTaskMapper.selectById(taskId);
        ThrowUtils.throwIf(task == null, ErrorCode.NOT_FOUND_ERROR, "任务不存在");
        ThrowUtils.throwIf(!Objects.equals(task.getUserId(), loginUser.getId()),
                ErrorCode.NO_AUTH_ERROR, "只能操作自己的生成任务");

        if ((Integer.valueOf(0).equals(task.getStatus()) || Integer.valueOf(1).equals(task.getStatus()))
                && credits.recoverTask(loginUser.getId(), taskId)) {
            task = aiGenerateTaskMapper.selectById(taskId);
            ThrowUtils.throwIf(task == null, ErrorCode.NOT_FOUND_ERROR, "任务不存在");
        }
        TaskStatusResponse response = new TaskStatusResponse();
        response.setTaskId(task.getId());
        response.setStatus(task.getStatus());
        response.setImageUrl(task.getImageUrl());
        response.setPictureId(task.getPictureId());
        response.setErrorMsg(task.getErrorMsg());
        return response;
    }
}
