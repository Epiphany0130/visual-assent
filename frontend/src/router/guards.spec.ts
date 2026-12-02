import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { authGuard } from './guards'
import { useUserStore } from '@/stores/user'

const routes = [
  { path: '/', name: 'home', component: { template: '<div />' } },
  { path: '/gallery', name: 'gallery', component: { template: '<div />' } },
  { path: '/spaces', name: 'spaces', component: { template: '<div />' }, meta: { requiresAuth: true } },
  { path: '/admin', name: 'admin', component: { template: '<div />' }, meta: { requiresAdmin: true } },
  { path: '/login', name: 'login', component: { template: '<div />' } },
  { path: '/forbidden', name: 'forbidden', component: { template: '<div />' } }
]

describe('authGuard', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('redirects a guest to login with redirect', async () => {
    const store = useUserStore(); store.initialized = true; store.user = null
    const router = createRouter({ history: createMemoryHistory(), routes })
    router.beforeEach(authGuard)
    await router.push('/spaces')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/spaces')
  })

  it('redirects a banned session away from protected routes', async () => {
    const store = useUserStore()
    store.initialized = true
    store.user = { id: 'u04', userAccount: 'banned', userName: '已封禁用户', userRole: 'ban' }
    const router = createRouter({ history: createMemoryHistory(), routes })
    router.beforeEach(authGuard)
    await router.push('/spaces')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/spaces')
  })

  it('sends a non-admin to forbidden', async () => {
    const store = useUserStore()
    store.initialized = true
    store.user = { id: '1', userAccount: 'demo', userName: 'Demo', userRole: 'user' }
    const router = createRouter({ history: createMemoryHistory(), routes })
    router.beforeEach(authGuard)
    await router.push('/admin')
    expect(router.currentRoute.value.name).toBe('forbidden')
  })

  it('allows an admin into admin', async () => {
    const store = useUserStore()
    store.initialized = true
    store.user = { id: '9', userAccount: 'admin', userName: 'Admin', userRole: 'admin' }
    const router = createRouter({ history: createMemoryHistory(), routes })
    router.beforeEach(authGuard)
    await router.push('/admin')
    expect(router.currentRoute.value.name).toBe('admin')
  })
})
