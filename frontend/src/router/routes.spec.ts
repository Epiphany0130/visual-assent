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

  it('keeps curation on a separate route from the original gallery', () => {
    const routes = createRoutes(true)
    expect(findRoute(routes, 'gallery')).toMatchObject({ path: 'gallery', meta: { title: '图库' } })
    expect(findRoute(routes, 'curation')).toMatchObject({ path: 'curation', meta: { title: '策展台' } })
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

const ADMIN_SECTIONS = [
  { name: 'admin-users', segment: 'users', title: '用户管理' },
  { name: 'admin-pictures', segment: 'pictures', title: '图片管理' },
  { name: 'admin-spaces', segment: 'spaces', title: '空间管理' },
  { name: 'admin-transfers', segment: 'transfers', title: '流转审批' },
  { name: 'admin-logs', segment: 'logs', title: '操作日志' },
  { name: 'admin-ai-logs', segment: 'ai-logs', title: '生图日志' },
  { name: 'admin-analyze', segment: 'analyze', title: '全站分析' }
] as const

describe('admin sections', () => {
  it('mounts the six sections under the admin layout', () => {
    const admin = findRoute(createRoutes(true), 'admin')
    expect(admin?.path).toBe('/admin')
    const names = admin?.children?.map((child) => child.name)
    for (const section of ADMIN_SECTIONS) {
      expect(names).toContain(section.name)
    }
  })

  it('keeps every admin section lazy and admin-only', () => {
    const routes = createRoutes(true)
    for (const section of ADMIN_SECTIONS) {
      const route = findRoute(routes, section.name)
      expect(route, section.name).toBeDefined()
      expect(route?.path).toBe(section.segment)
      expect(route?.meta?.requiresAdmin).toBe(true)
      expect(route?.meta?.title).toBe(section.title)
      // 懒加载：component 必须是动态 import 工厂，而不是已求值的组件。
      expect(typeof route?.component).toBe('function')
    }
  })
})

describe('workspace and admin routes', () => {
  it('exposes a space detail route under the workspace layout', () => {
    const route = findRoute(createRoutes(true), 'space-detail')
    expect(route?.meta?.requiresAuth).toBe(true)
    expect(route?.meta?.title).toBe('空间详情')
  })

  it('exposes the admin user center', () => {
    const route = findRoute(createRoutes(true), 'admin-users')
    expect(route?.meta?.requiresAdmin).toBe(true)
    expect(route?.meta?.title).toBe('用户管理')
  })

  it('exposes the ai generation page behind auth', () => {
    const route = findRoute(createRoutes(true), 'ai')
    expect(route?.meta?.requiresAuth).toBe(true)
    expect(route?.meta?.title).toBe('AI 生图')
  })

  it('exposes the collaborative room at /p/:id/room behind auth', () => {
    const route = findRoute(createRoutes(true), 'collab-room')
    expect(route?.path).toBe('p/:id/room')
    expect(route?.meta?.requiresAuth).toBe(true)
    expect(route?.meta?.title).toBe('协作房间')
    expect(typeof route?.component).toBe('function')
  })
})
