package com.guyuqi.backend.manager.ai;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class TencentImageGenerateManagerTest {

    @Test
    void explainsTokenHubBillingFailure() {
        assertThat(TencentImageGenerateManager.editFailure(402).getMessage())
                .contains("TokenHub", "计费", "minimax-image-h3");
    }
}
