package com.guyuqi.backend.manager.ai;

import cn.hutool.json.JSONUtil;
import com.guyuqi.backend.exception.BusinessException;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DashScopeImageEditManagerTest {

    @Test
    void anchorsOriginalAtTopLeftAndPreservesTargetRatio() {
        var parameters = DashScopeImageEditManager.expansionParameters(1200, 800, "16:9", "top_left");
        assertThat(parameters.getDouble("left_scale")).isEqualTo(1);
        assertThat(parameters.getDouble("top_scale")).isEqualTo(1);
        assertThat(parameters.getDouble("right_scale")).isGreaterThan(1);
        assertThat(parameters.getDouble("bottom_scale")).isGreaterThan(1);
        double width = 1200 * parameters.getDouble("right_scale");
        double height = 800 * parameters.getDouble("bottom_scale");
        assertThat(width / height).isCloseTo(16.0 / 9.0, org.assertj.core.data.Offset.offset(0.00001));
    }

    @Test
    void expandsOnBothAxesEvenWhenTargetRatioMatchesTheOriginal() {
        var parameters = DashScopeImageEditManager.expansionParameters(1000, 1000, "1:1", "bottom_right");
        assertThat(parameters.getDouble("right_scale")).isEqualTo(1);
        assertThat(parameters.getDouble("bottom_scale")).isEqualTo(1);
        assertThat(parameters.getDouble("left_scale")).isGreaterThan(1);
        assertThat(parameters.getDouble("top_scale")).isGreaterThan(1);
    }

    @Test
    void calculatesExpansionFromTheDecodedImageInsteadOfPortraitMetadata() throws Exception {
        var file = java.io.File.createTempFile("source-dimensions-", ".jpg");
        try {
            javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(1200, 800,
                    java.awt.image.BufferedImage.TYPE_INT_RGB), "jpg", file);
            var dimensions = com.guyuqi.backend.utils.ImageDimensions.read(file);
            var parameters = DashScopeImageEditManager.expansionParameters(
                    dimensions.width(), dimensions.height(), "16:9", "center");
            assertThat(parameters.getDouble("left_scale"))
                    .isCloseTo(1.09259259, org.assertj.core.data.Offset.offset(0.0001));
            assertThat(dimensions.matchesRatio("16:9")).isFalse();
        } finally {
            java.nio.file.Files.deleteIfExists(file.toPath());
        }
    }

    @Test
    void sendsOnlyRightExpansionForSquareToLandscape() {
        var parameters = DashScopeImageEditManager.expansionParameters(1000, 1000, "16:9", "right");
        assertThat(parameters.getDouble("right_scale")).isCloseTo(16.0 / 9.0, org.assertj.core.data.Offset.offset(0.0001));
        assertThat(parameters.getDouble("left_scale")).isEqualTo(1);
        assertThat(parameters.getDouble("top_scale")).isEqualTo(1);
    }

    @Test
    void dividesVerticalExpansionEquallyForCenter() {
        var parameters = DashScopeImageEditManager.expansionParameters(1200, 1200, "3:4", "center");
        assertThat(parameters.getDouble("top_scale")).isEqualTo(parameters.getDouble("bottom_scale"));
        assertThat(parameters.getDouble("top_scale")).isCloseTo(7.0 / 6.0, org.assertj.core.data.Offset.offset(0.0001));
    }

    @Test
    void reportsAnUnsupportedSingleSideExpansion() {
        assertThatThrownBy(() -> DashScopeImageEditManager.expansionParameters(900, 1600, "16:9", "left"))
                .isInstanceOf(BusinessException.class).hasMessageContaining("扩图比例");
    }

    @Test
    void extractsTheImageFromQwenResponseContent() {
        var result = JSONUtil.parseObj("""
                {"output":{"choices":[{"message":{"content":[{"text":"完成"},{"image":"https://example.org/photo.png"}]}}]}}
                """);
        assertThat(DashScopeImageEditManager.qwenResult(result)).isEqualTo("https://example.org/photo.png");
    }
}
