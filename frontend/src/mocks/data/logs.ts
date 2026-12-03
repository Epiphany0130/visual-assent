import type { LogStatus, LogVO } from '@/api/types'
import { mockPictures } from './pictures'
import { mockSpaces } from './spaces'
import { mockUsers } from './users'

/**
 * mock 日志额外保存关联空间 ID，方便演示 `spaceId` 筛选；
 * 真实 `LogVO` 不返回该字段，handler 输出前会剔除。
 */
export interface MockLog extends LogVO {
  spaceId?: string
}

const OPERATION_TYPES = [
  'upload',
  'download',
  'delete',
  'edit',
  'share',
  'permission_change',
  'approve',
  'login',
  'logout'
] as const

const TARGET_TYPES = ['picture', 'space', 'space_user', 'user'] as const
const STATUSES: LogStatus[] = [1, 1, 0, 2]
const LOG_COUNT = 36

function resolveUserName(userId: string): string {
  return mockUsers.find((user) => user.id === userId)?.userName ?? userId
}

function buildDetail(
  operationType: string,
  actor: { id: string; userName: string },
  target: { type: string; id: string; name: string },
  spaceId: string | undefined,
  index: number
): string {
  if (index % 11 === 0) return ''
  if (index % 7 === 0) {
    return `${operationType} failed for ${target.name} (non-json detail)`
  }
  return JSON.stringify({
    operationType,
    actor,
    target,
    spaceId: spaceId ?? null,
    changes:
      operationType === 'edit' || operationType === 'permission_change'
        ? { before: { name: '旧名称' }, after: { name: target.name } }
        : { result: 'ok' }
  })
}

/** 36 条确定性日志：覆盖全部操作类型、对象类型、状态与空间筛选。 */
export const mockLogs: MockLog[] = Array.from({ length: LOG_COUNT }, (_, index) => {
  const user = mockUsers[index % mockUsers.length]
  const picture = mockPictures[index % mockPictures.length]
  const space = mockSpaces[index % mockSpaces.length]
  const operationType = OPERATION_TYPES[index % OPERATION_TYPES.length]
  const targetType = TARGET_TYPES[index % TARGET_TYPES.length]
  const status = STATUSES[index % STATUSES.length]
  const spaceId = index % 6 === 5 ? undefined : space.id

  const target =
    targetType === 'picture'
      ? { type: targetType, id: picture.id, name: picture.name }
      : targetType === 'space'
        ? { type: targetType, id: space.id, name: space.spaceName }
        : targetType === 'space_user'
          ? {
              type: targetType,
              id: `su${String(index + 1).padStart(2, '0')}`,
              name: `${space.spaceName} / ${user.userName}`
            }
          : { type: targetType, id: user.id, name: user.userName }

  const actor = { id: user.id, userName: resolveUserName(user.id) }
  const operationTime = new Date(
    Date.UTC(2026, 0, 1 + (index % 28), 8 + (index % 12), (index * 7) % 60)
  ).toISOString()

  return {
    id: `l${String(index + 1).padStart(2, '0')}`,
    userId: actor.id,
    userName: actor.userName,
    operationType,
    targetType,
    targetId: target.id,
    targetName: target.name,
    ipAddress: `10.0.${index % 8}.${(index * 13) % 254}`,
    operationDetail: buildDetail(operationType, actor, target, spaceId, index),
    status,
    operationTime,
    spaceId
  }
})
