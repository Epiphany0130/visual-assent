package com.guyuqi.backend.service;

import com.guyuqi.backend.manager.CosManager;
import com.guyuqi.backend.mapper.PictureMapper;
import com.guyuqi.backend.model.entity.Picture;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ImageSearchServiceTest {
    private final CosManager cos = mock(CosManager.class);
    private final PictureService pictures = mock(PictureService.class);
    private final AiService ai = mock(AiService.class);
    private final PictureMapper mapper = mock(PictureMapper.class);
    private final ImageSearchService search = new ImageSearchService(cos, pictures, ai, mapper);
    private final File file = new File("query.jpg");

    private Picture picture(long id) {
        Picture pic = new Picture();
        pic.setId(id);
        return pic;
    }

    @Test
    void findsBothIllustrationsWhenPhotoHasNoVisualHits() {
        when(ai.identifySubject(file, "url")).thenReturn("鹈鹕");
        when(mapper.findPublicBySubject("鹈鹕", 10)).thenReturn(List.of(picture(1), picture(2)));
        assertEquals(List.of(1L, 2L), search.search(file, "url", 10, 80)
                .stream().map(Picture::getId).toList());
    }

    @Test
    void preservesTopVisualHitAndDeduplicatesBeforeLimiting() {
        when(cos.searchByImage("url", 12, 80)).thenReturn(List.of("a", "b"));
        when(pictures.listPublicPicturesByCosUris(List.of("a", "b"), 2))
                .thenReturn(List.of(picture(1), picture(3)));
        when(ai.identifySubject(file, "url")).thenReturn("大熊猫");
        when(mapper.findPublicBySubject("大熊猫", 2)).thenReturn(List.of(picture(1), picture(2)));
        assertEquals(List.of(1L, 2L), search.search(file, "url", 2, 80)
                .stream().map(Picture::getId).toList());
    }

    @Test
    void keepsVisualResultsOnModelFailureAndSkipsModelForStrictSearch() {
        when(ai.identifySubject(file, "url")).thenThrow(new IllegalStateException());
        when(cos.searchByImage(eq("url"), eq(50), anyInt())).thenReturn(List.of("a"));
        when(pictures.listPublicPicturesByCosUris(List.of("a"), 10)).thenReturn(List.of(picture(1)));
        assertEquals(1, search.search(file, "url", 10, 80).size());
        assertEquals(1, search.search(file, "url", 10, 99).size());
        verify(ai, times(1)).identifySubject(file, "url");
        verifyNoInteractions(mapper);
    }
}
