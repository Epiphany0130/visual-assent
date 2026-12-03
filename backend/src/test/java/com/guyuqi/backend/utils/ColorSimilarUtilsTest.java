package com.guyuqi.backend.utils;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.File;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class ColorSimilarUtilsTest {

    @TempDir
    Path tempDir;

    @Test
    void normalizesSupportedHexFormats() {
        assertEquals("#AABBCC", ColorSimilarUtils.normalizeHex("#abc"));
        assertEquals("#AABBCC", ColorSimilarUtils.normalizeHex("aabbcc"));
        assertEquals("#AABBCC", ColorSimilarUtils.normalizeHex("0xAABBCC"));
        assertEquals("#AABBCC", ColorSimilarUtils.normalizeHex(" #AABBCC "));
        assertNull(ColorSimilarUtils.normalizeHex("蓝色"));
        assertNull(ColorSimilarUtils.normalizeHex("rgb(1,2,3)"));
        assertNull(ColorSimilarUtils.normalizeHex("#12345"));
        assertNull(ColorSimilarUtils.normalizeHex(""));
    }

    @Test
    void identicalColorsHaveZeroDeltaE() {
        assertEquals(0, ColorSimilarUtils.calculateDeltaE(Color.decode("#E8894A"), Color.decode("#E8894A")), 0.0001);
    }

    @Test
    void perceptuallySimilarColorsStayUnderThreshold() {
        double warmOrangeToRust = ColorSimilarUtils.calculateDeltaE(
                Color.decode("#E8894A"), Color.decode("#B8532A"));
        double warmOrangeToLime = ColorSimilarUtils.calculateDeltaE(
                Color.decode("#E8894A"), Color.decode("#C8FF2E"));

        assertTrue(warmOrangeToRust < 22, "暖橙和铁锈应该被视为相近颜色");
        assertTrue(warmOrangeToLime > 22, "暖橙和青柠不应该被视为相近颜色");
    }

    @Test
    void blackAndWhiteAreFarApart() {
        assertTrue(ColorSimilarUtils.calculateDeltaE(Color.BLACK, Color.WHITE) > 90);
    }

    @Test
    void invalidSimilarityReturnsZero() {
        assertEquals(0, ColorSimilarUtils.calculateSimilarity("blue", "#FFFFFF"));
    }

    @Test
    void extractsDominantColorFromImageFile() throws Exception {
        BufferedImage image = new BufferedImage(40, 40, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = image.createGraphics();
        graphics.setColor(new Color(0xE8, 0x89, 0x4A));
        graphics.fillRect(0, 0, 40, 40);
        graphics.dispose();
        File file = tempDir.resolve("solid.png").toFile();
        ImageIO.write(image, "png", file);

        String hex = ColorSimilarUtils.extractDominantColorHex(file);

        assertNotNull(hex);
        Color extracted = Color.decode(hex);
        // 分桶取平均后允许 1 个色阶内的误差
        assertTrue(Math.abs(extracted.getRed() - 0xE8) <= 1);
        assertTrue(Math.abs(extracted.getGreen() - 0x89) <= 1);
        assertTrue(Math.abs(extracted.getBlue() - 0x4A) <= 1);
    }


    @Test
    void darkBackgroundDoesNotWinOverColorfulSubject() throws Exception {
        BufferedImage image = new BufferedImage(80, 80, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = image.createGraphics();
        graphics.setColor(new Color(10, 10, 10));
        graphics.fillRect(0, 0, 80, 80);
        graphics.setColor(new Color(80, 140, 180));
        graphics.fillRect(0, 0, 20, 80);
        graphics.dispose();
        File file = tempDir.resolve("dark-with-blue.png").toFile();
        ImageIO.write(image, "png", file);

        Color extracted = Color.decode(ColorSimilarUtils.extractDominantColorHex(file));

        assertTrue(extracted.getBlue() > extracted.getRed(), "主体蓝色不应被大面积近黑阴影覆盖");
    }

    @Test
    void extractReturnsNullForUnreadableFile() {
        assertNull(ColorSimilarUtils.extractDominantColorHex(tempDir.resolve("missing.png").toFile()));
    }
}
