package com.guyuqi.backend.model.vo.ai;

import lombok.Data;

import java.io.Serializable;
import java.util.Date;

/**
 * 管理后台 AI 生图任务日志
 */
@Data
public class AiGenerateTaskVO implements Serializable {

    private Long id;

    private Long userId;

    private String userAccount;

    private String userName;

    private String originalPrompt;

    private String optimizedPrompt;

    /** 0-待生成; 1-生成中; 2-成功; 3-失败; 4-已放弃 */
    private Integer status;

    private String imageUrl;

    private Long pictureId;

    private String errorMsg;

    private Long costTime;

    private Date createTime;

    private Date updateTime;

    private static final long serialVersionUID = 1L;
}
