import type { NavigationGuard } from 'vue-router'
import { useUserStore } from '@/stores/user'

/**
 * 登录 / 管理员守卫。
 * 首次导航时先恢复会话，再按路由 meta 判断是否放行。
 */
export const authGuard: NavigationGuard = async (to) => {
  const store = useUserStore()
  if (!store.initialized) await store.fetchCurrentUser()
  if (to.meta.requiresAuth && !store.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.meta.requiresAdmin && !store.isAdmin) {
    return { name: 'forbidden' }
  }
  return true
}
