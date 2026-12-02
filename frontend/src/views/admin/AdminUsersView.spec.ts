import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia } from 'pinia'
import { createTestingPinia } from '@pinia/testing'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminUsersView from './AdminUsersView.vue'
import { useUserStore } from '@/stores/user'
import { userApi } from '@/api/users'
import type { UserVO } from '@/api/types'

vi.mock('@/api/users', () => ({
  userApi: {
    listPage: vi.fn(),
    update: vi.fn(),
    add: vi.fn(),
    remove: vi.fn()
  }
}))

const demo: UserVO = {
  id: 'u01',
  userAccount: 'demo',
  userName: 'Demo 创作者',
  userRole: 'user',
  userProfile: '公共图库的日常记录者'
}
const team: UserVO = {
  id: 'u02',
  userAccount: 'team',
  userName: 'Team 主理人',
  userRole: 'user',
  userProfile: '维护团队素材库'
}

async function mountView() {
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  const user = useUserStore()
  user.user = { id: 'u03', userAccount: 'admin', userName: 'LUMEN Admin', userRole: 'admin' }
  user.initialized = true
  const wrapper = mount(AdminUsersView, { global: { plugins: [pinia] } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(userApi.listPage).mockResolvedValue({
    current: 1,
    pageSize: 10,
    total: 2,
    records: [demo, team]
  })
  vi.mocked(userApi.update).mockResolvedValue(true)
  vi.mocked(userApi.add).mockResolvedValue('u05')
  vi.mocked(userApi.remove).mockResolvedValue(true)
})

describe('AdminUsersView', () => {
  it('loads users and searches by account', async () => {
    const wrapper = await mountView()

    expect(wrapper.text()).toContain('Demo 创作者')
    expect(wrapper.text()).toContain('Team 主理人')

    await wrapper.get('[data-test="user-search-account"]').setValue('demo')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(userApi.listPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ userAccount: 'demo', current: 1, pageSize: 10 })
    )
  })

  it('edits a user and refreshes the list', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="edit-user-u02"]').trigger('click')
    await wrapper.get('[data-test="user-form-name"]').setValue('Team 新名字')
    await wrapper.get('[data-test="user-form-submit"]').trigger('submit')
    await flushPromises()

    expect(userApi.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'u02', userName: 'Team 新名字' })
    )
    expect(wrapper.find('[data-test="user-form"]').exists()).toBe(false)
    expect(userApi.listPage).toHaveBeenCalledTimes(2)
  })

  it('creates a user through the form', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="create-user"]').trigger('click')
    await wrapper.get('[data-test="user-form-account"]').setValue('newuser')
    await wrapper.get('[data-test="user-form-name"]').setValue('新用户')
    await wrapper.get('[data-test="user-form-submit"]').trigger('submit')
    await flushPromises()

    expect(userApi.add).toHaveBeenCalledWith(
      expect.objectContaining({ userAccount: 'newuser', userName: '新用户' })
    )
    expect(userApi.listPage).toHaveBeenCalledTimes(2)
  })

  it('deletes a user after confirmation', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="delete-user-u02"]').trigger('click')
    await wrapper.get('[data-test="confirm"]').trigger('click')
    await flushPromises()

    expect(userApi.remove).toHaveBeenCalledWith('u02')
    expect(userApi.listPage).toHaveBeenCalledTimes(2)
  })
})
