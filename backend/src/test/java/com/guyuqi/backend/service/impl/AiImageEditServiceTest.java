package com.guyuqi.backend.service.impl;

import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.manager.auth.SpaceUserAuthManager;
import com.guyuqi.backend.mapper.AiGenerateTaskMapper;
import com.guyuqi.backend.model.dto.ai.ImageEditRequest;
import com.guyuqi.backend.model.entity.AiGenerateTask;
import com.guyuqi.backend.model.entity.Picture;
import com.guyuqi.backend.model.entity.Space;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.service.PictureService;
import com.guyuqi.backend.service.SpaceService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AiImageEditServiceTest {

    @Mock private PictureService pictureService;
    @Mock private SpaceService spaceService;
    @Mock private SpaceUserAuthManager spaceUserAuthManager;
    @Mock private AiGenerateTaskMapper aiGenerateTaskMapper;

    @InjectMocks
    private AiGenerateServiceImpl service;

    private final User user = new User();

    @BeforeEach
    void setUp() {
        user.setId(7L);
    }

    @Test
    void requiresEditAndUploadPermissionsBeforeQueuing() {
        prepareSource(List.of("picture:edit"));

        assertThatThrownBy(() -> service.submitImageEditTask(
                new ImageEditRequest(10L, "edit", "换背景", null, null), user))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("素材编辑和上传权限");
        verifyNoInteractions(aiGenerateTaskMapper);
    }

    @Test
    void rejectsDirectionThatCannotProduceTheTargetRatio() {
        prepareSource(List.of("picture:edit", "picture:upload"));

        assertThatThrownBy(() -> service.submitImageEditTask(
                new ImageEditRequest(10L, "expand", null, "16:9", "up"), user))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("扩展方向与目标比例不匹配");
        verifyNoInteractions(aiGenerateTaskMapper);
    }

    @Test
    void taskPreviewIsAvailableOnlyToItsOwner() {
        AiGenerateTask task = new AiGenerateTask();
        task.setId(12L);
        task.setUserId(8L);
        when(aiGenerateTaskMapper.selectById(12L)).thenReturn(task);

        assertThatThrownBy(() -> service.queryTaskStatus(12L, user))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("只能操作自己的生成任务");
    }

    private void prepareSource(List<String> permissions) {
        Picture picture = new Picture();
        picture.setId(10L);
        picture.setSpaceId(20L);
        picture.setPicWidth(1024);
        picture.setPicHeight(1024);
        picture.setUrl("https://example.com/source.jpg");
        Space space = new Space();
        space.setId(20L);
        when(pictureService.getById(10L)).thenReturn(picture);
        when(spaceService.getById(20L)).thenReturn(space);
        when(spaceUserAuthManager.getPermissionList(space, user)).thenReturn(permissions);
    }
}
