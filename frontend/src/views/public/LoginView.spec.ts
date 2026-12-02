import { mount, flushPromises } from '@vue/test-utils'
import { vi } from 'vitest'
import { createTestingPinia } from '@pinia/testing'
import { createRouter, createMemoryHistory } from 'vue-router'
import LoginView from './LoginView.vue'
import { authApi } from '@/api/auth'
import { useUserStore } from '@/stores/user'

vi.mock('@/api/auth', () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
    getLoginUser: vi.fn(),
    logout: vi.fn()
  }
}))

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: LoginView },
      { path: '/register', name: 'register', component: { template: '<div />' } },
      { path: '/spaces', name: 'spaces', component: { template: '<div />' } }
    ]
  })
}

it('logs in and redirects to the preserved path', async () => {
  vi.mocked(authApi.login).mockResolvedValue({
    id: '1',
    userAccount: 'demo',
    userName: 'Demo',
    userRole: 'user'
  })
  const router = createTestRouter()
  await router.push('/login?redirect=/spaces')
  const wrapper = mount(LoginView, {
    global: { plugins: [router, createTestingPinia({ stubActions: false })] }
  })
  await wrapper.get('[data-test="account"]').setValue('demo')
  await wrapper.get('[data-test="password"]').setValue('12345678')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(router.currentRoute.value.name).toBe('spaces')
})

it('shows the registration success message after signing up', async () => {
  const router = createTestRouter()
  await router.push('/login?account=newbie&registered=1')
  const wrapper = mount(LoginView, {
    global: { plugins: [router, createTestingPinia({ stubActions: false })] }
  })
  const banner = wrapper.get('[data-test="register-success"]')
  expect(banner.text()).toBe('注册成功，请登录')
  expect(banner.attributes('role')).toBe('status')
})

it('keeps a banned user on login with a message', async () => {
  vi.mocked(authApi.login).mockResolvedValue({
    id: 'u04',
    userAccount: 'banned',
    userName: '已封禁用户',
    userRole: 'ban'
  })
  const router = createTestRouter()
  await router.push('/login')
  const pinia = createTestingPinia({ stubActions: false })
  const wrapper = mount(LoginView, {
    global: { plugins: [router, pinia] }
  })
  await wrapper.get('[data-test="account"]').setValue('banned')
  await wrapper.get('[data-test="password"]').setValue('12345678')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(router.currentRoute.value.name).toBe('login')
  expect(wrapper.get('[data-test="banned-message"]').text()).toContain('账号已封禁')
  expect(useUserStore(pinia).isLoggedIn).toBe(false)
  expect(useUserStore(pinia).isBanned).toBe(true)
})
