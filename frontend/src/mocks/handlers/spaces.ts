import { http, HttpResponse } from 'msw'
import type {
  Page,
  SpaceAddRequest,
  SpaceQueryRequest,
  SpaceRole,
  SpaceUserAddRequest,
  SpaceUserUpdateRequest,
  SpaceVO
} from '@/api/types'
import { mockSpaceLevels, mockSpaceMembers, mockSpaces } from '../data/spaces'
import { mockUsers, toUserVO } from '../data/users'
import { getMockSession } from '../session'

const MAX_PAGE_SIZE = 20
const SPACE_ROLES: SpaceRole[] = ['viewer', 'editor', 'admin']

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, data, message: 'ok' })
}

function fail(code: number, message: string) {
  return HttpResponse.json({ code, data: null, message })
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

  http.get('*/api/space/list/level', () => ok(mockSpaceLevels))
]
