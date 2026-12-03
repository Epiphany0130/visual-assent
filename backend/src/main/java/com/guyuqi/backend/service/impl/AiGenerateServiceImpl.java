package com.guyuqi.backend.service.impl;

import cn.hutool.core.date.DateUtil;
import cn.hutool.core.util.StrUtil;
import cn.hutool.http.HttpUtil;
import cn.hutool.json.JSONObject;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.exception.ThrowUtils;
import com.guyuqi.backend.manager.CosManager;
import com.guyuqi.backend.manager.ai.TencentImageGenerateManager;
import com.guyuqi.backend.manager.upload.AiPictureUpload;
import com.guyuqi.backend.mapper.AiGenerateTaskMapper;
import com.guyuqi.backend.model.dto.ai.AiGenerateTaskQueryRequest;
import com.guyuqi.backend.model.dto.ai.PromptOptimizeResponse;
import com.guyuqi.backend.model.dto.ai.TaskStatusResponse;
import com.guyuqi.backend.model.dto.picture.PictureUploadRequest;
import com.guyuqi.backend.model.dto.file.UploadPictureResult;
import com.guyuqi.backend.model.entity.AiGenerateTask;
import com.guyuqi.backend.model.entity.Picture;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.model.dto.log.LogAddRequest;
import com.guyuqi.backend.model.vo.ai.AiGenerateTaskVO;
import com.guyuqi.backend.model.vo.picture.PictureVO;
import com.guyuqi.backend.service.AiGenerateService;
import com.guyuqi.backend.service.LogService;
import com.guyuqi.backend.service.PictureService;
import com.guyuqi.backend.service.UserService;
import jakarta.annotation.Resource;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Service;

