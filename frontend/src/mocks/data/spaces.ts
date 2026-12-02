import type { LevelInfo, SpaceRole, SpaceUserVO, SpaceVO } from '@/api/types'
import { mockPictures } from './pictures'
import { mockUsers, toUserVO } from './users'

/** 与真实 `/space/list/level` 响应一致的空间级别。 */
export const mockSpaceLevels: LevelInfo[] = [
  { value: 0, text: '免费版', maxCount: 100, maxSize: 104_857_600 },
  { value: 1, text: '基础版', maxCount: 1_000, maxSize: 1_073_741_824 },
  { value: 2, text: '专业版', maxCount: 10_000, maxSize: 10_737_418_240 }
]

interface SpaceSeed {
  id: string
  spaceName: string
  spaceDesc: string
  spaceLevel: number
  spaceType: number
  userId: string
  createTime: string
}

const SPACE_SEEDS: SpaceSeed[] = [
  {
    id: 's01',
    spaceName: 'Demo 私人空间',
    spaceDesc: 'Demo 的私人灵感与草稿。',
    spaceLevel: 0,
    spaceType: 0,
    userId: 'u01',
    createTime: '2026-01-03T09:00:00.000Z'
  },
  {
    id: 's02',
    spaceName: 'Team 协作空间',
    spaceDesc: '团队日常协作与素材沉淀。',
    spaceLevel: 1,
    spaceType: 1,
    userId: 'u02',
    createTime: '2026-01-04T09:00:00.000Z'
  },
  {
    id: 's03',
    spaceName: 'Team 品牌素材库',
    spaceDesc: '品牌 VI、活动主视觉与延展。',
    spaceLevel: 2,
    spaceType: 1,
    userId: 'u02',
    createTime: '2026-01-05T09:00:00.000Z'
  },
  {
    id: 's04',
    spaceName: 'LUMEN 官方素材',
    spaceDesc: '平台运营与官方发布素材。',
    spaceLevel: 2,
    spaceType: 1,
    userId: 'u03',
    createTime: '2026-01-06T09:00:00.000Z'
  },
  {
    id: 's05',
    spaceName: 'Admin 私人空间',
    spaceDesc: '管理员个人收藏。',
    spaceLevel: 0,
    spaceType: 0,
    userId: 'u03',
    createTime: '2026-01-07T09:00:00.000Z'
  },
  {
    id: 's06',
    spaceName: 'Demo 灵感收集',
    spaceDesc: '配色与版式参考。',
    spaceLevel: 1,
    spaceType: 0,
    userId: 'u01',
    createTime: '2026-01-08T09:00:00.000Z'
  },
  {
    id: 's07',
    spaceName: 'Team 活动素材',
    spaceDesc: '线下活动与展台物料。',
    spaceLevel: 0,
    spaceType: 1,
    userId: 'u02',
    createTime: '2026-01-09T09:00:00.000Z'
  },
  {
    id: 's08',
    spaceName: 'Admin 归档空间',
    spaceDesc: '历史项目归档。',
    spaceLevel: 2,
    spaceType: 0,
    userId: 'u03',
    createTime: '2026-01-10T09:00:00.000Z'
  }
]

function usageOf(spaceId: string): { totalCount: number; totalSize: number } {
  const pictures = mockPictures.filter((picture) => picture.spaceId === spaceId)
  return {
    totalCount: pictures.length,
    totalSize: pictures.reduce((sum, picture) => sum + (picture.picSize ?? 0), 0)
  }
}

/** 8 个空间，覆盖私有/团队与免费/基础/专业。 */
export const mockSpaces: SpaceVO[] = SPACE_SEEDS.map((seed) => {
  const level = mockSpaceLevels.find((item) => item.value === seed.spaceLevel)
  const owner = mockUsers.find((user) => user.id === seed.userId)
  const usage = usageOf(seed.id)
  return {
    id: seed.id,
    spaceName: seed.spaceName,
    spaceDesc: seed.spaceDesc,
    spaceLevel: seed.spaceLevel,
    maxSize: level?.maxSize,
    maxCount: level?.maxCount,
    totalSize: usage.totalSize,
    totalCount: usage.totalCount,
    userId: seed.userId,
    spaceType: seed.spaceType,
    createTime: seed.createTime,
    user: owner ? toUserVO(owner) : undefined
  }
})

const MEMBER_CREATED_AT = '2026-01-02T09:00:00.000Z'

function buildMembership(
  id: string,
  spaceId: string,
  userId: string,
  spaceRole: SpaceRole
): SpaceUserVO {
  const user = mockUsers.find((item) => item.id === userId)
  const space = mockSpaces.find((item) => item.id === spaceId)
  return {
    id,
    spaceId,
    userId,
    spaceRole,
    createTime: MEMBER_CREATED_AT,
    user: user ? toUserVO(user) : undefined,
    space
  }
}

/** 仅团队空间有成员记录；私有空间由 owner 直接持有权限。 */
export const mockSpaceMembers: SpaceUserVO[] = [
  buildMembership('sm01', 's02', 'u02', 'admin'),
  buildMembership('sm02', 's02', 'u01', 'editor'),
  buildMembership('sm03', 's03', 'u02', 'admin'),
  buildMembership('sm04', 's03', 'u01', 'viewer'),
  buildMembership('sm05', 's04', 'u03', 'admin'),
  buildMembership('sm06', 's04', 'u02', 'editor'),
  buildMembership('sm07', 's07', 'u02', 'admin')
]
