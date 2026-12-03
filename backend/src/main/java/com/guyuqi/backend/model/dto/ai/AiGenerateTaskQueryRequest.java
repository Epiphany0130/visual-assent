package com.guyuqi.backend.model.dto.ai;

import com.guyuqi.backend.common.PageRequest;
import lombok.Data;

import java.io.Serializable;

/**
 * AI 生图任务分页查询请求
 */
@Data
public class AiGenerateTaskQueryRequest extends PageRequest implements Serializable {

    /** 发起用户 id */
    private Long userId;

    /** 任务状态：0-待生成; 1-生成中; 2-成功; 3-失败; 4-已放弃 */
    private Integer status;

    /** 搜索 prompt 或错误信息 */
    private String searchText;

    private static final long serialVersionUID = 1L;
}
