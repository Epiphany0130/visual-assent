package com.guyuqi.backend.controller;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.guyuqi.backend.annotation.AuthCheck;
import com.guyuqi.backend.common.BaseResponse;
import com.guyuqi.backend.common.ResultUtils;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.constant.UserConstant;
import com.guyuqi.backend.exception.ThrowUtils;
import com.guyuqi.backend.model.dto.ai.AiGenerateSaveRequest;
import com.guyuqi.backend.model.dto.ai.AiGenerateTaskQueryRequest;
import com.guyuqi.backend.model.dto.ai.ImageGenerateRequest;
import com.guyuqi.backend.model.dto.ai.ImageEditRequest;
import com.guyuqi.backend.model.dto.ai.PromptOptimizeRequest;
import com.guyuqi.backend.model.dto.ai.PromptOptimizeResponse;
import com.guyuqi.backend.model.dto.ai.TaskStatusResponse;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.model.vo.ai.AiGenerateTaskVO;
import com.guyuqi.backend.model.vo.picture.PictureVO;
import com.guyuqi.backend.service.AiGenerateService;
import com.guyuqi.backend.service.UserService;
import jakarta.annotation.Resource;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.*;

/**
 * AI 绘图接口
 */
@Slf4j
@RestController
@RequestMapping("/ai/generate")
public class AiGenerateController {

    @Resource
    private AiGenerateService aiGenerateService;

    @Resource
    private UserService userService;

    /**
     * 优化 prompt
     *
     * @param promptOptimizeRequest prompt 优化请求
     * @return 优化后的 prompt
     */
    @PostMapping("/prompt/optimize")
    public BaseResponse<PromptOptimizeResponse> optimizePrompt(
            @RequestBody PromptOptimizeRequest promptOptimizeRequest, HttpServletRequest request) {
        String prompt = promptOptimizeRequest.getPrompt();
        ThrowUtils.throwIf(prompt == null || prompt.isBlank(), ErrorCode.PARAMS_ERROR, "prompt 不能为空");
        ThrowUtils.throwIf(prompt.length() > 500, ErrorCode.PARAMS_ERROR, "prompt 过长");
        PromptOptimizeResponse result = aiGenerateService.optimizePrompt(prompt, userService.getLoginUser(request).getId());
        return ResultUtils.success(result);
    }

    /**
     * 提交图片生成任务
     *
     * @param imageGenerateRequest 生图请求
     * @param request              HTTP 请求
     * @return 任务 id
     */
    @PostMapping("/image")
    public BaseResponse<Long> generateImage(
            @RequestBody ImageGenerateRequest imageGenerateRequest,
            HttpServletRequest request) {
        String prompt = imageGenerateRequest.getPrompt();
        ThrowUtils.throwIf(prompt == null || prompt.isBlank(), ErrorCode.PARAMS_ERROR, "prompt 不能为空");

        Integer width = imageGenerateRequest.getWidth();
        Integer height = imageGenerateRequest.getHeight();
        // 默认 1024x1024
        if (width == null || width <= 0) width = 1024;
        if (height == null || height <= 0) height = 1024;

        User loginUser = userService.getLoginUser(request);
        Long taskId = aiGenerateService.submitImageGenerateTask(loginUser.getId(), prompt, width, height);
        return ResultUtils.success(taskId);
    }

    @PostMapping("/image/edit")
    public BaseResponse<Long> editImage(@RequestBody ImageEditRequest body, HttpServletRequest request) {
        return ResultUtils.success(aiGenerateService.submitImageEditTask(body, userService.getLoginUser(request)));
    }

    /**
     * 管理后台分页查询生图任务日志。
     *
     * @param request 查询条件
     * @return 任务日志分页
     */
    @PostMapping("/task/list/page")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    public BaseResponse<Page<AiGenerateTaskVO>> listTaskPage(@RequestBody AiGenerateTaskQueryRequest request) {
        return ResultUtils.success(aiGenerateService.listTaskPage(request));
    }

    /**
     * 查询生图任务状态
     *
     * @param taskId 任务 id
     * @return 任务状态
     */
    @GetMapping("/task/{taskId}")
    public BaseResponse<TaskStatusResponse> queryTaskStatus(@PathVariable Long taskId, HttpServletRequest request) {
        ThrowUtils.throwIf(taskId == null || taskId <= 0, ErrorCode.PARAMS_ERROR, "taskId 无效");
        TaskStatusResponse result = aiGenerateService.queryTaskStatus(taskId, userService.getLoginUser(request));
        return ResultUtils.success(result);
    }

    /**
     * 把生成结果保存到公共图库或指定空间。
     *
     * @param taskId              任务 id
     * @param aiGenerateSaveRequest 保存参数；spaceId 为空表示公共图库
     * @param request             HTTP 请求
     * @return 入库后的图片
     */
    @PostMapping("/task/{taskId}/save")
    public BaseResponse<PictureVO> saveGeneratedPicture(
            @PathVariable Long taskId,
            @RequestBody(required = false) AiGenerateSaveRequest aiGenerateSaveRequest,
            HttpServletRequest request) {
        ThrowUtils.throwIf(taskId == null || taskId <= 0, ErrorCode.PARAMS_ERROR, "taskId 无效");
        User loginUser = userService.getLoginUser(request);
        Long spaceId = aiGenerateSaveRequest == null ? null : aiGenerateSaveRequest.getSpaceId();
        String picName = aiGenerateSaveRequest == null ? null : aiGenerateSaveRequest.getPicName();
        return ResultUtils.success(aiGenerateService.saveGeneratedPicture(taskId, spaceId, picName, loginUser));
    }

    /**
     * 放弃保存生成结果。
     *
     * @param taskId  任务 id
     * @param request HTTP 请求
     * @return 是否成功
     */
    @PostMapping("/task/{taskId}/discard")
    public BaseResponse<Boolean> discardGeneratedPicture(@PathVariable Long taskId,
                                                         HttpServletRequest request) {
        ThrowUtils.throwIf(taskId == null || taskId <= 0, ErrorCode.PARAMS_ERROR, "taskId 无效");
        User loginUser = userService.getLoginUser(request);
        return ResultUtils.success(aiGenerateService.discardGeneratedPicture(taskId, loginUser));
    }
}
