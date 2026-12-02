import type { Router } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'
import { routes } from './routes'

/** 创建应用路由；守卫由 main.ts 注册，测试可自行挂载 authGuard。 */
export function createAppRouter(): Router {
  return createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes,
    // 前进到新页面时从顶部开始；浏览器后退/前进恢复原来的滚动位置。
    scrollBehavior(_to, _from, savedPosition) {
      return savedPosition ?? { top: 0 }
    }
  })
}
