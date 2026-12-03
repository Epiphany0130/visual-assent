package com.guyuqi.backend.service.impl;

import cn.hutool.core.collection.CollUtil;
import cn.hutool.core.util.ObjUtil;
import cn.hutool.core.util.StrUtil;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.guyuqi.backend.exception.BusinessException;
import com.guyuqi.backend.exception.ErrorCode;
import com.guyuqi.backend.exception.ThrowUtils;
import com.guyuqi.backend.model.dto.space.SpaceAddRequest;
import com.guyuqi.backend.model.dto.space.SpaceQueryRequest;
import com.guyuqi.backend.model.entity.Picture;
import com.guyuqi.backend.model.entity.Space;
import com.guyuqi.backend.model.entity.SpaceUser;
import com.guyuqi.backend.model.entity.User;
import com.guyuqi.backend.model.enums.SpaceLevelEnum;
import com.guyuqi.backend.model.enums.SpaceRoleEnum;
import com.guyuqi.backend.model.enums.SpaceTypeEnum;
import com.guyuqi.backend.model.vo.picture.PictureVO;
import com.guyuqi.backend.model.vo.space.SpaceUserVO;
import com.guyuqi.backend.service.PictureService;
import com.guyuqi.backend.model.vo.space.SpaceVO;
import com.guyuqi.backend.service.SpaceUserService;
import com.guyuqi.backend.utils.ColorSimilarUtils;
import org.springframework.context.annotation.Lazy;
import com.guyuqi.backend.model.vo.user.UserVO;
import com.guyuqi.backend.model.dto.log.LogAddRequest;
import com.guyuqi.backend.service.LogService;
import com.guyuqi.backend.service.SpaceService;
import com.guyuqi.backend.mapper.SpaceMapper;
import com.guyuqi.backend.service.UserService;
import jakarta.annotation.Resource;
import jakarta.servlet.http.HttpServletRequest;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.awt.*;
import java.util.*;
import java.util.List;
import java.util.stream.Collectors;

