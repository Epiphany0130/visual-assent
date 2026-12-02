import type { LoginUserVO } from '@/api/types'

const SESSION_KEY = 'lumen-mock-session'

/** 读取 mock 登录态；无 session 或数据损坏时返回 null。 */
export function getMockSession(): LoginUserVO | null {
  const raw = localStorage.getItem(SESSION_KEY)
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    const user = parsed as Partial<LoginUserVO>
    if (typeof user.id !== 'string' || typeof user.userAccount !== 'string') return null
    return user as LoginUserVO
  } catch {
    return null
  }
}

/** 登录成功后写入 mock 登录态。 */
export function setMockSession(user: LoginUserVO): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(user))
}

/** 登出或测试清理时移除 mock 登录态。 */
export function clearMockSession(): void {
  localStorage.removeItem(SESSION_KEY)
}
