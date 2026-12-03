import type { SpaceUserVO } from '@/api/types'

/**
 * 判断能否对某个成员执行降级或移除。
 *
 * 非管理员成员始终可以操作；管理员成员只有在空间里还有另一位管理员时
 * 才允许操作，避免空间失去最后一名管理员。
 */
export function canDemoteOrRemove(members: SpaceUserVO[], target: SpaceUserVO): boolean {
  if (target.spaceRole !== 'admin') return true
  const adminCount = members.filter((member) => member.spaceRole === 'admin').length
  return adminCount > 1
}
