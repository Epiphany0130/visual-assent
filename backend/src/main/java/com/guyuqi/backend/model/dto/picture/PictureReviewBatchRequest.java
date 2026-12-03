package com.guyuqi.backend.model.dto.picture;

import lombok.Data;

import java.io.Serializable;
import java.util.List;

/**
 * 批量图片审核请求
 */
@Data
public class PictureReviewBatchRequest implements Serializable {

    /** 待审核图片 id 列表 */
    private List<Long> ids;

    /** 状态：1-通过, 2-拒绝 */
    private Integer reviewStatus;

    /** 审核信息；批量拒绝时必填 */
    private String reviewMessage;

    private static final long serialVersionUID = 1L;
}
