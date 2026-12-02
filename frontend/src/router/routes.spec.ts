import { describe, expect, it } from 'vitest'
import type { RouteRecordRaw } from 'vue-router'
import { createRoutes } from './routes'

function findRoute(routes: RouteRecordRaw[], name: string): RouteRecordRaw | undefined {
  for (const route of routes) {
    if (route.name === name) return route
    const child = route.children ? findRoute(route.children, name) : undefined
    if (child) return child
  }
  return undefined
}

describe('routes', () => {
  it('keeps the gallery public in both modes', () => {
    expect(findRoute(createRoutes(true), 'gallery')?.meta?.requiresAuth).toBeUndefined()
    expect(findRoute(createRoutes(false), 'gallery')?.meta?.requiresAuth).toBeUndefined()
  })

  it('keeps picture detail public in mock mode', () => {
    const picture = findRoute(createRoutes(true), 'picture')
    expect(picture?.meta?.requiresAuth).toBe(false)
    expect(picture?.meta?.title).toBe('图片详情')
  })

  it('requires a session for picture detail in real mode', () => {
    // 真实 get/vo 与日志接口要求会话，40100 会触发全局登录跳转。
    const picture = findRoute(createRoutes(false), 'picture')
    expect(picture?.meta?.requiresAuth).toBe(true)
    expect(picture?.meta?.title).toBe('图片详情')
  })
})
