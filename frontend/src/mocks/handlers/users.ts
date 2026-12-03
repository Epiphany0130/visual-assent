import { http, HttpResponse } from 'msw'
import type { Page, UserAddRequest, UserQueryRequest, UserUpdateRequest, UserVO } from '@/api/types'
import { mockUsers, toLoginUserVO, toUserVO, type MockUser } from '../data/users'
import { getMockSession, setMockSession } from '../session'

const MAX_PAGE_SIZE = 20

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

function nextUserId(): string {
  const max = mockUsers.reduce((value, user) => Math.max(value, Number(user.id.slice(1)) || 0), 0)
  return `u${String(max + 1).padStart(2, '0')}`
}

export const userHandlers = [
  http.post('*/api/user/list/page/vo', async ({ request }) => {
    if (!adminSession()) return fail(40100, '无权限')
    const body = (await request.json()) as UserQueryRequest
    const current = Math.max(1, Number(body.current) || 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(body.pageSize) || 10))
    const keyword = (value?: string) => value?.trim().toLowerCase()
    const filtered = mockUsers.filter((user) => {
      if (body.id && user.id !== body.id) return false
      if (body.userRole && user.userRole !== body.userRole) return false
      if (keyword(body.userName) && !user.userName.toLowerCase().includes(keyword(body.userName)!)) {
        return false
      }
      if (
        keyword(body.userAccount) &&
        !user.userAccount.toLowerCase().includes(keyword(body.userAccount)!)
      ) {
        return false
      }
      if (
        keyword(body.userProfile) &&
        !user.userProfile?.toLowerCase().includes(keyword(body.userProfile)!)
      ) {
        return false
      }
      return true
    })
    const page: Page<UserVO> = {
      current,
      pageSize,
      total: filtered.length,
      records: filtered
        .slice((current - 1) * pageSize, current * pageSize)
        .map((user) => toUserVO(user))
    }
    return ok(page)
  }),

  http.get('*/api/user/search', ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const account = new URL(request.url).searchParams.get('account')?.trim().toLowerCase()
    if (!account) return ok([])
    const matches = mockUsers
      .filter((user) => user.userAccount.toLowerCase().includes(account))
      .slice(0, 10)
      .map((user) => toUserVO(user))
    return ok(matches)
  }),

  http.post('*/api/user/update', async ({ request }) => {
    const session = adminSession()
    if (!session) return fail(40100, '无权限')
    const body = (await request.json()) as UserUpdateRequest
    const target = mockUsers.find((user) => user.id === body.id)
    if (!target) return fail(40400, '用户不存在')
    if (
      body.userRole &&
      body.userRole !== 'admin' &&
      target.userRole === 'admin' &&
      mockUsers.filter((user) => user.userRole === 'admin').length <= 1
    ) {
      return fail(40000, '至少保留一名管理员')
    }
    if (body.userName !== undefined) target.userName = body.userName
    if (body.userAvatar !== undefined) target.userAvatar = body.userAvatar
    if (body.userProfile !== undefined) target.userProfile = body.userProfile
    if (body.userRole !== undefined) target.userRole = body.userRole
    target.editTime = new Date().toISOString()
    target.updateTime = target.editTime
    if (target.id === session.id) setMockSession(toLoginUserVO(target))
    return ok(true)
  }),

  http.post('*/api/user/add', async ({ request }) => {
    if (!adminSession()) return fail(40100, '无权限')
    const body = (await request.json()) as UserAddRequest
    const account = body.userAccount?.trim() ?? ''
    if (!account) return fail(40000, '账号不能为空')
    if (account.length < 4) return fail(40000, '用户账号过短')
    if (mockUsers.some((user) => user.userAccount === account)) return fail(40000, '账号重复')
    const now = new Date().toISOString()
    const user: MockUser = {
      id: nextUserId(),
      userAccount: account,
      userPassword: '12345678',
      userName: body.userName?.trim() || '无名',
      userAvatar: body.userAvatar,
      userProfile: body.userProfile,
      userRole: body.userRole ?? 'user',
      createTime: now,
      editTime: now,
      updateTime: now
    }
    mockUsers.push(user)
    return ok(user.id)
  }),

  http.post('*/api/user/delete', async ({ request }) => {
    const session = adminSession()
    if (!session) return fail(40100, '无权限')
    const body = (await request.json()) as { id?: string }
    const index = mockUsers.findIndex((user) => user.id === body.id)
    if (index < 0) return fail(40400, '用户不存在')
    const target = mockUsers[index]
    if (target.id === session.id) return fail(40000, '不能删除自己')
    if (
      target.userRole === 'admin' &&
      mockUsers.filter((user) => user.userRole === 'admin').length <= 1
    ) {
      return fail(40000, '至少保留一名管理员')
    }
    mockUsers.splice(index, 1)
    return ok(true)
  })
]
