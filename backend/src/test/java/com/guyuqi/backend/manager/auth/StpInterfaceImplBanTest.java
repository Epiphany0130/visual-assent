package com.guyuqi.backend.manager.auth;

import com.baomidou.mybatisplus.extension.conditions.query.LambdaQueryChainWrapper;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.service.UserService;
import com.guyuqi.backend.manager.auth.model.SpaceUserPermissionConstant;
import com.guyuqi.backend.model.entity.SpaceUser;
import com.guyuqi.backend.service.SpaceUserService;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.List;

import static com.guyuqi.backend.constant.UserConstant.USER_LOGIN_STATE;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.RETURNS_DEFAULTS;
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
    void systemAdminCanManageAnotherTeamsMemberWithoutMembership() {
        User admin = new User();
        admin.setId(5L);
        admin.setUserRole("admin");
        when(userService.getById(5L)).thenReturn(admin);
        when(userService.isAdmin(admin)).thenReturn(true);

        SpaceUser target = new SpaceUser();
        target.setSpaceId(7L);
        SpaceUserService members = mock(SpaceUserService.class);
        when(members.lambdaQuery()).thenReturn(mock(LambdaQueryChainWrapper.class, invocation ->
                "eq".equals(invocation.getMethod().getName()) ? invocation.getMock() : RETURNS_DEFAULTS.answer(invocation)));
        when(members.getById(9L)).thenReturn(target);
        ReflectionTestUtils.setField(stpInterface, "spaceUserService", members);

        var permissions = List.of(SpaceUserPermissionConstant.SPACE_USER_MANAGE);
        SpaceUserAuthManager auth = mock(SpaceUserAuthManager.class);
        when(auth.getPermissionsByRole("admin")).thenReturn(permissions);
        ReflectionTestUtils.setField(stpInterface, "spaceUserAuthManager", auth);

        var session = StpKit.SPACE.getSessionByLoginId(5L);
        session.set(USER_LOGIN_STATE, admin);
        var request = new MockHttpServletRequest();
        request.setParameter("spaceUserId", "9");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        try {
            assertEquals(permissions, stpInterface.getPermissionList(5L, StpKit.SPACE_TYPE));

            User demoted = new User();
            demoted.setId(5L);
            demoted.setUserRole("user");
            when(userService.getById(5L)).thenReturn(demoted);
            assertTrue(stpInterface.getPermissionList(5L, StpKit.SPACE_TYPE).isEmpty());
        } finally {
            RequestContextHolder.resetRequestAttributes();
            session.delete(USER_LOGIN_STATE);
        }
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
