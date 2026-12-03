package com.guyuqi.backend.manager.auth;

import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.service.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class StpInterfaceImplBanTest {

    private StpInterfaceImpl stpInterface;
    private UserService userService;

    @BeforeEach
    void setUp() {
        stpInterface = new StpInterfaceImpl();
        userService = mock(UserService.class);
        ReflectionTestUtils.setField(stpInterface, "userService", userService);
    }

    @Test
    void rejectsBannedUserOnSpacePermissionCheck() {
        User banned = new User();
        banned.setId(4L);
        banned.setUserRole("ban");
        when(userService.getById(4L)).thenReturn(banned);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> stpInterface.assertUserNotBanned(4L));

        assertEquals(ErrorCode.NO_AUTH_ERROR.getCode(), exception.getCode());
    }

    @Test
    void allowsActiveUserOnSpacePermissionCheck() {
        User active = new User();
        active.setId(1L);
        active.setUserRole("user");
        when(userService.getById(1L)).thenReturn(active);

        assertDoesNotThrow(() -> stpInterface.assertUserNotBanned(1L));
    }
}
