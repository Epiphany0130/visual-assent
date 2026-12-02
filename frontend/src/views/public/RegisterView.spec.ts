import { flushPromises, mount } from '@vue/test-utils'
import { vi } from 'vitest'
import { createTestingPinia } from '@pinia/testing'
import { createMemoryHistory, createRouter } from 'vue-router'
import RegisterView from './RegisterView.vue'
import { authApi } from '@/api/auth'

vi.mock('@/api/auth', () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
    getLoginUser: vi.fn(),
    logout: vi.fn()
  }
}))

async function setup() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/register', name: 'register', component: RegisterView },
      { path: '/login', name: 'login', component: { template: '<div />' } }
    ]
  })
  await router.push('/register')
  const wrapper = mount(RegisterView, {
    global: { plugins: [router, createTestingPinia({ stubActions: false })] }
  })
  return { router, wrapper }
}

it('blocks a mismatched confirmation and shows a field error', async () => {
  const { router, wrapper } = await setup()
  await wrapper.get('[data-test="account"]').setValue('newbie')
  await wrapper.get('[data-test="password"]').setValue('12345678')
  await wrapper.get('[data-test="password-confirm"]').setValue('12345679')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(wrapper.get('[data-test="password-confirm-error"]').text()).toContain('不一致')
  expect(authApi.register).not.toHaveBeenCalled()
  expect(router.currentRoute.value.name).toBe('register')
})

it('registers and goes to login with the account', async () => {
  vi.mocked(authApi.register).mockResolvedValue('u2')
  const { router, wrapper } = await setup()
  await wrapper.get('[data-test="account"]').setValue('newbie')
  await wrapper.get('[data-test="password"]').setValue('12345678')
  await wrapper.get('[data-test="password-confirm"]').setValue('12345678')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(authApi.register).toHaveBeenCalledWith({
    userAccount: 'newbie',
    userPassword: '12345678',
    checkPassword: '12345678'
  })
  expect(router.currentRoute.value.name).toBe('login')
  expect(router.currentRoute.value.query.account).toBe('newbie')
  expect(router.currentRoute.value.query.registered).toBe('1')
})
