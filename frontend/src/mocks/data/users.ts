import type { LoginUserVO, UserVO } from '@/api/types'

/** mock 用户额外保存一份明文密码，仅用于登录校验，响应前必须脱敏。 */
export interface MockUser extends LoginUserVO {
  userPassword: string
}

const CREATED_AT = '2026-01-01T09:00:00.000Z'

/** 四个固定演示账号，密码均为 `12345678`。 */
export const mockUsers: MockUser[] = [
  {
    id: 'u01',
    userAccount: 'demo',
    userPassword: '12345678',
    userName: 'Demo 创作者',
    userRole: 'user',
    userAvatar: '/mock/pictures/p03.jpg',
    userProfile: '公共图库的日常记录者，偏爱暖橙与胶片颗粒。',
    createTime: CREATED_AT,
    editTime: CREATED_AT,
    updateTime: CREATED_AT
  },
  {
    id: 'u02',
    userAccount: 'team',
    userPassword: '12345678',
    userName: 'Team 主理人',
    userRole: 'user',
    userAvatar: '/mock/pictures/p05.jpg',
    userProfile: '维护团队素材库，负责品牌与活动视觉。',
    createTime: CREATED_AT,
    editTime: CREATED_AT,
    updateTime: CREATED_AT
  },
  {
    id: 'u03',
    userAccount: 'admin',
    userPassword: '12345678',
    userName: 'LUMEN Admin',
    userRole: 'admin',
    userAvatar: '/mock/pictures/p07.jpg',
    userProfile: '平台管理员，负责审核与空间治理。',
    createTime: CREATED_AT,
    editTime: CREATED_AT,
    updateTime: CREATED_AT
  },
  {
    id: 'u04',
    userAccount: 'banned',
    userPassword: '12345678',
    userName: '已封禁用户',
    userRole: 'ban',
    userAvatar: '/mock/pictures/p08.jpg',
    userProfile: '用于验证封禁账号不能进入空间或后台。',
    createTime: CREATED_AT,
    editTime: CREATED_AT,
    updateTime: CREATED_AT
  }
]

/** 去掉密码，得到接口返回的脱敏登录用户。 */
export function toLoginUserVO(user: MockUser): LoginUserVO {
  return {
    id: user.id,
    userAccount: user.userAccount,
    userName: user.userName,
    userAvatar: user.userAvatar,
    userProfile: user.userProfile,
    userRole: user.userRole,
    createTime: user.createTime,
    editTime: user.editTime,
    updateTime: user.updateTime
  }
}

/** 图片等 VO 中嵌套的用户信息。 */
export function toUserVO(user: MockUser): UserVO {
  return {
    id: user.id,
    userAccount: user.userAccount,
    userName: user.userName,
    userAvatar: user.userAvatar,
    userProfile: user.userProfile,
    userRole: user.userRole
  }
}
