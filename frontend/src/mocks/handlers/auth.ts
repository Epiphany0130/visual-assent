import { http, HttpResponse } from 'msw'
import type { LoginRequest, RegisterRequest } from '@/api/types'
import { mockUsers, toLoginUserVO, type MockUser } from '../data/users'
import { clearMockSession, getMockSession, setMockSession } from '../session'

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, data, message: 'ok' })
}

function fail(code: number, message: string) {
  return HttpResponse.json({ code, data: null, message })
}

export const authHandlers = [
  http.post('*/api/user/login', async ({ request }) => {
    const body = (await request.json()) as Partial<LoginRequest>
    const user = mockUsers.find((item) => item.userAccount === body.userAccount)
    if (!user || user.userPassword !== body.userPassword) {
      return fail(40000, '用户不存在或密码错误')
    }
    const session = toLoginUserVO(user)
    setMockSession(session)
    return ok(session)
  }),

  http.post('*/api/user/register', async ({ request }) => {
    const body = (await request.json()) as Partial<RegisterRequest>
    const account = body.userAccount ?? ''
    const password = body.userPassword ?? ''
    const checkPassword = body.checkPassword ?? ''
    if (!account || !password || !checkPassword) return fail(40000, '参数为空')
    if (account.length < 4) return fail(40000, '用户账号过短')
    if (password.length < 8) return fail(40000, '用户密码过短')
    if (password !== checkPassword) return fail(40000, '两次输入的密码不一致')
    if (mockUsers.some((item) => item.userAccount === account)) {
      return fail(40000, '账号重复')
    }

    const now = new Date().toISOString()
    const user: MockUser = {
      id: `u${String(mockUsers.length + 1).padStart(2, '0')}`,
      userAccount: account,
      userPassword: password,
      userName: account,
      userRole: 'user',
      createTime: now,
      editTime: now,
      updateTime: now
    }
    mockUsers.push(user)
    return ok(user.id)
  }),

  http.get('*/api/user/get/login', () => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    return ok(session)
  }),

  http.post('*/api/user/me/display-name', async ({ request }) => {
    const session = getMockSession()
    const user = mockUsers.find((item) => item.id === session?.id)
    if (!user || user.userRole === 'ban') return fail(40100, '未登录')
    const body = (await request.json()) as { userName?: unknown } | null
    if (typeof body?.userName !== 'string') return fail(40000, '参数错误')
    const name = body.userName.trim()
    if (name.length > 64) return fail(40000, '昵称不能超过 64 个字符')
    user.userName = !name || name === '无名' ? user.userAccount : name
    const updated = toLoginUserVO(user)
    setMockSession(updated)
    return ok(updated)
  }),

  http.post('*/api/user/logout', () => {
    clearMockSession()
    return ok(true)
  })
]
