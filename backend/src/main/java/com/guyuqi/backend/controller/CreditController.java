package com.guyuqi.backend.controller;

import com.guyuqi.backend.annotation.AuthCheck;
import com.guyuqi.backend.common.BaseResponse;
import com.guyuqi.backend.common.ResultUtils;
import com.guyuqi.backend.constant.UserConstant;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ThrowUtils;
import com.guyuqi.backend.service.CreditService;
import com.guyuqi.backend.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/credits")
@RequiredArgsConstructor
public class CreditController {
    private final CreditService credits;
    private final UserService users;

    public record Recharge(String userId, Integer points, String reference) {}

    @GetMapping("/me")
    public BaseResponse<CreditService.Overview> overview(HttpServletRequest request) {
        return ResultUtils.success(credits.overview(users.getLoginUser(request).getId()));
    }

    @PostMapping("/recharge")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    public BaseResponse<Boolean> recharge(@RequestBody Recharge input, HttpServletRequest request) {
        var operator = users.getLoginUser(request);
        ThrowUtils.throwIf(!users.isAdmin(operator), ErrorCode.NO_AUTH_ERROR);
        long userId;
        try {
            userId = Long.parseLong(input.userId());
        } catch (NumberFormatException invalid) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "请输入有效的用户编号");
        }
        String reference = input.reference() == null ? "" : input.reference().strip();
        ThrowUtils.throwIf(userId <= 0 || input.points() == null || input.points() <= 0
                || input.points() > 100_000 || reference.isBlank() || reference.length() > 100,
                ErrorCode.PARAMS_ERROR, "请检查用户编号、积分和凭证编号");
        ThrowUtils.throwIf(users.getById(userId) == null, ErrorCode.NOT_FOUND_ERROR, "用户不存在");
        credits.addPurchase(userId, input.points(), reference, operator.getId());
        return ResultUtils.success(true);
    }
}
