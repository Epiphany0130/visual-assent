package com.guyuqi.backend.service;

import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.guyuqi.backend.model.dto.ai.ImageEditRequest;
import com.guyuqi.backend.model.dto.ai.AiGenerateTaskQueryRequest;
import com.guyuqi.backend.model.dto.ai.PromptOptimizeResponse;
import com.guyuqi.backend.model.dto.ai.TaskStatusResponse;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.model.vo.ai.AiGenerateTaskVO;
import com.guyuqi.backend.model.vo.picture.PictureVO;

/**
 * AI 绘图服务接口
 */
public interface AiGenerateService {

    /**
     * 优化用户输入的 prompt，提升生图质量
     *
     * @param prompt 用户原始描述
     * @return 优化后的 prompt
     */
    PromptOptimizeResponse optimizePrompt(String prompt, long userId);

    /**
     * 提交图片生成任务（异步执行）
     *
     * @param userId  用户 id
     * @param prompt  生图 prompt
     * @param width   图片宽度
     * @param height  图片高度
     * @return 任务 id
     */
    Long submitImageGenerateTask(Long userId, String prompt, Integer width, Integer height);

    /**
     * 管理后台分页查询 AI 生图任务日志。
     *
     * @param request 查询条件
     * @return 任务日志分页
     */
    Page<AiGenerateTaskVO> listTaskPage(AiGenerateTaskQueryRequest request);

    /**
     * 查询生图任务状态
     *
     * @param taskId 任务 id
     * @return 任务状态
     */
    TaskStatusResponse queryTaskStatus(Long taskId, User loginUser);

    Long submitImageEditTask(ImageEditRequest request, User loginUser);

    /**
     * 把生成的图片保存到公共图库或指定空间
     *
     * @param taskId   任务 id
     * @param spaceId  目标空间 id；为空表示公共图库
     * @param picName  图片名称；为空时按 prompt 生成默认名称
     * @param loginUser 当前登录用户
     * @return 入库后的图片
     */
    PictureVO saveGeneratedPicture(Long taskId, Long spaceId, String picName, User loginUser);

    /**
     * 放弃保存生成结果，并清理临时文件
     *
     * @param taskId    任务 id
     * @param loginUser 当前登录用户
     * @return 是否成功
     */
    boolean discardGeneratedPicture(Long taskId, User loginUser);
}
