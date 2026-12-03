import type {
  CategoryAnalysis,
  LevelInfo,
  PictureTransferVO,
  PictureVO,
  SizeAnalysis,
  SpaceUserVO,
  SpaceVO,
  TagAnalysis,
  UsageAnalysis,
  UserAnalysis,
  UserVO
} from './types'

/** 后端 Long / 计数在 JSON 中可能是字符串，这里统一收敛为数字。 */
export type NumericValue = number | string | null | undefined

export function toNumberOr(value: NumericValue, fallback: number): number {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function toOptionalNumber(value: NumericValue): number | undefined {
  if (value === undefined || value === null || value === '') return undefined
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

/** 用户 ID 等长整型保持字符串；缺失字段不补默认值。 */
function normalizeUser(user: UserVO): UserVO {
  return { ...user }
}

export function normalizePicture(picture: PictureVO): PictureVO {
  return {
    ...picture,
    picSize: toOptionalNumber(picture.picSize),
    picWidth: toOptionalNumber(picture.picWidth),
    picHeight: toOptionalNumber(picture.picHeight),
    picScale: toOptionalNumber(picture.picScale),
    reviewStatus: toOptionalNumber(picture.reviewStatus),
    user: picture.user ? normalizeUser(picture.user) : picture.user
  }
}

export function normalizeSpace(space: SpaceVO): SpaceVO {
  return {
    ...space,
    spaceLevel: toOptionalNumber(space.spaceLevel),
    maxSize: toOptionalNumber(space.maxSize),
    maxCount: toOptionalNumber(space.maxCount),
    totalSize: toOptionalNumber(space.totalSize),
    totalCount: toOptionalNumber(space.totalCount),
    spaceType: toOptionalNumber(space.spaceType),
    user: space.user ? normalizeUser(space.user) : space.user
  }
}

export function normalizeSpaceUser(member: SpaceUserVO): SpaceUserVO {
  return {
    ...member,
    user: member.user ? normalizeUser(member.user) : member.user,
    space: member.space ? normalizeSpace(member.space) : member.space
  }
}

export function normalizeTransfer(transfer: PictureTransferVO): PictureTransferVO {
  return {
    ...transfer,
    picture: transfer.picture ? normalizePicture(transfer.picture) : transfer.picture,
    sourceSpace: transfer.sourceSpace ? normalizeSpace(transfer.sourceSpace) : transfer.sourceSpace,
    targetSpace: transfer.targetSpace ? normalizeSpace(transfer.targetSpace) : transfer.targetSpace,
    user: transfer.user ? normalizeUser(transfer.user) : transfer.user,
    reviewStatus: toNumberOr(transfer.reviewStatus, 0) as PictureTransferVO['reviewStatus'],
    status: toNumberOr(transfer.status, 0) as PictureTransferVO['status']
  }
}

export function normalizeLevel(level: LevelInfo): LevelInfo {
  return {
    ...level,
    maxCount: toNumberOr(level.maxCount, 0),
    maxSize: toNumberOr(level.maxSize, 0)
  }
}

export function normalizeUsage(usage: UsageAnalysis): UsageAnalysis {
  return {
    ...usage,
    usedSize: toNumberOr(usage.usedSize, 0),
    usedCount: toNumberOr(usage.usedCount, 0),
    maxSize: toOptionalNumber(usage.maxSize),
    maxCount: toOptionalNumber(usage.maxCount),
    sizeUsageRatio: toOptionalNumber(usage.sizeUsageRatio),
    countUsageRatio: toOptionalNumber(usage.countUsageRatio)
  }
}

export function normalizeCategory(item: CategoryAnalysis): CategoryAnalysis {
  return {
    ...item,
    count: toNumberOr(item.count, 0),
    totalSize: toNumberOr(item.totalSize, 0)
  }
}

export function normalizeTag(item: TagAnalysis): TagAnalysis {
  return { ...item, count: toNumberOr(item.count, 0) }
}

export function normalizeSize(item: SizeAnalysis): SizeAnalysis {
  return { ...item, count: toNumberOr(item.count, 0) }
}

export function normalizeUserAnalysis(item: UserAnalysis): UserAnalysis {
  return { ...item, count: toNumberOr(item.count, 0) }
}
