import { http, HttpResponse } from 'msw'
import type {
  CategoryAnalysis,
  Page,
  SizeAnalysis,
  SpaceAddRequest,
  SpaceAdminUpdateRequest,
  SpaceAnalysisRequest,
  SpaceQueryRequest,
  SpaceRole,
  SpaceUserAddRequest,
  SpaceUserUpdateRequest,
  SpaceVO,
  TagAnalysis,
  TimeDimension,
  UsageAnalysis,
  UserAnalysis,
  UserAnalysisRequest
} from '@/api/types'
import { mockPictures } from '../data/pictures'
import { mockSpaceLevels, mockSpaceMembers, mockSpaces } from '../data/spaces'
import { mockUsers, toUserVO } from '../data/users'
import { getMockSession } from '../session'

const MAX_PAGE_SIZE = 20
const SPACE_ROLES: SpaceRole[] = ['viewer', 'editor', 'admin']
const TIME_DIMENSIONS: TimeDimension[] = ['day', 'week', 'month']
const SIZE_RANGES = [
  { label: '0-1MB', limit: 1024 ** 2 },
  { label: '1-5MB', limit: 5 * 1024 ** 2 },
  { label: '5-10MB', limit: 10 * 1024 ** 2 },
  { label: '10MB+', limit: Number.POSITIVE_INFINITY }
]

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, data, message: 'ok' })
}

function fail(code: number, message: string) {
  return HttpResponse.json({ code, data: null, message })
}

function adminSession() {
  const session = getMockSession()
  return session?.userRole === 'admin' ? session : null
}

function canManageSpace(spaceId: string, session: { id: string; userRole?: string }): boolean {
  if (session.userRole === 'admin') return true
  const space = mockSpaces.find((item) => item.id === spaceId)
  if (!space) return false
  if (space.userId === session.id) return true
  return mockSpaceMembers.some(
    (member) =>
      member.spaceId === spaceId && member.userId === session.id && member.spaceRole === 'admin'
  )
}

function adminCountOf(spaceId: string): number {
  return mockSpaceMembers.filter(
    (member) => member.spaceId === spaceId && member.spaceRole === 'admin'
  ).length
}

function nextMemberId(): string {
  const max = mockSpaceMembers.reduce(
    (value, member) => Math.max(value, Number(member.id.slice(2)) || 0),
    0
  )
  return `sm${String(max + 1).padStart(2, '0')}`
}

function canAccessSpace(spaceId: string, session: { id: string; userRole?: string }): boolean {
  const space = mockSpaces.find((item) => item.id === spaceId)
  if (!space) return false
  if (session.userRole === 'admin' || space.userId === session.id) return true
  return mockSpaceMembers.some(
    (member) => member.spaceId === spaceId && member.userId === session.id
  )
}

/** 图片增删后按 spaceId 重算每个空间的图片数与已用容量。 */
function refreshSpaceUsage(): void {
  for (const space of mockSpaces) {
    const pictures = mockPictures.filter((picture) => picture.spaceId === space.id)
    space.totalCount = pictures.length
    space.totalSize = pictures.reduce((sum, picture) => sum + (picture.picSize ?? 0), 0)
  }
}

/** 分析接口统一鉴权；返回错误响应或 null。 */
function guardAnalysis(body: SpaceAnalysisRequest) {
  const session = getMockSession()
  if (!session) return fail(40100, '未登录')
  if (!body.spaceId && !body.queryPublic && !body.queryAll) {
    return fail(40000, 'spaceId 不能为空')
  }
  if (body.spaceId && !canAccessSpace(body.spaceId, session)) {
    return fail(40300, '无权访问该空间')
  }
  return null
}

function analysisPictures(body: SpaceAnalysisRequest): typeof mockPictures {
  if (body.queryAll) return mockPictures
  if (body.queryPublic) return mockPictures.filter((picture) => !picture.spaceId)
  if (!body.spaceId) return []
  return mockPictures.filter((picture) => picture.spaceId === body.spaceId)
}

