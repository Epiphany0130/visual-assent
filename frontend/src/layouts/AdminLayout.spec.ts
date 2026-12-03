import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminLayout from './AdminLayout.vue'
import { pictureApi } from '@/api/pictures'
import { createRoutes } from '@/router/routes'

vi.mock('@/api/pictures', () => ({
  pictureApi: { reviewStats: vi.fn() }
}))

const Stub = { render: () => null }

const NAV = [
  { name: 'admin-users', path: '/admin/users', label: '用户管理' },
  { name: 'admin-pictures', path: '/admin/pictures', label: '图片管理' },
  { name: 'admin-spaces', path: '/admin/spaces', label: '空间管理' },
  { name: 'admin-transfers', path: '/admin/transfers', label: '流转审批' },
  { name: 'admin-logs', path: '/admin/logs', label: '操作日志' },
  { name: 'admin-ai-logs', path: '/admin/ai-logs', label: '生图日志' },
  { name: 'admin-analyze', path: '/admin/analyze', label: '全站分析' }
] as const

function findRoute(routes: RouteRecordRaw[], name: string): RouteRecordRaw | undefined {
  for (const route of routes) {
    if (route.name === name) return route
    const child = route.children ? findRoute(route.children, name) : undefined
    if (child) return child
  }
  return undefined
}

async function mountLayout() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const routes = createRoutes(true)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Stub },
      { path: '/login', name: 'login', component: Stub },
      { path: '/register', name: 'register', component: Stub },
      // 用真实路由记录里的 meta 搭建扁平路由，避免加载尚未实现的页面组件。
      ...NAV.map((item) => ({
        path: item.path,
        name: item.name,
        component: Stub,
        meta: findRoute(routes, item.name)?.meta
      }))
    ]
  })
  await router.push('/admin/pictures')
  await router.isReady()
  const wrapper = mount(AdminLayout, { global: { plugins: [pinia, router] } })
  await flushPromises()
  return { wrapper, router }
}

beforeEach(() => {
  vi.mocked(pictureApi.reviewStats).mockResolvedValue({ pendingCount: 0, aiFlaggedCount: 0 })
})

describe('AdminLayout', () => {
  it('renders the six admin sections and keeps the public entries', async () => {
    const { wrapper } = await mountLayout()

    for (const item of NAV) {
      const link = wrapper.get(`[data-test="admin-nav-${item.name.replace('admin-', '')}"]`)
      expect(link.text()).toBe(item.label)
      expect(link.attributes('href')).toBe(item.path)
    }

    expect(wrapper.get('.admin-sidebar__back').attributes('href')).toBe('/')
    expect(wrapper.find('[data-test="login"]').exists()).toBe(true)
  })

  it('marks the current section active', async () => {
    const { wrapper } = await mountLayout()

    const active = wrapper.get('[data-test="admin-nav-pictures"]')
    expect(active.classes()).toContain('router-link-active')
    expect(wrapper.get('[data-test="admin-nav-users"]').classes()).not.toContain(
      'router-link-active'
    )
  })

  it('shows a prominent review alert and sidebar badge for pending pictures', async () => {
    vi.mocked(pictureApi.reviewStats).mockResolvedValue({ pendingCount: 5, aiFlaggedCount: 2 })
    const { wrapper } = await mountLayout()

    expect(pictureApi.reviewStats).toHaveBeenCalled()
    const alert = wrapper.get('[data-test="admin-review-alert"]')
    expect(alert.text()).toContain('5')
    expect(alert.text()).toContain('2')
    expect(alert.text()).toContain('AI 标记')
    expect(wrapper.get('[data-test="admin-review-badge"]').text()).toBe('5')

    const links = alert.findAll('a')
    expect(links).toHaveLength(0)
    expect(alert.attributes('href')).toContain('reviewStatus=0')
    expect(alert.attributes('href')).toContain('aiFlagged=1')
  })

  it('shows the breadcrumb with the admin title and current page title', async () => {
    const { wrapper } = await mountLayout()

    const breadcrumb = wrapper.get('[data-test="admin-breadcrumb"]')
    expect(breadcrumb.text()).toContain('后台')
    expect(breadcrumb.text()).toContain('图片管理')
  })
})