import java.io.File;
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

    @Resource
    private ChatClient.Builder chatClientBuilder;

    @Resource
    private TencentImageGenerateManager tencentImageGenerateManager;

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
    public PromptOptimizeResponse optimizePrompt(String prompt) {
        PromptOptimizeResponse response = new PromptOptimizeResponse();
        try {
            ChatClient chatClient = chatClientBuilder.build();

            String result = chatClient.prompt()
                    .system(SYSTEM_PROMPT)
                    .user("请优化以下绘图描述：" + prompt)
                    .call()
                    .content();

            if (result == null || result.isBlank()) {
                log.warn("MiMO 返回空结果, prompt={}", prompt);
                response.setOptimizedPrompt(prompt);
                return response;
            }

            // 去除可能的 Markdown 代码块包裹
            String optimized = result.strip();
            if (optimized.startsWith("```")) {
                optimized = optimized.replaceAll("^```[a-zA-Z]*\\n?", "").replaceAll("\\n?```$", "").strip();
            }

            response.setOptimizedPrompt(optimized);
        } catch (Exception e) {
            log.error("Prompt 优化失败, prompt={}", prompt, e);
            response.setOptimizedPrompt(prompt);
        }
        return response;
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
        // 创建任务记录
        AiGenerateTask task = new AiGenerateTask();
        task.setUserId(userId);
        task.setOriginalPrompt(prompt);
        task.setOptimizedPrompt(prompt);
        task.setStatus(0); // 待生成
        task.setModelParams("{\"width\":" + width + ",\"height\":" + height + "}");
        aiGenerateTaskMapper.insert(task);

        // 异步执行生图
        CompletableFuture.runAsync(() -> doGenerateImage(task.getId()));

        // 记录 AI 生图提交日志
        LogAddRequest logAddRequest = new LogAddRequest();
        logAddRequest.setUserId(userId);
        logAddRequest.setOperationType("ai_generate");
        logAddRequest.setTargetType("ai_generate_task");
        logAddRequest.setTargetId(task.getId());
        logAddRequest.setTargetName(prompt);
        logAddRequest.setStatus(1);
        logService.addLog(logAddRequest);

        return task.getId();
    }

    /**
     * 异步执行图片生成
     */
    public void doGenerateImage(Long taskId) {
        AiGenerateTask task = aiGenerateTaskMapper.selectById(taskId);
        if (task == null) {
            return;
        }

        long startTime = System.currentTimeMillis();
        try {
            // 更新为生成中
            task.setStatus(1);
            aiGenerateTaskMapper.updateById(task);

            // 提交到腾讯混元
            JSONObject modelParams = cn.hutool.json.JSONUtil.parseObj(task.getModelParams());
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

                    // 下载图片到临时文件
                    File tempFile = File.createTempFile("ai_gen_", ".png");
                    try {
                        HttpUtil.downloadFile(imageUrl, tempFile);
                        // 复用上传模板：上传 COS + 图片处理 + 标签 + OCR + 颜色分析 + AI 分析
                        String uploadPathPrefix = String.format("ai_generate/%d", task.getUserId());
                        UploadPictureResult result = aiPictureUpload.uploadPicture(tempFile, uploadPathPrefix, String.valueOf(task.getUserId()));
                        // 只上传到临时目录；用户选择保存位置后再正式入库。
                        task.setImageUrl(result.getUrl());
                    } finally {
                        tempFile.delete();
                    }
                    task.setStatus(2); // 成功
                    task.setCostTime(System.currentTimeMillis() - startTime);
                    aiGenerateTaskMapper.updateById(task);
                    log.info("生图成功, taskId={}, 耗时={}ms, pictureId={}", taskId, task.getCostTime(), task.getPictureId());
                    return;
                } else if ("failed".equals(status) || "error".equals(status)) {
                    task.setStatus(3); // 失败
                    task.setErrorMsg(queryResult.getStr("message", queryResult.getStr("error")));
                    task.setCostTime(System.currentTimeMillis() - startTime);
                    aiGenerateTaskMapper.updateById(task);
                    log.error("生图失败, taskId={}, error={}", taskId, task.getErrorMsg());
                    return;
                }
                // 其他状态继续轮询
            }

            // 超时
            task.setStatus(3);
            task.setErrorMsg("生图超时");
            task.setCostTime(System.currentTimeMillis() - startTime);
            aiGenerateTaskMapper.updateById(task);
            log.error("生图超时, taskId={}", taskId);

        } catch (Exception e) {
            log.error("生图异常, taskId={}", taskId, e);
            task.setStatus(3);
            task.setErrorMsg(e.getMessage());
            task.setCostTime(System.currentTimeMillis() - startTime);
            aiGenerateTaskMapper.updateById(task);
        }
    }

    /**
     * 把生成的图片保存到公共图库或指定空间。
     */
    @Override
    public PictureVO saveGeneratedPicture(Long taskId, Long spaceId, String picName, User loginUser) {
        AiGenerateTask task = getTaskForUser(taskId, loginUser);
        if (task.getPictureId() != null) {
            Picture existing = pictureService.getById(task.getPictureId());
            ThrowUtils.throwIf(existing == null, ErrorCode.NOT_FOUND_ERROR, "已保存的图片不存在");
            return pictureService.getPictureVO(existing, null);
        }
        ThrowUtils.throwIf(task.getStatus() == null || task.getStatus() != 2,
                ErrorCode.OPERATION_ERROR, "任务尚未生成完成，无法保存");
        String imageUrl = task.getImageUrl();
        ThrowUtils.throwIf(StrUtil.isBlank(imageUrl), ErrorCode.OPERATION_ERROR, "生成图片不存在");

        PictureUploadRequest uploadRequest = new PictureUploadRequest();
        uploadRequest.setFileUrl(imageUrl);
        uploadRequest.setSpaceId(spaceId);
        uploadRequest.setPicName(resolvePictureName(task, picName));
        // 复用普通上传流程：校验空间权限/额度、生成缩略图与分析数据。
        PictureVO pictureVO = pictureService.uploadPicture(imageUrl, uploadRequest, loginUser);

        task.setPictureId(pictureVO.getId());
        task.setImageUrl(pictureVO.getUrl());
        aiGenerateTaskMapper.updateById(task);
        // 正式入库后再清理临时生成文件，避免保存失败时把原图也删掉。
        cleanupGeneratedImage(imageUrl);
        return pictureVO;
    }

    /**
     * 放弃保存生成结果，并清理临时文件。
     */
    @Override
    public boolean discardGeneratedPicture(Long taskId, User loginUser) {
        AiGenerateTask task = getTaskForUser(taskId, loginUser);
        ThrowUtils.throwIf(task.getPictureId() != null,
                ErrorCode.OPERATION_ERROR, "图片已保存，不能放弃");
        ThrowUtils.throwIf(task.getStatus() == null || task.getStatus() != 2,
                ErrorCode.OPERATION_ERROR, "任务尚未生成完成，无法放弃");
        cleanupGeneratedImage(task.getImageUrl());
        // updateById 默认忽略 null 字段，放弃时必须显式清空 imageUrl/pictureId。
        aiGenerateTaskMapper.update(null, new LambdaUpdateWrapper<AiGenerateTask>()
                .eq(AiGenerateTask::getId, taskId)
                .set(AiGenerateTask::getStatus, 4)
                .set(AiGenerateTask::getImageUrl, null)
                .set(AiGenerateTask::getPictureId, null)
                .set(AiGenerateTask::getUpdateTime, new Date()));
        return true;
    }

    private AiGenerateTask getTaskForUser(Long taskId, User loginUser) {
        ThrowUtils.throwIf(taskId == null || taskId <= 0, ErrorCode.PARAMS_ERROR, "任务 id 无效");
        AiGenerateTask task = aiGenerateTaskMapper.selectById(taskId);
        ThrowUtils.throwIf(task == null, ErrorCode.NOT_FOUND_ERROR, "任务不存在");
        boolean owner = task.getUserId() != null && task.getUserId().equals(loginUser.getId());
        ThrowUtils.throwIf(!owner, ErrorCode.NO_AUTH_ERROR, "只能操作自己的生成任务");
        return task;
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
    public TaskStatusResponse queryTaskStatus(Long taskId) {
        AiGenerateTask task = aiGenerateTaskMapper.selectById(taskId);
        if (task == null) {
            throw new BusinessException(ErrorCode.NOT_FOUND_ERROR, "任务不存在");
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
