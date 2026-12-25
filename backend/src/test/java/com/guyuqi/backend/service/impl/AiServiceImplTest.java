package com.guyuqi.backend.service.impl;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
import org.mockito.ArgumentMatchers;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.content.Media;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.util.MimeTypeUtils;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.nio.file.Path;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class AiServiceImplTest {
    @TempDir
    Path directory;

    @Test
    void uploadedImageIsAnalyzedFromLocalBytesBeforeTryingItsUrl() throws Exception {
        var file = directory.resolve("upload.png").toFile();
        ImageIO.write(new BufferedImage(1800, 900, BufferedImage.TYPE_INT_RGB), "png", file);
        var builder = mock(ChatClient.Builder.class, RETURNS_DEEP_STUBS);
        var request = builder.build().prompt().system(anyString());
        var media = ArgumentCaptor.forClass(Media.class);
        var user = mock(ChatClient.PromptUserSpec.class, RETURNS_SELF);
        when(request.user(ArgumentMatchers.<Consumer<ChatClient.PromptUserSpec>>any())).thenAnswer(call -> {
            call.<Consumer<ChatClient.PromptUserSpec>>getArgument(0).accept(user);
            return request;
        });
        when(request.call().content()).thenReturn("""
                {"description":"一张海边公路照片","scene":"海岸","style":"摄影","tags":["海边","公路"]}
                """);
        var service = new AiServiceImpl();
        ReflectionTestUtils.setField(service, "chatClientBuilder", builder);

        var result = service.analyzeImage(file, "https://example.com/unused.png");

        assertTrue(result.get("aiAnalysis").contains("海边公路"));
        verify(user).media(media.capture());
        assertEquals(MimeTypeUtils.IMAGE_JPEG, media.getValue().getMimeType());
        assertArrayEquals(new byte[] {(byte) 0xff, (byte) 0xd8},
                java.util.Arrays.copyOf(media.getValue().getDataAsByteArray(), 2));
    }
}
