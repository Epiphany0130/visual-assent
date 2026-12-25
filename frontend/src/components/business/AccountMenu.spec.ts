import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import AccountMenu from './AccountMenu.vue'
import { authApi } from '@/api/auth'
import { useUserStore } from '@/stores/user'
import type { LoginUserVO } from '@/api/types'

const Stub = { render: () => null }

const guest: LoginUserVO | null = null
const member: LoginUserVO = { id: '1', userAccount: 'demo', userName: 'Demo', userRole: 'user' }
const admin: LoginUserVO = { id: '9', userAccount: 'admin', userName: 'Admin', userRole: 'admin' }
const banned: LoginUserVO = {
  id: 'u04',
  userAccount: 'banned',
  userName: '已封禁用户',
  userRole: 'ban'
}

async function setup(user: LoginUserVO | null) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useUserStore()
  store.initialized = true
  store.user = user
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Stub },
      { path: '/gallery', name: 'gallery', component: Stub },
      { path: '/spaces', name: 'spaces', component: Stub },
      { path: '/credits', name: 'credits', component: Stub },
      { path: '/admin', name: 'admin', component: Stub },
      { path: '/login', name: 'login', component: Stub },
      { path: '/register', name: 'register', component: Stub }
    ]
  })
  await router.push('/gallery')
  await router.isReady()
  const wrapper = mount(AccountMenu, { global: { plugins: [pinia, router] } })
  return { wrapper, router, store }
}

describe('AccountMenu', () => {
  it('offers login and registration to a guest', async () => {
    const { wrapper } = await setup(guest)
    expect(wrapper.get('[data-test="login"]').text()).toBe('登录')
    expect(wrapper.get('[data-test="login"]').attributes('href')).toBe('/login')
    expect(wrapper.get('[data-test="register"]').text()).toBe('注册')
    expect(wrapper.get('[data-test="register"]').attributes('href')).toBe('/register')
    expect(wrapper.text()).not.toContain('我的空间')
    expect(wrapper.find('[data-test="account-trigger"]').exists()).toBe(false)
  })

  it('shows the nickname, workspace and logout to a member', async () => {
    const { wrapper } = await setup(member)
    const trigger = wrapper.get('[data-test="account-trigger"]')
    expect(trigger.text()).toContain('Demo')
    expect(trigger.attributes('aria-label')).toBe('账户菜单：Demo')
    expect(wrapper.get('[data-test="account-avatar-fallback"]').text()).toBe('D')
    await trigger.trigger('click')
    expect(wrapper.get('[data-test="spaces"]').text()).toBe('我的空间')
    expect(wrapper.get('[data-test="spaces"]').attributes('href')).toBe('/spaces')
    expect(wrapper.get('[data-test="credits"]').attributes('href')).toBe('/credits')
    expect(wrapper.get('[data-test="logout"]').text()).toBe('登出')
    expect(wrapper.find('[data-test="admin"]').exists()).toBe(false)
  })

  it('shows the login account for a legacy nickname and updates it after saving', async () => {
    const save = vi.spyOn(authApi, 'updateDisplayName')
      .mockResolvedValue({ ...member, userName: '新的昵称' })
    const { wrapper } = await setup({ ...member, userName: '无名' })
    const trigger = wrapper.get('[data-test="account-trigger"]')
    expect(trigger.attributes('aria-label')).toBe('账户菜单：demo')

    await trigger.trigger('click')
    await wrapper.get('[data-test="edit-display-name"]').trigger('click')
    await wrapper.get('[data-test="display-name-input"]').setValue(' 新的昵称 ')
    await wrapper.get('[data-test="display-name-form"]').trigger('submit')
    await flushPromises()

    expect(save).toHaveBeenCalledWith('新的昵称')
    expect(trigger.attributes('aria-label')).toBe('账户菜单：新的昵称')
    save.mockRestore()
    wrapper.unmount()
  })

  it('shows the admin entry only to an admin', async () => {
    const { wrapper } = await setup(admin)
    await wrapper.get('[data-test="account-trigger"]').trigger('click')
    expect(wrapper.get('[data-test="admin"]').text()).toBe('后台')
    expect(wrapper.get('[data-test="admin"]').attributes('href')).toBe('/admin')
  })

  it('shows a banned state without workspace or admin entries', async () => {
    const { wrapper } = await setup(banned)
    const trigger = wrapper.get('[data-test="account-trigger"]')
    expect(trigger.text()).toContain('账号已封禁')
    expect(trigger.attributes('aria-label')).toBe('账户菜单：账号已封禁')

    await trigger.trigger('click')
    expect(wrapper.get('[data-test="banned-notice"]').text()).toContain('已被封禁')
    expect(wrapper.find('[data-test="spaces"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="admin"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="logout"]').text()).toBe('登出')
  })

  it('closes on outside pointerdown and Escape', async () => {
    const { wrapper } = await setup(member)
    const trigger = wrapper.get('[data-test="account-trigger"]')

    await trigger.trigger('click')
    expect(wrapper.find('[data-test="spaces"]').exists()).toBe(true)
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(wrapper.find('[data-test="spaces"]').exists()).toBe(false)

    await trigger.trigger('click')
    expect(wrapper.find('[data-test="spaces"]').exists()).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(wrapper.find('[data-test="spaces"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('closes on route change', async () => {
    const { wrapper, router } = await setup(member)
    await wrapper.get('[data-test="account-trigger"]').trigger('click')
    expect(wrapper.find('[data-test="spaces"]').exists()).toBe(true)

    await router.push('/spaces')
    await flushPromises()
    expect(wrapper.find('[data-test="spaces"]').exists()).toBe(false)
  })

  it('asks for confirmation before logging out', async () => {
    const { wrapper, router, store } = await setup(member)
    const logout = vi.spyOn(store, 'logout').mockResolvedValue()
    await wrapper.get('[data-test="account-trigger"]').trigger('click')
    await wrapper.get('[data-test="logout"]').trigger('click')

    expect(logout).not.toHaveBeenCalled()
    expect(wrapper.get('[role="dialog"]').attributes('aria-label')).toBe('退出登录')

    await wrapper.get('[data-test="confirm"]').trigger('click')
    await flushPromises()

    expect(logout).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(router.currentRoute.value.name).toBe('home')
  })
})
