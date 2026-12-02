import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useUserStore } from './user'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/client'

vi.mock('@/api/auth', () => ({
  authApi: {
    getLoginUser: vi.fn(),
    login: vi.fn(),
    logout: vi.fn()
  }
}))

describe('user store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('restores a valid session', async () => {
    vi.mocked(authApi.getLoginUser).mockResolvedValue({
      id: '1', userAccount: 'demo', userName: 'Demo', userRole: 'user'
    })
    const store = useUserStore()
    await store.fetchCurrentUser()
    expect(store.isLoggedIn).toBe(true)
    expect(store.initialized).toBe(true)
  })

  it('treats 40100 as a guest without an error', async () => {
    vi.mocked(authApi.getLoginUser).mockRejectedValue(new ApiError(40100, '未登录'))
    const store = useUserStore()
    await store.fetchCurrentUser()
    expect(store.isLoggedIn).toBe(false)
    expect(store.sessionError).toBeNull()
    expect(store.initialized).toBe(true)
  })

  it('keeps a retryable error on network failure', async () => {
    vi.mocked(authApi.getLoginUser).mockRejectedValue(new ApiError(-1, '网络错误'))
    const store = useUserStore()
    await store.fetchCurrentUser()
    expect(store.isLoggedIn).toBe(false)
    expect(store.sessionError).toBe('网络错误')
    expect(store.initialized).toBe(true)
  })

  it('treats a banned session as logged out', () => {
    const store = useUserStore()
    store.user = {
      id: 'u04',
      userAccount: 'banned',
      userName: '已封禁用户',
      userRole: 'ban'
    }
    expect(store.isLoggedIn).toBe(false)
    expect(store.isBanned).toBe(true)
    expect(store.isAdmin).toBe(false)
  })

  it('clears the session error when a retry starts', async () => {
    vi.mocked(authApi.getLoginUser).mockRejectedValueOnce(new ApiError(-1, '网络错误'))
    const store = useUserStore()
    await store.fetchCurrentUser()
    expect(store.sessionError).toBe('网络错误')

    let resolve!: (v: any) => void
    vi.mocked(authApi.getLoginUser).mockReturnValueOnce(new Promise((r) => { resolve = r }))
    const retry = store.fetchCurrentUser()
    // 重试开始即清空错误，界面据此隐藏提示条。
    expect(store.sessionError).toBeNull()
    resolve({ id: '1', userAccount: 'demo', userName: 'Demo', userRole: 'user' })
    await retry
    expect(store.sessionError).toBeNull()
    expect(store.isLoggedIn).toBe(true)
  })

  it('shares one in-flight session request', async () => {
    let resolve!: (v: any) => void
    vi.mocked(authApi.getLoginUser).mockReturnValue(new Promise(r => { resolve = r }))
    const store = useUserStore()
    const a = store.fetchCurrentUser()
    const b = store.fetchCurrentUser()
    resolve({ id: '1', userAccount: 'demo', userName: 'Demo', userRole: 'user' })
    await Promise.all([a, b])
    expect(authApi.getLoginUser).toHaveBeenCalledTimes(1)
  })
})
