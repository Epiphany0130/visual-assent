import type { LoginUserVO, PictureVO, SpaceVO } from '@/api/types'
import { mockSpaceMembers } from './data/spaces'

/** 图片 VO 上会出现的权限键；管理员拥有全部。 */
export const PICTURE_PERMISSION_KEYS = [
  'picture:view',
  'picture:upload',
  'picture:edit',
  'picture:delete',
  'picture:transfer'
] as const

export type PicturePermissionKey = (typeof PICTURE_PERMISSION_KEYS)[number]

const OWNER_PERMISSIONS: PicturePermissionKey[] = [
  'picture:view',
  'picture:edit',
  'picture:delete',
  'picture:transfer'
]

const EDITOR_PERMISSIONS: PicturePermissionKey[] = [
  'picture:view',
  'picture:edit',
  'picture:delete'
]

/**
 * 计算单张图片对当前会话可见的权限：
 * - 未登录只能查看；
 * - 管理员拥有全部权限；
 * - 公共图库上传者可自行管理图片，转入空间后按空间角色重新计算权限；
 * - 空间 editor 拥有 view/edit/delete，空间 admin 额外拥有 transfer；
 * - 其他访问者只有 view。
 */
export function resolvePicturePermissions(
  picture: PictureVO,
  session: LoginUserVO | null,
  space?: SpaceVO
): string[] {
  if (!session) return ['picture:view']
  if (session.userRole === 'admin') return [...PICTURE_PERMISSION_KEYS]

  const spaceId = space?.id ?? picture.spaceId
  if (!spaceId) return picture.userId === session.id ? [...OWNER_PERMISSIONS] : ['picture:view']

  // 空间所有者等同空间 admin；成员权限之后按成员记录判断。
  const isSpaceOwner = space?.userId === session.id
  const membership = mockSpaceMembers.find(
    (member) => member.spaceId === spaceId && member.userId === session.id
  )
  const role = isSpaceOwner ? 'admin' : membership?.spaceRole

  if (role === 'admin') return [...OWNER_PERMISSIONS]
  if (role === 'editor') return [...EDITOR_PERMISSIONS]
  return ['picture:view']
}

export function canUploadToTeam(space: SpaceVO, user: LoginUserVO): boolean {
  if (space.spaceType !== 1) return false
  if (user.userRole === 'admin') return true
  return mockSpaceMembers.some((member) =>
    member.spaceId === space.id && member.userId === user.id
    && (member.spaceRole === 'editor' || member.spaceRole === 'admin')
  )
}
