package com.guyuqi.backend.manager.ai;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TencentImageGenerateManagerTest {

    @Test
    void rejectsARequestBeforeNetworkAccessWhenKeyIsMissing() {
        var manager = new TencentImageGenerateManager();
        assertThatThrownBy(() -> manager.submitTask("demo", 1024, 1024))
                .hasMessageContaining("TENCENT_IMAGE_API_KEY");
    }


    @Test
    void explainsTokenHubBillingFailure() {
        assertThat(TencentImageGenerateManager.editFailure(402).getMessage())
                .contains("TokenHub", "计费", "minimax-image-h3");
    }
}
