package com.guyuqi.backend.manager.auth;

import cn.dev33.satoken.annotation.SaMode;
import com.guyuqi.backend.manager.auth.annotation.SaSpaceCheckPermission;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

import java.lang.reflect.Method;

/**
 * 空间权限拦截器。
 *
 * <p>Sa-Token 1.39 的注解合并策略在部分 Spring 版本下不会对
 * {@link SaSpaceCheckPermission} 这类组合注解生效，导致仅靠注解的空间权限可能被绕过。
 * 这里直接读取合并后的注解并调用 {@link StpKit#SPACE} 校验，作为兜底保障。</p>
 */
public class SpacePermissionInterceptor implements HandlerInterceptor {

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!(handler instanceof HandlerMethod handlerMethod)) {
            return true;
        }
        Method method = handlerMethod.getMethod();
        SaSpaceCheckPermission annotation =
                AnnotatedElementUtils.findMergedAnnotation(method, SaSpaceCheckPermission.class);
        if (annotation == null || annotation.value().length == 0) {
            return true;
        }
        if (annotation.mode() == SaMode.OR) {
            StpKit.SPACE.checkPermissionOr(annotation.value());
        } else {
            StpKit.SPACE.checkPermissionAnd(annotation.value());
        }
        return true;
    }
}
