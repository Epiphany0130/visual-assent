package com.guyuqi.backend.controller;

import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.service.UserService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class UserDisplayNameTest {
    private final UserService users = mock(UserService.class);
    private final UserController controller = new UserController();
    private final MockHttpServletRequest request = new MockHttpServletRequest();

    UserDisplayNameTest() {
        ReflectionTestUtils.setField(controller, "userService", users);
    }

    @Test
    void updatesOnlyTheAuthenticatedUsersDisplayName() {
        User member = new User();
        member.setId(42L);
        member.setUserAccount("member42");
        member.setUserRole("user");
        when(users.getLoginUser(request)).thenReturn(member);
        when(users.updateById(any())).thenReturn(true);

        controller.updateDisplayName(new UserController.DisplayNameRequest(" 新昵称 "), request);

        var patch = ArgumentCaptor.forClass(User.class);
        verify(users).updateById(patch.capture());
        assertEquals(42L, patch.getValue().getId());
        assertEquals("新昵称", patch.getValue().getUserName());
        assertNull(patch.getValue().getUserAccount());
        assertNull(patch.getValue().getUserRole());
    }

    @Test
    void unauthenticatedRequestsCannotUpdateAUser() {
        when(users.getLoginUser(request)).thenThrow(new BusinessException(ErrorCode.NOT_LOGIN_ERROR));

        assertThrows(BusinessException.class,
                () -> controller.updateDisplayName(new UserController.DisplayNameRequest("新昵称"), request));
        verify(users, never()).updateById(any());
    }
}
