package com.guyuqi.backend.model.dto.ai;

public record ImageEditRequest(Long pictureId, String mode, String prompt, String ratio, String direction) {
}
