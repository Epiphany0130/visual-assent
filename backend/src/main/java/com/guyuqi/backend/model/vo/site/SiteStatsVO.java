package com.guyuqi.backend.model.vo.site;

import lombok.Data;

import java.io.Serializable;

/**
 * 首页公开统计（只返回聚合数字，不含任何业务明细）
 */
@Data
public class SiteStatsVO implements Serializable {

    /**
     * 已通过审核的视觉素材数
     */
    private Long pictureCount;

    /**
     * 协作空间数
     */
    private Long spaceCount;

    /**
     * 累计成功下载次数
     */
    private Long downloadCount;

    /**
     * AI 成功生成次数
     */
    private Long aiGeneratedCount;

    private static final long serialVersionUID = 1L;
}
