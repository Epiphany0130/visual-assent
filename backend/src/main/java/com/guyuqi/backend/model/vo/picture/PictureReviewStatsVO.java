package com.guyuqi.backend.model.vo.picture;

import lombok.Data;

import java.io.Serializable;

/**
 * 管理后台图片审核统计
 */
@Data
public class PictureReviewStatsVO implements Serializable {

    /** 待人工审核的图片数 */
    private Long pendingCount;

    /** 被 AI 审核标记、需要人工复核的图片数 */
    private Long aiFlaggedCount;

    private static final long serialVersionUID = 1L;
}