function ratioOf(used: number, max: number): number {
  return max > 0 ? used / max : 0
}

function weekKeyOf(date: Date): string {
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  )
  const dayNumber = target.getUTCDay() || 7
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber)
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

function periodKeyOf(iso: string, dimension: TimeDimension): string {
  const date = new Date(iso)
  if (dimension === 'month') return date.toISOString().slice(0, 7)
  if (dimension === 'week') return weekKeyOf(date)
  return date.toISOString().slice(0, 10)
}

export const spaceHandlers = [
  http.get('*/api/space/get/vo', ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const id = new URL(request.url).searchParams.get('id')
    if (!id) return fail(40000, 'id 不能为空')
    const space = mockSpaces.find((item) => item.id === id)
    if (!space) return fail(40400, '空间不存在')
    const isAdmin = session.userRole === 'admin'
    const isOwner = space.userId === session.id
    const membership = mockSpaceMembers.find(
      (item) => item.spaceId === space.id && item.userId === session.id
    )
    if (!isAdmin && !isOwner && !membership) return fail(40300, '无权访问该空间')

    const canManage = isAdmin || isOwner || membership?.spaceRole === 'admin'
    const canEdit = canManage || membership?.spaceRole === 'editor'
    const permissionList = canEdit
      ? ['picture:view', 'picture:upload', 'picture:edit', 'picture:delete', ...(canManage ? ['picture:transfer', 'spaceUser:manage'] : [])]
      : ['picture:view']

    return ok({ ...space, permissionList })
  }),

  http.post('*/api/space/list/page', async ({ request }) => {
    if (!adminSession()) return fail(40100, '无权限')
    const body = (await request.json()) as SpaceQueryRequest
    const current = Math.max(1, Number(body.current) || 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(body.pageSize) || MAX_PAGE_SIZE))
    const keyword = body.spaceName?.trim().toLowerCase()
    const filtered = mockSpaces.filter((space) => {
      if (body.id && space.id !== body.id) return false
      if (body.userId && space.userId !== body.userId) return false
      if (keyword && !space.spaceName.toLowerCase().includes(keyword)) return false
      if (body.spaceLevel !== undefined && Number(body.spaceLevel) !== space.spaceLevel) return false
      if (body.spaceType !== undefined && Number(body.spaceType) !== space.spaceType) return false
      return true
    })
    const page: Page<SpaceVO> = {
      current,
      pageSize,
      total: filtered.length,
      records: filtered.slice((current - 1) * pageSize, current * pageSize)
    }
    return ok(page)
  }),

  http.post('*/api/space/list/page/vo', async ({ request }) => {
    const body = (await request.json()) as SpaceQueryRequest
    const current = Math.max(1, Number(body.current) || 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(body.pageSize) || MAX_PAGE_SIZE))
    const keyword = body.spaceName?.trim().toLowerCase()
    const filtered = mockSpaces.filter((space) => {
      if (body.userId && space.userId !== body.userId) return false
      if (keyword && !space.spaceName.toLowerCase().includes(keyword)) return false
      return true
    })
    const page: Page<SpaceVO> = {
      current,
      pageSize,
      total: filtered.length,
      records: filtered.slice((current - 1) * pageSize, current * pageSize)
    }
    return ok(page)
  }),

  http.post('*/api/spaceUser/list/my', () => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const memberships = mockSpaceMembers.filter(
      (member) => member.userId === session.id && member.space?.spaceType === 1
    )
    return ok(memberships)
  }),

  http.post('*/api/spaceUser/list', async ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const body = (await request.json()) as {
      spaceId?: string
      userId?: string
      spaceRole?: SpaceRole
    }
    if (!body.spaceId) return fail(40000, '空间 id 不能为空')
    if (!mockSpaces.some((space) => space.id === body.spaceId)) return fail(40400, '空间不存在')
    if (!canManageSpace(body.spaceId, session)) return fail(40300, '无权管理该空间成员')

    const members = mockSpaceMembers.filter((member) => {
      if (member.spaceId !== body.spaceId) return false
      if (body.userId && member.userId !== body.userId) return false
      if (body.spaceRole && member.spaceRole !== body.spaceRole) return false
      return true
    })
    return ok(members)
  }),

  http.post('*/api/spaceUser/add', async ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const body = (await request.json()) as SpaceUserAddRequest
    if (!body.spaceId || !body.userId) return fail(40000, '空间 id 和用户 id 不能为空')
    if (!SPACE_ROLES.includes(body.spaceRole)) return fail(40000, '成员角色不合法')
    const space = mockSpaces.find((item) => item.id === body.spaceId)
    if (!space) return fail(40400, '空间不存在')
    if (!canManageSpace(space.id, session)) return fail(40300, '无权管理该空间成员')
    const user = mockUsers.find((item) => item.id === body.userId)
    if (!user) return fail(40400, '用户不存在')
    if (
      mockSpaceMembers.some((member) => member.spaceId === space.id && member.userId === user.id)
    ) {
      return fail(40000, '该用户已在空间中')
    }

    mockSpaceMembers.push({
      id: nextMemberId(),
      spaceId: space.id,
      userId: user.id,
      spaceRole: body.spaceRole,
      createTime: new Date().toISOString(),
      user: toUserVO(user),
      space
    })
    return ok(true)
  }),

  http.post('*/api/spaceUser/edit', async ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const body = (await request.json()) as SpaceUserUpdateRequest
    if (!body.id) return fail(40000, '成员记录 id 不能为空')
    if (!SPACE_ROLES.includes(body.spaceRole)) return fail(40000, '成员角色不合法')
    const member = mockSpaceMembers.find((item) => item.id === body.id)
    if (!member) return fail(40400, '成员不存在')
    if (!canManageSpace(member.spaceId, session)) return fail(40300, '无权管理该空间成员')
    if (
      member.spaceRole === 'admin' &&
      body.spaceRole !== 'admin' &&
      adminCountOf(member.spaceId) <= 1
    ) {
      return fail(40000, '至少保留一位管理员')
    }

    member.spaceRole = body.spaceRole
    return ok(true)
  }),

  http.post('*/api/spaceUser/delete', async ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const body = (await request.json()) as { id?: string }
    if (!body.id) return fail(40000, '成员记录 id 不能为空')
    const index = mockSpaceMembers.findIndex((item) => item.id === body.id)
    if (index < 0) return fail(40400, '成员不存在')
    const member = mockSpaceMembers[index]
    if (!canManageSpace(member.spaceId, session)) return fail(40300, '无权管理该空间成员')
    if (member.spaceRole === 'admin' && adminCountOf(member.spaceId) <= 1) {
      return fail(40000, '至少保留一位管理员')
    }

    mockSpaceMembers.splice(index, 1)
    return ok(true)
  }),

  http.post('*/api/space/add', async ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const body = (await request.json()) as SpaceAddRequest
    const spaceName = body.spaceName?.trim() || '默认空间'
    const spaceLevel = body.spaceLevel ?? 0
    const spaceType = body.spaceType ?? 0
    if (spaceName.length > 30) return fail(40000, '空间名称过长')
    if (spaceType !== 0 && spaceType !== 1) return fail(40000, '空间类型不存在')
    const level = mockSpaceLevels.find((item) => item.value === spaceLevel)
    if (!level) return fail(40000, '空间级别不存在')

    const nextNumber =
      mockSpaces.reduce((max, space) => Math.max(max, Number(space.id.slice(1)) || 0), 0) + 1
    const id = `s${String(nextNumber).padStart(2, '0')}`
    const now = new Date().toISOString()
    const space: SpaceVO = {
      id,
      spaceName,
      spaceDesc: body.spaceDesc,
      spaceLevel,
      maxSize: level.maxSize,
      maxCount: level.maxCount,
      totalSize: 0,
      totalCount: 0,
      userId: session.id,
      spaceType,
      createTime: now,
      user: session
    }
    mockSpaces.push(space)
    if (spaceType === 1) {
      mockSpaceMembers.push({
        id: `sm${String(mockSpaceMembers.length + 1).padStart(2, '0')}`,
        spaceId: id,
        userId: session.id,
        spaceRole: 'admin',
        createTime: now,
        user: session,
        space
      })
    }
    return ok(id)
  }),

  http.post('*/api/space/update', async ({ request }) => {
    // 真实后端 `/space/update` 仅管理员可用，用于调整等级与额度。
    const session = adminSession()
    if (!session) return fail(40100, '无权限')
    const body = (await request.json()) as SpaceAdminUpdateRequest
    if (!body.id) return fail(40000, '空间 id 不能为空')
    const space = mockSpaces.find((item) => item.id === body.id)
    if (!space) return fail(40400, '空间不存在')
    if (body.spaceLevel !== undefined) {
      const level = mockSpaceLevels.find((item) => item.value === Number(body.spaceLevel))
      if (!level) return fail(40000, '空间级别不存在')
      space.spaceLevel = level.value
    }
    if (body.maxSize !== undefined) {
      const maxSize = Number(body.maxSize)
      if (!Number.isFinite(maxSize) || maxSize < 0) return fail(40000, '最大容量不合法')
      space.maxSize = Math.round(maxSize)
    }
    if (body.maxCount !== undefined) {
      const maxCount = Number(body.maxCount)
      if (!Number.isFinite(maxCount) || maxCount < 0) return fail(40000, '最大数量不合法')
      space.maxCount = Math.floor(maxCount)
    }

    const spaceName = body.spaceName?.trim()
    if (spaceName !== undefined) {
      if (!spaceName) return fail(40000, '空间名称不能为空')
      if (spaceName.length > 30) return fail(40000, '空间名称过长')
      space.spaceName = spaceName
    }
    if (body.spaceDesc !== undefined) space.spaceDesc = body.spaceDesc.trim()
    return ok(true)
  }),

  http.post('*/api/space/edit', async ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const body = (await request.json()) as { id?: string; spaceName?: string; spaceDesc?: string }
    if (!body.id) return fail(40000, '空间 id 不能为空')
    const space = mockSpaces.find((item) => item.id === body.id)
    if (!space) return fail(40400, '空间不存在')
    if (!canManageSpace(space.id, session)) return fail(40300, '无权修改该空间')

    const spaceName = body.spaceName?.trim()
    if (spaceName !== undefined) {
      if (!spaceName) return fail(40000, '空间名称不能为空')
      if (spaceName.length > 30) return fail(40000, '空间名称过长')
      space.spaceName = spaceName
    }
    if (body.spaceDesc !== undefined) space.spaceDesc = body.spaceDesc.trim()
    return ok(true)
  }),

  http.delete('*/api/space/delete', async ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const body = (await request.json()) as { id?: string }
    if (!body.id) return fail(40000, '空间 id 不能为空')
    const index = mockSpaces.findIndex((item) => item.id === body.id)
    if (index < 0) return fail(40400, '空间不存在')
    if (!canManageSpace(mockSpaces[index].id, session)) return fail(40300, '无权删除该空间')

    // 级联删除：空间、成员关系与该空间下的所有图片。
    mockSpaces.splice(index, 1)
    for (let i = mockPictures.length - 1; i >= 0; i -= 1) {
      if (mockPictures[i].spaceId === body.id) mockPictures.splice(i, 1)
    }
    for (let i = mockSpaceMembers.length - 1; i >= 0; i -= 1) {
      if (mockSpaceMembers[i].spaceId === body.id) mockSpaceMembers.splice(i, 1)
    }
    refreshSpaceUsage()
    return ok(true)
  }),

  http.post('*/api/space/analyze/usage', async ({ request }) => {
    const body = (await request.json()) as SpaceAnalysisRequest
    const denied = guardAnalysis(body)
    if (denied) return denied
    const pictures = analysisPictures(body)
    const space = mockSpaces.find((item) => item.id === body.spaceId)
    const usedSize = pictures.reduce((sum, picture) => sum + (picture.picSize ?? 0), 0)
    const usedCount = pictures.length
    const maxSize = space?.maxSize ?? usedSize
    const maxCount = space?.maxCount ?? usedCount
    const usage: UsageAnalysis = {
      usedSize,
      maxSize,
      sizeUsageRatio: ratioOf(usedSize, maxSize),
      usedCount,
      maxCount,
      countUsageRatio: ratioOf(usedCount, maxCount)
    }
    return ok(usage)
  }),

  http.post('*/api/space/analyze/category', async ({ request }) => {
    const body = (await request.json()) as SpaceAnalysisRequest
    const denied = guardAnalysis(body)
    if (denied) return denied
    const grouped = new Map<string, CategoryAnalysis>()
    for (const picture of analysisPictures(body)) {
      const category = picture.category || '未分类'
      const entry = grouped.get(category) ?? { category, count: 0, totalSize: 0 }
      entry.count += 1
      entry.totalSize += picture.picSize ?? 0
      grouped.set(category, entry)
    }
    return ok([...grouped.values()].sort((a, b) => b.count - a.count))
  }),

  http.post('*/api/space/analyze/tag', async ({ request }) => {
    const body = (await request.json()) as SpaceAnalysisRequest
    const denied = guardAnalysis(body)
    if (denied) return denied
    const grouped = new Map<string, TagAnalysis>()
    for (const picture of analysisPictures(body)) {
      for (const tag of picture.tags ?? []) {
        const entry = grouped.get(tag) ?? { tag, count: 0 }
        entry.count += 1
        grouped.set(tag, entry)
      }
    }
    return ok([...grouped.values()].sort((a, b) => b.count - a.count))
  }),

  http.post('*/api/space/analyze/size', async ({ request }) => {
    const body = (await request.json()) as SpaceAnalysisRequest
    const denied = guardAnalysis(body)
    if (denied) return denied
    const buckets: SizeAnalysis[] = SIZE_RANGES.map((range) => ({
      sizeRange: range.label,
      count: 0
    }))
    for (const picture of analysisPictures(body)) {
      const size = picture.picSize ?? 0
      const index = SIZE_RANGES.findIndex((range) => size < range.limit)
      const target = index < 0 ? buckets.length - 1 : index
      buckets[target].count += 1
    }
    return ok(buckets.filter((bucket) => bucket.count > 0))
  }),

  http.post('*/api/space/analyze/user', async ({ request }) => {
    const body = (await request.json()) as UserAnalysisRequest
    const denied = guardAnalysis(body)
    if (denied) return denied
    const dimension =
      body.timeDimension && TIME_DIMENSIONS.includes(body.timeDimension)
        ? body.timeDimension
        : 'day'
    const grouped = new Map<string, UserAnalysis>()
    for (const picture of analysisPictures(body)) {
      if (!picture.createTime) continue
      if (body.userId && picture.userId !== body.userId) continue
      const period = periodKeyOf(picture.createTime, dimension)
      const entry = grouped.get(period) ?? { period, count: 0 }
      entry.count += 1
      grouped.set(period, entry)
    }
    return ok([...grouped.values()].sort((a, b) => a.period.localeCompare(b.period)))
  }),

  http.post('*/api/space/analyze/rank', async ({ request }) => {
    if (!adminSession()) return fail(40100, '无权限')
    const body = (await request.json()) as { topN?: number }
    const topN = Number(body.topN)
    if (!Number.isFinite(topN) || topN <= 0) return fail(40000, 'topN 不合法')
    const ranked = [...mockSpaces]
      .sort((a, b) => (b.totalSize ?? 0) - (a.totalSize ?? 0))
      .slice(0, Math.floor(topN))
    return ok(ranked)
  }),

  http.get('*/api/space/list/level', () => ok(mockSpaceLevels))
]