/**
* @author guyuqi
* @description 针对表【space(空间)】的数据库操作Service实现
* @createDate 2026-06-16 19:14:35
*/
@Service
public class SpaceServiceImpl extends ServiceImpl<SpaceMapper, Space>
    implements SpaceService{

    @Resource
    private UserService userService;

    @Lazy
    @Resource
    private PictureService pictureService;

    @Resource
    private TransactionTemplate transactionTemplate;

    @Resource
    private RedissonClient redissonClient;

    @Resource
    private SpaceUserService spaceUserService;

    @Resource
    private LogService logService;

    /**
     * 创建空间
     *
     * @param spaceAddRequest 空间创建请求
     * @param loginUser 当前登录用户
     * @return 空间 id
     */
    @Override
    public long addSpace(SpaceAddRequest spaceAddRequest, User loginUser) {

        if(StrUtil.isBlank(spaceAddRequest.getSpaceName())) {
            spaceAddRequest.setSpaceName("默认空间");
        }
        if(spaceAddRequest.getSpaceLevel() == null) {
            spaceAddRequest.setSpaceLevel(SpaceLevelEnum.FREE.getValue());
        }
        if(spaceAddRequest.getSpaceType() == null) {
            spaceAddRequest.setSpaceType(SpaceTypeEnum.PRIVATE.getValue());
        }
        // 1. 填充默认参数
        Space space = new Space();
        BeanUtils.copyProperties(spaceAddRequest, space);
        // 填充容量和大小
        this.fillSpaceBySpaceLevel(space);
        // 2. 校验参数
        this.validSpace(space, true);
        // 3. 校验权限，非管理员只能创建普通级别的空间
        Long userId = loginUser.getId();
        space.setUserId(userId);
        ThrowUtils.throwIf(SpaceLevelEnum.FREE.getValue() != space.getSpaceLevel() && !userService.isAdmin(loginUser),
                ErrorCode.NO_AUTH_ERROR, "无权限创建指定级别的空间");
        // 4. 控制同一用户只能创建一个私有空间
        String lockKey = "space:create:" + userId;
        RLock lock = redissonClient.getLock(lockKey);
        // 开启锁，让 watch dog 看管
        lock.lock();
        try {
            Long newSpaceId = transactionTemplate.execute(status -> {
                if (!userService.isAdmin(loginUser)) {
                    // 判断是否已有空间
                    boolean exists = this.lambdaQuery()
                            .eq(Space::getUserId, userId)
                            .eq(Space::getSpaceType, spaceAddRequest.getSpaceType())
                            .exists();
                    // 如果已有同类型空间，就不能创建
                    String spaceTypeLabel = SpaceTypeEnum.TEAM.getValue() == spaceAddRequest.getSpaceType()
                            ? "团队" : "私有";
                    ThrowUtils.throwIf(exists, ErrorCode.OPERATION_ERROR,
                            "每个用户只能创建一个" + spaceTypeLabel + "空间");
                }
                // 创建空间
                boolean result = this.save(space);
                ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR, "创建空间失败");
                // 如果是团队空间，关联新增团队成员记录
                if (SpaceTypeEnum.TEAM.getValue() == spaceAddRequest.getSpaceType()) {
                    SpaceUser spaceUser = new SpaceUser();
                    spaceUser.setSpaceId(space.getId());
                    spaceUser.setUserId(userId);
                    spaceUser.setSpaceRole(SpaceRoleEnum.ADMIN.getValue());
                    result = spaceUserService.save(spaceUser);
                    ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR, "创建团队成员记录失败");

                }
                // 返回空间 id
                return space.getId();
            });
            // 记录创建空间日志
            if (newSpaceId != null && newSpaceId > 0) {
                LogAddRequest logAddRequest = new LogAddRequest();
                logAddRequest.setUserId(loginUser.getId());
                logAddRequest.setUserName(loginUser.getUserName());
                logAddRequest.setOperationType("create");
                logAddRequest.setTargetType("space");
                logAddRequest.setTargetId(newSpaceId);
                logAddRequest.setTargetName(spaceAddRequest.getSpaceName());
                logAddRequest.setStatus(1);
                logService.addLog(logAddRequest);
            }
            return Optional.ofNullable(newSpaceId).orElse(-1L);
        } finally {
            lock.unlock();
        }
    }

    /**
     * 校验空间是否合法
     *
     * @param space 空间对象
     * @param add 是否为添加操作
     */
    @Override
    public void validSpace(Space space, boolean add) {
        ThrowUtils.throwIf(space == null, ErrorCode.PARAMS_ERROR);
        // 从对象中取值
        String spaceName = space.getSpaceName();
        Integer spaceLevel = space.getSpaceLevel();
        SpaceLevelEnum spaceLevelEnum = SpaceLevelEnum.getEnumByValue(spaceLevel);
        Integer spaceType = space.getSpaceType();
        SpaceTypeEnum spaceTypeEnum = SpaceTypeEnum.getEnumByValue(spaceType);
        // 要创建
        if (add) {
            ThrowUtils.throwIf(spaceType == null, ErrorCode.PARAMS_ERROR, "空间类型不能为空");
            ThrowUtils.throwIf(StrUtil.isBlank(spaceName), ErrorCode.PARAMS_ERROR, "空间名称不能为空");
            ThrowUtils.throwIf(spaceLevel == null, ErrorCode.PARAMS_ERROR, "空间级别不能为空");
        }
        // 修改数据时，如果要改空间级别
        ThrowUtils.throwIf(spaceLevel != null && spaceLevelEnum == null,
                ErrorCode.PARAMS_ERROR, "空间级别不存在");
        ThrowUtils.throwIf(StrUtil.isNotBlank(spaceName) && spaceName.length() > 30,
                ErrorCode.PARAMS_ERROR, "空间名称过长");
        ThrowUtils.throwIf(spaceType != null && spaceTypeEnum == null,
                ErrorCode.PARAMS_ERROR, "空间类型不存在");
    }

    /**
     * 根据空间级别，自动填充限额
     *
     * @param space 空间对象
     */
    @Override
    public void fillSpaceBySpaceLevel(Space space) {
        // 根据空间级别，自动填充限额
        SpaceLevelEnum spaceLevelEnum = SpaceLevelEnum.getEnumByValue(space.getSpaceLevel());
        if (spaceLevelEnum != null) {
            long maxSize = spaceLevelEnum.getMaxSize();
            if (space.getMaxSize() == null) {
                space.setMaxSize(maxSize);
            }
            long maxCount = spaceLevelEnum.getMaxCount();
            if (space.getMaxCount() == null) {
                space.setMaxCount(maxCount);
            }
        }
    }

    /**
     * 获取空间包装类
     *
     * @param space 空间对象
     * @param request HTTP 请求对象
     * @return 空间包装类
     */
    @Override
    public SpaceVO getSpaceVO(Space space, HttpServletRequest request) {
        // 对象转封装类
        SpaceVO spaceVO = SpaceVO.objToVo(space);
        // 关联查询用户信息
        Long userId = space.getUserId();
        if (userId != null && userId > 0) {
            User user = userService.getById(userId);
            UserVO userVO = userService.getUserVO(user);
            spaceVO.setUser(userVO);
        }
        return spaceVO;
    }

    /**
     * 获取空间包装类分页
     *
     * @param spacePage 空间分页对象
     * @param request HTTP 请求对象
     * @return 空间包装类分页对象
     */
    @Override
    public Page<SpaceVO> getSpaceVOPage(Page<Space> spacePage, HttpServletRequest request) {
        List<Space> spaceList = spacePage.getRecords();
        Page<SpaceVO> spaceVOPage = new Page<>(spacePage.getCurrent(), spacePage.getSize(), spacePage.getTotal());
        if (CollUtil.isEmpty(spaceList)) {
            return spaceVOPage;
        }
        // 对象列表 => 封装对象列表
        List<SpaceVO> spaceVOList = spaceList.stream()
                .map(SpaceVO::objToVo)
                .collect(Collectors.toList());
        // 1. 关联查询用户信息
        // 1,2,3,4
        Set<Long> userIdSet = spaceList.stream().map(Space::getUserId).collect(Collectors.toSet());
        // 1 => user1, 2 => user2
        Map<Long, List<User>> userIdUserListMap = userService.listByIds(userIdSet).stream()
                .collect(Collectors.groupingBy(User::getId));
        // 2. 填充信息
        spaceVOList.forEach(spaceVO -> {
            Long userId = spaceVO.getUserId();
            User user = null;
            if (userIdUserListMap.containsKey(userId)) {
                user = userIdUserListMap.get(userId).get(0);
            }
            spaceVO.setUser(userService.getUserVO(user));
        });
        spaceVOPage.setRecords(spaceVOList);
        return spaceVOPage;
    }

    /**
     * 拼接空间查询条件
     *
     * @param spaceQueryRequest 空间查询请求对象
     * @return 查询条件
     */
    @Override
    public QueryWrapper<Space> getQueryWrapper(SpaceQueryRequest spaceQueryRequest) {
        QueryWrapper<Space> queryWrapper = new QueryWrapper<>();
        if (spaceQueryRequest == null) {
            return queryWrapper;
        }
        // 从对象中取值
        Long id = spaceQueryRequest.getId();
        Long userId = spaceQueryRequest.getUserId();
        String spaceName = spaceQueryRequest.getSpaceName();
        Integer spaceLevel = spaceQueryRequest.getSpaceLevel();
        String sortField = spaceQueryRequest.getSortField();
        String sortOrder = spaceQueryRequest.getSortOrder();
        Integer spaceType = spaceQueryRequest.getSpaceType();
        // 拼接查询条件
        queryWrapper.eq(ObjUtil.isNotEmpty(id), "id", id);
        queryWrapper.eq(ObjUtil.isNotEmpty(userId), "userId", userId);
        queryWrapper.like(StrUtil.isNotBlank(spaceName), "spaceName", spaceName);
        queryWrapper.eq(ObjUtil.isNotEmpty(spaceLevel), "spaceLevel", spaceLevel);
        queryWrapper.eq(ObjUtil.isNotEmpty(spaceType), "spaceType", spaceType);
        // 排序
        queryWrapper.orderBy(StrUtil.isNotEmpty(sortField), sortOrder.equals("ascend"), sortField);
        return queryWrapper;
    }

    /**
     * 校验空间权限
     *
     * @param loginUser 当前登录用户
     * @param space 空间对象
     */
    @Override
    public void checkSpaceAuth(User loginUser, Space space) {
        // 仅本人或管理员可编辑
        if (!space.getUserId().equals(loginUser.getId()) && !userService.isAdmin(loginUser)) {
            throw new BusinessException(ErrorCode.NO_AUTH_ERROR);
        }
    }

    /**
     * 删除空间（关联删除空间内的图片）
     *
     * @param spaceId 空间 id
     * @param loginUser 当前登录用户
     */
    @Override
    public void deleteSpace(long spaceId, User loginUser) {
        // 1. 查询空间是否存在
        Space space = this.getById(spaceId);
        ThrowUtils.throwIf(space == null, ErrorCode.NOT_FOUND_ERROR);

        // 2. 校验权限（仅本人或管理员）
        this.checkSpaceAuth(loginUser, space);

        // 3. 查询空间下的所有图片
        List<Picture> pictureList = pictureService.lambdaQuery()
                .eq(Picture::getSpaceId, spaceId)
                .list();

        // 4. 事务中删除图片记录和空间
        transactionTemplate.execute(status -> {
            // 删除空间
            boolean result = this.removeById(spaceId);
            ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR, "删除空间失败");

            // 删除图片记录（逻辑删除）
            if (CollUtil.isNotEmpty(pictureList)) {
                List<Long> pictureIds = pictureList.stream()
                        .map(Picture::getId)
                        .collect(Collectors.toList());
                pictureService.removeByIds(pictureIds);
            }
            return true;
        });

        // 5. 异步清理图片文件（COS存储）
        if (CollUtil.isNotEmpty(pictureList)) {
            pictureList.forEach(pictureService::clearPictureFile);
        }
        // 记录删除空间日志
        LogAddRequest logAddRequest = new LogAddRequest();
        logAddRequest.setUserId(loginUser.getId());
        logAddRequest.setUserName(loginUser.getUserName());
        logAddRequest.setOperationType("delete");
        logAddRequest.setTargetType("space");
        logAddRequest.setTargetId(spaceId);
        logAddRequest.setTargetName(space.getSpaceName());
        logAddRequest.setStatus(1);
        logService.addLog(logAddRequest);
    }

}




