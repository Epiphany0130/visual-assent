import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/client'
import type { LoginRequest, LoginUserVO } from '@/api/types'

/** 模块级单飞：并发调用共享同一次会话恢复请求。 */
let pending: Promise<void> | null = null

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return '会话加载失败'
}

export const useUserStore = defineStore('user', () => {
  const user = ref<LoginUserVO | null>(null)
  const initialized = ref(false)
  const sessionError = ref<string | null>(null)
  const loading = ref(false)

  // 封禁账号即使有会话也不视为已登录：路由守卫与所有登录态入口都以它为准。
  const isBanned = computed(() => user.value?.userRole === 'ban')
  const isLoggedIn = computed(() => user.value !== null && !isBanned.value)
  const isAdmin = computed(() => user.value?.userRole === 'admin')

  /** 清空本地会话，`initialized` 保持 true：已确认当前是访客。 */
  function clear(): void {
    user.value = null
    sessionError.value = null
    initialized.value = true
  }

  async function loadCurrentUser(): Promise<void> {
    loading.value = true
    sessionError.value = null
    try {
      user.value = await authApi.getLoginUser()
    } catch (error) {
      user.value = null
      // 40100 表示没有有效会话，属于正常游客状态；其他错误留给页面提示重试。
      if (!(error instanceof ApiError && error.code === 40100)) {
        sessionError.value = toErrorMessage(error)
      }
    } finally {
      loading.value = false
      initialized.value = true
    }
  }

  /** 会话恢复：单飞，无论成功失败都在结束时置 `initialized = true`。 */
  function fetchCurrentUser(): Promise<void> {
    if (!pending) {
      pending = loadCurrentUser().finally(() => {
        pending = null
      })
    }
    return pending
  }

  async function login(payload: LoginRequest): Promise<LoginUserVO> {
    const session = await authApi.login(payload)
    user.value = session
    sessionError.value = null
    initialized.value = true
    return session
  }

  async function updateDisplayName(userName: string): Promise<void> {
    const updated = await authApi.updateDisplayName(userName)
    if (user.value?.id === updated.id) user.value = updated
  }

  async function logout(): Promise<void> {
    await authApi.logout()
    clear()
  }

  return {
    user,
    initialized,
    sessionError,
    loading,
    isLoggedIn,
    isBanned,
    isAdmin,
    fetchCurrentUser,
    login,
    updateDisplayName,
    logout,
    clear
  }
})
