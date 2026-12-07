package com.guyuqi.backend.service;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.conditions.AbstractWrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.guyuqi.backend.model.entity.Picture;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentMatchers;
import org.springframework.ai.chat.client.ChatClient;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class CurationServiceTest {
    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void searchesAiAnalysisAcrossPublicImagesBeforeRankingUniqueResults(boolean englishKeywords) {
        var configuration = new MybatisConfiguration();
        configuration.setMapUnderscoreToCamelCase(false);
        TableInfoHelper.initTableInfo(new MapperBuilderAssistant(configuration, "curation-test"), Picture.class);

        var photo = new Picture();
        photo.setId(81L);
        photo.setName("图片 81");
        photo.setUrl("https://example.com/coast.jpg");
        photo.setAiAnalysis("{\"description\":\"海边公路\"}");
        photo.setPicWidth(800);
        photo.setPicHeight(1200);

        var pictures = mock(PictureService.class);
        when(pictures.list(ArgumentMatchers.<Wrapper<Picture>>any())).thenAnswer(call -> {
            AbstractWrapper<?, ?, ?> query = call.getArgument(0);
            String sql = query.getSqlSegment();
            assertTrue(sql.contains("spaceId IS NULL"));
            assertTrue(sql.contains("reviewStatus ="));
            assertFalse(sql.contains("picWidth"));
            assertFalse(sql.contains("picHeight"));
            if (sql.contains("JSON_EXTRACT")) {
                assertTrue(sql.contains("'$.description'"));
                assertTrue(sql.contains("'$.tags'"));
                assertTrue(sql.contains("GROUP BY url"));
                assertEquals("MAX(id) AS id,url", query.getSqlSelect());
                var params = query.getParamNameValuePairs();
                assertTrue(params.containsValue("%海边%"));
                assertTrue(params.containsValue("%公路%"));
                assertEquals(englishKeywords, params.containsValue("%coast%"));
                return List.of(photo);
            }
            if (!sql.contains("GROUP BY")) return List.of(photo);
            return List.of();
        });

        var chat = mock(ChatClient.Builder.class, RETURNS_DEEP_STUBS);
        var response = chat.build().prompt().system(anyString()).user(anyString()).call();
        when(response.entity(CurationService.Brief.class)).thenReturn(
                new CurationService.Brief(2, "landscape", 2000, 1000, "", "",
                        englishKeywords ? List.of("coast", "road") : List.of("海边", "公路")));
        when(response.entity(CurationService.LocalizedKeywords.class)).thenReturn(
                new CurationService.LocalizedKeywords(List.of("海边", "公路")));
        when(response.entity(CurationService.Ranked.class)).thenReturn(new CurationService.Ranked(
                List.of(new Curation.Pick("81", "海岸公路主题可用", ""))));

        var service = new CurationService(pictures, chat, null, new ObjectMapper());
        var board = service.curate("找两张横版海边公路图，最好宽 2000 像素");
        assertEquals(List.of("81"), board.matches().stream().map(CurationService.Tile::id).toList());
        assertEquals("方向或尺寸与要求不同", board.matches().getFirst().difference());
        assertTrue(board.similar().isEmpty());
        verify(response, times(englishKeywords ? 1 : 0)).entity(CurationService.LocalizedKeywords.class);
        verify(pictures, times(3)).list(ArgumentMatchers.<Wrapper<Picture>>any());
    }
}
