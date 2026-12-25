package com.guyuqi.backend.controller;

import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.model.dto.picture.PictureUploadRequest;
import com.guyuqi.backend.model.entity.Picture;
import com.guyuqi.backend.model.entity.Space;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.service.PictureService;
import com.guyuqi.backend.service.SpaceService;
import com.guyuqi.backend.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CurationControllerTest {
    private final UserService users = mock(UserService.class);
    private final PictureService pictures = mock(PictureService.class);
    private final SpaceService spaces = mock(SpaceService.class);
    private final HttpServletRequest request = mock(HttpServletRequest.class);
    private final User user = new User();
    private final Picture picture = new Picture();
    private final CurationController controller = new CurationController(null, users, pictures, spaces);

    @BeforeEach
    void setUp() {
        user.setId(3L);
        picture.setName("公共图片");
        picture.setUrl("https://example.com/picture.jpg");
        when(users.getLoginUser(request)).thenReturn(user);
        when(pictures.getOne(any())).thenReturn(picture);
    }

    @Test
    void collectsIntoTheSelectedPrivateSpace() {
        stubSpace(3L, 0);

        assertEquals("42", controller.collect(7L, 42L, request).getData());
        var upload = ArgumentCaptor.forClass(PictureUploadRequest.class);
        verify(pictures).uploadPicture(eq(picture.getUrl()), upload.capture(), eq(user));
        assertEquals(42L, upload.getValue().getSpaceId());
    }

    @ParameterizedTest
    @CsvSource({"8, 0", "3, 99"})
    void rejectsOtherUsersPrivateSpacesAndUnknownTypes(long ownerId, int type) {
        stubSpace(ownerId, type);

        assertThrows(BusinessException.class, () -> controller.collect(7L, 42L, request));
        verify(pictures, never()).uploadPicture(any(), any(), any());
    }

    private void stubSpace(long ownerId, int type) {
        var space = new Space();
        space.setId(42L);
        space.setUserId(ownerId);
        space.setSpaceType(type);
        when(spaces.getById(42L)).thenReturn(space);
    }
}
