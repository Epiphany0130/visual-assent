package com.guyuqi.backend.model.dto.ai;

import lombok.Data;

import java.io.Serializable;

/**
 * 保存 AI 生成图片的请求
 */
@Data
public class AiGenerateSaveRequest implements Serializable {

    /**
     * 目标空间 id；不传表示保存到公共图库
     */
    private Long spaceId;

    /**
     * 图片名称；不传时按 prompt 生成默认名称
     */
    private String picName;

    private static final long serialVersionUID = 1L;
}
