package com.guyuqi.backend.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.guyuqi.backend.mapper.AiGenerateTaskMapper;
import com.guyuqi.backend.mapper.LogMapper;
import com.guyuqi.backend.mapper.PictureMapper;
import com.guyuqi.backend.mapper.SpaceMapper;
import com.guyuqi.backend.model.entity.AiGenerateTask;
import com.guyuqi.backend.model.entity.Log;
import com.guyuqi.backend.model.entity.Picture;
import com.guyuqi.backend.model.entity.Space;
import com.guyuqi.backend.model.enums.PictureReviewStatusEnum;
import com.guyuqi.backend.model.vo.site.SiteStatsVO;
import com.guyuqi.backend.service.SiteStatsService;
import jakarta.annotation.Resource;
import org.springframework.stereotype.Service;

/**
 * 站点公开统计服务实现
 *
 * <p>首页「06 数据」的四格指标全部来自真实表聚合，不再使用写死的示意值。</p>
 */
@Service
public class SiteStatsServiceImpl implements SiteStatsService {

    /**
     * 操作日志中的下载类型（见 operation_log.operationType 注释）
     */
    private static final String OPERATION_DOWNLOAD = "download";

    /**
     * 操作状态：1-成功
     */
    private static final int LOG_STATUS_SUCCESS = 1;

    /**
     * AI 任务状态：2-成功
     */
    private static final int AI_TASK_STATUS_SUCCESS = 2;

    @Resource
    private PictureMapper pictureMapper;

    @Resource
    private SpaceMapper spaceMapper;

    @Resource
    private LogMapper logMapper;

    @Resource
    private AiGenerateTaskMapper aiGenerateTaskMapper;

    @Override
    public SiteStatsVO getSiteStats() {
        SiteStatsVO stats = new SiteStatsVO();
        stats.setPictureCount(pictureMapper.selectCount(
                new LambdaQueryWrapper<Picture>()
                        .eq(Picture::getReviewStatus, PictureReviewStatusEnum.PASS.getValue())));
        stats.setSpaceCount(spaceMapper.selectCount(new LambdaQueryWrapper<Space>()));
        stats.setDownloadCount(logMapper.selectCount(
                new LambdaQueryWrapper<Log>()
                        .eq(Log::getOperationType, OPERATION_DOWNLOAD)
                        .eq(Log::getStatus, LOG_STATUS_SUCCESS)));
        stats.setAiGeneratedCount(aiGenerateTaskMapper.selectCount(
                new LambdaQueryWrapper<AiGenerateTask>()
                        .eq(AiGenerateTask::getStatus, AI_TASK_STATUS_SUCCESS)));
        return stats;
    }
}
