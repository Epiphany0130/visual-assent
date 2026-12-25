package com.guyuqi.backend.service;

import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.mapper.UserMapper;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.service.impl.UserServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;

import static com.guyuqi.backend.constant.UserConstant.USER_LOGIN_STATE;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 封禁账号不应获得登录态，也不应继续使用已有会话。
 */
class UserServiceBanTest {

    private UserServiceImpl userService;
    private UserMapper userMapper;
    private MockHttpServletRequest request;

    @BeforeEach
    void setUp() {
        userService = new UserServiceImpl();
        userMapper = mock(UserMapper.class);
        ReflectionTestUtils.setField(userService, "baseMapper", userMapper);
        ReflectionTestUtils.setField(userService, "logService", mock(com.guyuqi.backend.service.LogService.class));
        request = new MockHttpServletRequest();
    }

    @Test
    void bannedUserCannotLogin() {
        when(userMapper.selectOne(any())).thenReturn(bannedUser());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> userService.userLogin("banned", "12345678", request));

        assertEquals(ErrorCode.FORBIDDEN_ERROR.getCode(), exception.getCode());
        assertNull(request.getSession(false), "封禁账号登录失败时不应创建会话");
    }

    @Test
    void bannedUserCannotReuseExistingSession() {
        request.getSession().setAttribute(USER_LOGIN_STATE, bannedUser());
        when(userMapper.selectById(4L)).thenReturn(bannedUser());

        BusinessException exception = assertThrows(BusinessException.class,
                () -> userService.getLoginUser(request));

        assertEquals(ErrorCode.NOT_LOGIN_ERROR.getCode(), exception.getCode());
        assertNull(request.getSession().getAttribute(USER_LOGIN_STATE), "封禁账号的会话应被清除");
    }

    @Test
    void legacyAndUnsetDisplayNamesFallBackToAccount() {
        User user = new User();
        user.setUserAccount("member001");
        for (String name : new String[] {null, " ", "无名"}) {
            user.setUserName(name);
            assertEquals("member001", userService.getLoginUserVO(user).getUserName());
            assertEquals("member001", userService.getUserVO(user).getUserName());
        }
        user.setUserName("自定义昵称");
        assertEquals("自定义昵称", userService.getLoginUserVO(user).getUserName());
    }

    private User bannedUser() {
        User user = new User();
        user.setId(4L);
        user.setUserAccount("banned");
        user.setUserName("已封禁用户");
        user.setUserRole("ban");
        return user;
    }
}
