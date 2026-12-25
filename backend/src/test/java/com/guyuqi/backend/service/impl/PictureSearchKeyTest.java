package com.guyuqi.backend.service.impl;

import com.guyuqi.backend.model.dto.picture.PictureQueryRequest;
import com.guyuqi.backend.model.entity.Picture;
import org.junit.jupiter.api.Test;

import java.awt.Color;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class PictureSearchKeyTest {

    private static final String BUCKET = "visual-assent-1330648838";

    @Test
    void publicKeywordSearchMatchesNameIntroductionAndTags() {
        PictureQueryRequest query = new PictureQueryRequest();
        query.setSearchText("建筑");
        query.setNullSpaceId(true);

        String sql = new PictureServiceImpl().getQueryWrapper(query).getSqlSegment();

        assertTrue(sql.contains("name LIKE"));
        assertTrue(sql.contains("introduction LIKE"));
        assertTrue(sql.contains("tags LIKE"));
        assertFalse(sql.contains("ocrResult LIKE"));
        assertFalse(sql.contains("dominantColor LIKE"));
    }

    @Test
    void extractsKeyFromCosUri() {
        assertEquals("public/1/2026-06-09_abc.webp",
                PictureServiceImpl.extractCosKey("cos://" + BUCKET + "/public/1/2026-06-09_abc.webp", BUCKET));
        assertEquals("public/1/a b.jpg",
                PictureServiceImpl.extractCosKey("cos://" + BUCKET + "/public/1/a%20b.jpg", BUCKET));
        assertEquals("public/1/a+b.jpg",
                PictureServiceImpl.extractCosKey("cos://" + BUCKET + "/public/1/a+b.jpg", BUCKET));
        assertNull(PictureServiceImpl.extractCosKey("cos://other-bucket/public/1/a.jpg", BUCKET));
    }

    @Test
    void stripsProcessingSuffixAndLeadingSlash() {
        assertEquals("public/1/a.jpg",
                PictureServiceImpl.extractCosKey("cos://" + BUCKET + "//public/1/a.jpg!w640", BUCKET));
    }

    @Test
    void buildsStemWithoutExtensionOrThumbnailSuffix() {
        assertEquals("visual-assets/media/va-001",
                PictureServiceImpl.cosKeyStem("visual-assets/media/va-001.jpg"));
        assertEquals("visual-assets/media/va-001",
                PictureServiceImpl.cosKeyStem("visual-assets/media/va-001_thumbnail.webp"));
    }

    @Test
    void colorSearchOnlyUsesDominantColor() {
        Picture picture = new Picture();
        picture.setDominantColorHex("#2B7C96");
        picture.setColorInfo("[{\"hex\":\"#24272D\",\"ratio\":0.1}]");

        assertTrue(PictureServiceImpl.dominantDeltaE(picture, Color.decode("#24272D")) > 22,
                "次要色不应让图片被深色搜索命中");
        assertEquals(0, PictureServiceImpl.dominantDeltaE(picture, Color.decode("#2B7C96")), 0.0001);
    }

    @Test
    void paletteKeepsVisuallyDistinctColors() {
        List<String> palette = PictureServiceImpl.pickDiversePalette(
                List.of("#E8894A", "#B8532A", "#C8FF2E", "#3E7090"), 3);

        assertEquals(List.of("#E8894A", "#C8FF2E", "#3E7090"), palette);
    }

    @Test
    void generatesEquivalentKeysForThumbnailAndWebp() {
        Set<String> thumbnailKeys = PictureServiceImpl.candidateCosKeys("public/1/2026-06-09_abc_thumbnail.webp");
        assertTrue(thumbnailKeys.contains("public/1/2026-06-09_abc_thumbnail.webp"));
        assertTrue(thumbnailKeys.contains("public/1/2026-06-09_abc.webp"));
        assertTrue(thumbnailKeys.contains("public/1/2026-06-09_abc.jpg"));

        Set<String> originalKeys = PictureServiceImpl.candidateCosKeys("public/1/2026-06-09_abc.jpg");
        assertTrue(originalKeys.contains("public/1/2026-06-09_abc.jpg"));
        assertTrue(originalKeys.contains("public/1/2026-06-09_abc.webp"));
    }
}
