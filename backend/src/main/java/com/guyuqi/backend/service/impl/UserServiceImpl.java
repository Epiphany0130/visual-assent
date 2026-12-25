package com.guyuqi.backend.service.impl;

import cn.hutool.core.bean.BeanUtil;
import cn.hutool.core.collection.CollUtil;
import cn.hutool.core.util.ObjUtil;
import cn.hutool.core.util.StrUtil;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.exception.ThrowUtils;
import com.guyuqi.backend.manager.auth.StpKit;
import com.guyuqi.backend.model.dto.user.UserQueryRequest;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.model.enums.UserRoleEnum;
import com.guyuqi.backend.model.vo.user.LoginUserVO;
import com.guyuqi.backend.model.vo.user.UserVO;
import com.guyuqi.backend.model.dto.log.LogAddRequest;
import com.guyuqi.backend.service.LogService;
import com.guyuqi.backend.service.UserService;
import com.guyuqi.backend.mapper.UserMapper;
import jakarta.annotation.Resource;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Service;
import org.springframework.util.DigestUtils;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

import static com.guyuqi.backend.constant.UserConstant.USER_LOGIN_STATE;

/**
* @author guyuqi
* @description 针对表【user(用户)】的数据库操作Service实现
* @createDate 2026-05-30 14:31:07
*/
@Service
@Slf4j
public class UserServiceImpl extends ServiceImpl<UserMapper, User>
    implements UserService{

    @Resource
    private LogService logService;

    /**
     * 用户注册
     * @param userAccount   用户账户
     * @param userPassword  用户密码
     * @param checkPassword 校验密码
     * @return 新用户 id
     */
    @Override
    public long userRegister(String userAccount, String userPassword, String checkPassword) {
        // 1. 校验
        ThrowUtils.throwIf(StrUtil.hasBlank(userAccount, userPassword, checkPassword), ErrorCode.PARAMS_ERROR, "参数为空");
        ThrowUtils.throwIf(userAccount.length() < 4, ErrorCode.PARAMS_ERROR, "用户账号过短");
        ThrowUtils.throwIf(userPassword.length() < 8 || checkPassword.length() < 8, ErrorCode.PARAMS_ERROR, "用户密码过短");
        ThrowUtils.throwIf(!userPassword.equals(checkPassword), ErrorCode.PARAMS_ERROR, "两次输入的密码不一致");
        // 2. 检查是否重复
        QueryWrapper<User> queryWrapper = new QueryWrapper<>();
        queryWrapper.eq("userAccount", userAccount);
        long count = this.baseMapper.selectCount(queryWrapper);
        ThrowUtils.throwIf(count > 0, ErrorCode.PARAMS_ERROR, "账号重复");
        // 3. 加密
        String encryptPassword = getEncryptPassword(userPassword);
        // 4. 插入数据
        User user = new User();
        user.setUserAccount(userAccount);
        user.setUserPassword(encryptPassword);
        user.setUserRole(UserRoleEnum.USER.getValue());
        boolean saveResult = this.save(user);
        ThrowUtils.throwIf(!saveResult, ErrorCode.SYSTEM_ERROR, "注册失败，数据库错误");
        // 记录注册日志
        LogAddRequest logAddRequest = new LogAddRequest();
        logAddRequest.setUserId(user.getId());
        logAddRequest.setUserName(user.getUserName());
        logAddRequest.setOperationType("register");
        logAddRequest.setTargetType("user");
        logAddRequest.setTargetId(user.getId());
        logAddRequest.setTargetName(userAccount);
        logAddRequest.setStatus(1);
        logService.addLog(logAddRequest);
        return user.getId();
    }

    /**
     * 用户登录
     * @param userAccount  用户账户
     * @param userPassword 用户密码
     * @param request      请求对象
     * @return 登录用户信息
     */
    @Override
    public LoginUserVO userLogin(String userAccount, String userPassword, HttpServletRequest request) {
        // 1. 校验
        if (StrUtil.hasBlank(userAccount, userPassword)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "参数为空");
        }
        if (userAccount.length() < 4) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "账号错误");
        }
        if (userPassword.length() < 8) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "密码错误");
        }
        // 2. 加密
        String encryptPassword = getEncryptPassword(userPassword);
        // 查询用户是否存在
        QueryWrapper<User> queryWrapper = new QueryWrapper<>();
        queryWrapper.eq("userAccount", userAccount);
        queryWrapper.eq("userPassword", encryptPassword);
        User user = this.baseMapper.selectOne(queryWrapper);
        // 用户不存在
        if (user == null) {
            log.info("user login failed, userAccount cannot match userPassword");
            // 记录登录失败日志
            LogAddRequest failLog = new LogAddRequest();
            failLog.setOperationType("login");
            failLog.setTargetType("user");
            failLog.setTargetName(userAccount);
            failLog.setIpAddress(request.getRemoteAddr());
            failLog.setStatus(0);
            logService.addLog(failLog);
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "用户不存在或密码错误");
        }
        // 封禁账号不允许登录，也不签发任何会话
        ThrowUtils.throwIf(UserRoleEnum.BAN.getValue().equals(user.getUserRole()),
                ErrorCode.FORBIDDEN_ERROR, "账号已封禁，无法进入工作空间。请联系管理员。");
        // 3. 记录用户的登录态
        request.getSession().setAttribute(USER_LOGIN_STATE, user);
        // 4. 记录用户登录态到 Sa-token，便于空间鉴权时使用，注意保证该用户信息与 SpringSession 中的信息过期时间一致
        StpKit.SPACE.login(user.getId());
        StpKit.SPACE.getSession().set(USER_LOGIN_STATE, user);
        // 记录登录成功日志
        LogAddRequest successLog = new LogAddRequest();
        successLog.setUserId(user.getId());
        successLog.setUserName(user.getUserName());
        successLog.setOperationType("login");
        successLog.setTargetType("user");
        successLog.setTargetId(user.getId());
        successLog.setTargetName(userAccount);
        successLog.setIpAddress(request.getRemoteAddr());
        successLog.setStatus(1);
        logService.addLog(successLog);
        return this.getLoginUserVO(user);
    }

    /**
     * 加密密码
     * @param userPassword 用户密码
     * @return 加密后的密码
     */
    @Override
    public String getEncryptPassword(String userPassword) {
        // 盐值，混淆密码
        final String SALT = "ThisIsASpringBootProjectOfVisualAssets";
        return DigestUtils.md5DigestAsHex((SALT + userPassword).getBytes());
    }

    /**
     * 获得脱敏后的登录用户信息
     * @param user 用户信息
     * @return 脱敏后的登录用户信息
     */
    @Override
    public LoginUserVO getLoginUserVO(User user) {
        LoginUserVO loginUserVO = new LoginUserVO();
        BeanUtil.copyProperties(user, loginUserVO);
        loginUserVO.setUserName(resolveDisplayName(user));
        return loginUserVO;
    }

    /**
     * 获取当前登录用户
     * @param request 请求对象
     * @return 当前登录用户信息
     */
    @Override
    public User getLoginUser(HttpServletRequest request) {
        // 先判断是否已登录
        Object userObj = request.getSession().getAttribute(USER_LOGIN_STATE);
        User currentUser = (User) userObj;
        if (currentUser == null || currentUser.getId() == null) {
            throw new BusinessException(ErrorCode.NOT_LOGIN_ERROR);
        }
        // 从数据库查询（追求性能的话可以注释，直接返回上述结果）
        long userId = currentUser.getId();
        currentUser = this.getById(userId);
        if (currentUser == null) {
            throw new BusinessException(ErrorCode.NOT_LOGIN_ERROR);
        }
        // 封禁后已有会话立即失效
        if (UserRoleEnum.BAN.getValue().equals(currentUser.getUserRole())) {
            request.getSession().invalidate();
            throw new BusinessException(ErrorCode.NOT_LOGIN_ERROR, "账号已封禁，无法进入工作空间。请联系管理员。");
        }
        return currentUser;
    }

    /**
     * 获取当前登录用户，未登录时返回 null。
     */
    @Override
    public User getLoginUserOrNull(HttpServletRequest request) {
        try {
            return getLoginUser(request);
        } catch (BusinessException e) {
            if (e.getCode() == ErrorCode.NOT_LOGIN_ERROR.getCode()) {
                return null;
            }
            throw e;
        }
    }

    /**
     * 用户注销
     * @param request 请求对象
     * @return 注销结果
     */
    @Override
    public boolean userLogout(HttpServletRequest request) {
        // 先判断是否已登录
        Object userObj = request.getSession().getAttribute(USER_LOGIN_STATE);
        if (userObj == null) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "未登录");
        }
        User user = (User) userObj;
        // 移除登录态
        request.getSession().removeAttribute(USER_LOGIN_STATE);
        // 记录注销日志
        LogAddRequest logAddRequest = new LogAddRequest();
        logAddRequest.setUserId(user.getId());
        logAddRequest.setUserName(user.getUserName());
        logAddRequest.setOperationType("logout");
        logAddRequest.setTargetType("user");
        logAddRequest.setTargetId(user.getId());
        logAddRequest.setTargetName(user.getUserAccount());
        logAddRequest.setIpAddress(request.getRemoteAddr());
        logAddRequest.setStatus(1);
        logService.addLog(logAddRequest);
        return true;
    }

    /**
     * 获取脱敏后的用户信息
     * @param user 用户信息
     * @return 脱敏后的用户信息
     */
    @Override
    public UserVO getUserVO(User user) {
        if (user == null) {
            return null;
        }
        UserVO userVO = new UserVO();
        BeanUtils.copyProperties(user, userVO);
        userVO.setUserName(resolveDisplayName(user));
        return userVO;
    }

    private String resolveDisplayName(User user) {
        String name = StrUtil.trim(user.getUserName());
        return StrUtil.isBlank(name) || "无名".equals(name) ? user.getUserAccount() : name;
    }

    /**
     * 获取脱敏后的用户信息列表
     * @param userList 用户信息列表
     * @return 脱敏后的用户信息列表
     */
    @Override
    public List<UserVO> getUserVOList(List<User> userList) {
        if (CollUtil.isEmpty(userList)) {
            return new ArrayList<>();
        }
        return userList.stream().map(this::getUserVO).collect(Collectors.toList());
    }

    /**
     * 构造查询条件
     * @param userQueryRequest 查询请求对象
     * @return 查询条件
     */
    @Override
    public QueryWrapper<User> getQueryWrapper(UserQueryRequest userQueryRequest) {
        if (userQueryRequest == null) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "请求参数为空");
        }
        Long id = userQueryRequest.getId();
        String userAccount = userQueryRequest.getUserAccount();
        String userName = userQueryRequest.getUserName();
        String userProfile = userQueryRequest.getUserProfile();
        String userRole = userQueryRequest.getUserRole();
        String sortField = userQueryRequest.getSortField();
        String sortOrder = userQueryRequest.getSortOrder();
        QueryWrapper<User> queryWrapper = new QueryWrapper<>();
        queryWrapper.eq(ObjUtil.isNotNull(id), "id", id);
        queryWrapper.eq(StrUtil.isNotBlank(userRole), "userRole", userRole);
        queryWrapper.like(StrUtil.isNotBlank(userAccount), "userAccount", userAccount);
        queryWrapper.like(StrUtil.isNotBlank(userName), "userName", userName);
        queryWrapper.like(StrUtil.isNotBlank(userProfile), "userProfile", userProfile);
        queryWrapper.orderBy(StrUtil.isNotEmpty(sortField), sortOrder.equals("ascend"), sortField);
        return queryWrapper;
    }

    /**
     * 判断用户是否为管理员
     *
     * @param user 用户信息
     * @return 是否为管理员
     */
    @Override
    public boolean isAdmin(User user) {
        return user != null && UserRoleEnum.ADMIN.getValue().equals(user.getUserRole());
    }
}




