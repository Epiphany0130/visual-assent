import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { vi } from 'vitest'
import { setActivePinia } from 'pinia'
import { createTestingPinia } from '@pinia/testing'
import SpacesView from './SpacesView.vue'
import { useUserStore } from '@/stores/user'
import { spaceApi } from '@/api/spaces'
import { spaceUserApi } from '@/api/spaces'
import type { SpaceVO } from '@/api/types'

vi.mock('@/api/spaces', () => ({
  spaceApi: {
    listPage: vi.fn().mockResolvedValue({ current: 1, pageSize: 20, total: 1, records: [{
      id: 's1', spaceName: '林的工作室', spaceLevel: 1, spaceType: 0,
      maxSize: 0, maxCount: 100, totalSize: 0, totalCount: 0, userId: '1', permissionList: []
    }] }),
    listLevel: vi.fn().mockResolvedValue([{ value: 0, text: '免费版', maxCount: 100, maxSize: 104857600 }]),
    add: vi.fn().mockResolvedValue('s2')
  },
  spaceUserApi: { listMy: vi.fn().mockResolvedValue([]) }
}))

async function testRouter() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/spaces', name: 'spaces', component: { template: '<div />' } },
      { path: '/spaces/boards', name: 'curation-boards', component: { template: '<div />' } },
      { path: '/spaces/:id', name: 'space-detail', component: { template: '<div />' } }
    ]
  })
  await router.push('/spaces')
  await router.isReady()
  return router
}

beforeEach(() => {
  vi.clearAllMocks()
})

it('shows owned spaces and creates a new one', async () => {
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  const user = useUserStore()
  user.user = { id: '1', userAccount: 'demo', userName: 'Demo', userRole: 'user' }
  user.initialized = true
  const router = await testRouter()
  const wrapper = mount(SpacesView, { global: { plugins: [pinia, router] } })
  await flushPromises()
  expect(wrapper.text()).toContain('林的工作室')
  await wrapper.get('[data-test="create-space"]').trigger('click')
  await wrapper.get('[data-test="space-name"]').setValue('新空间')
  await wrapper.get('[data-test="space-level"]').setValue('0')
  await wrapper.get('[data-test="space-submit"]').trigger('submit')
  await flushPromises()
  expect(spaceApi.add).toHaveBeenCalled()
  expect(spaceApi.listPage).toHaveBeenCalledTimes(2)
})

async function mountSpaces() {
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  const user = useUserStore()
  user.user = { id: '1', userAccount: 'demo', userName: 'Demo', userRole: 'user' }
  user.initialized = true
  const router = await testRouter()
  const wrapper = mount(SpacesView, { global: { plugins: [pinia, router] } })
  await flushPromises()
  return wrapper
}

function spaceRecord(id: string, spaceName: string): SpaceVO {
  return {
    id,
    spaceName,
    spaceLevel: 0,
    spaceType: 0,
    maxSize: 0,
    maxCount: 100,
    totalSize: 0,
    totalCount: 0,
    userId: '1',
    permissionList: []
  }
}

it('shows an empty state with a create entry when the owned list is empty', async () => {
  vi.mocked(spaceApi.listPage).mockResolvedValueOnce({
    current: 1,
    pageSize: 20,
    total: 0,
    records: []
  })
  const wrapper = await mountSpaces()

  expect(wrapper.get('[data-test="spaces-empty"]').text()).toContain('还没有空间')
  expect(wrapper.find('[data-test="empty-create-space"]').exists()).toBe(true)
})

it('loads the owned list 20 items at a time', async () => {
  vi.mocked(spaceApi.listPage)
    .mockResolvedValueOnce({
      current: 1,
      pageSize: 20,
      total: 25,
      records: [spaceRecord('s1', '第一页空间')]
    })
    .mockResolvedValueOnce({
      current: 2,
      pageSize: 20,
      total: 25,
      records: [spaceRecord('s21', '第二页空间')]
    })
  const wrapper = await mountSpaces()

  expect(wrapper.text()).toContain('第一页空间')

  await wrapper.get('[data-test="spaces-next"]').trigger('click')
  await flushPromises()

  expect(spaceApi.listPage).toHaveBeenLastCalledWith(
    expect.objectContaining({ userId: '1', current: 2, pageSize: 20 })
  )
  expect(wrapper.text()).toContain('第二页空间')
  expect(wrapper.get('[data-test="spaces-next"]').attributes('disabled')).toBeDefined()
})

it('loads joined spaces with the member role and keeps the owned list', async () => {
  vi.mocked(spaceUserApi.listMy).mockResolvedValueOnce([
    {
      id: 'sm1',
      spaceId: 's2',
      userId: '1',
      spaceRole: 'editor',
      space: {
        id: 's2',
        spaceName: '团队协作空间',
        spaceLevel: 0,
        spaceType: 1,
        totalCount: 4,
        userId: '2',
        permissionList: []
      }
    }
  ])
  const wrapper = await mountSpaces()

  expect(spaceApi.listPage).toHaveBeenCalledWith(
    expect.objectContaining({ userId: '1', current: 1, pageSize: 20 })
  )

  await wrapper.get('[data-test="tab-joined"]').trigger('click')
  await flushPromises()

  expect(spaceUserApi.listMy).toHaveBeenCalledTimes(1)
  expect(wrapper.get('[data-test="joined-spaces"]').text()).toContain('团队协作空间')
  expect(wrapper.get('[data-test="space-role"]').text()).toContain('编辑者')

  await wrapper.get('[data-test="tab-owned"]').trigger('click')
  await flushPromises()

  expect(spaceApi.listPage).toHaveBeenCalledTimes(1)
  expect(wrapper.text()).toContain('林的工作室')
})

it('closes the dialog and shows a success message after creating a space', async () => {
  const wrapper = await mountSpaces()

  await wrapper.get('[data-test="create-space"]').trigger('click')
  await wrapper.get('[data-test="space-name"]').setValue('新空间')
  await wrapper.get('[data-test="space-level"]').setValue('0')
  expect(wrapper.get('[data-test="space-level-limits"]').text()).toContain('100 张')
  await wrapper.get('[data-test="space-submit"]').trigger('submit')
  await flushPromises()

  expect(spaceApi.add).toHaveBeenCalledWith({
    spaceName: '新空间',
    spaceDesc: undefined,
    spaceLevel: 0,
    spaceType: 0
  })
  expect(wrapper.find('[data-test="create-space-dialog"]').exists()).toBe(false)
  expect(wrapper.get('[data-test="space-success"]').text()).toContain('空间创建成功')
})

it('disables the submit button while the space is being saved', async () => {
  let resolveAdd!: (id: string) => void
  vi.mocked(spaceApi.add).mockImplementationOnce(
    () =>
      new Promise<string>((resolve) => {
        resolveAdd = resolve
      })
  )
  const wrapper = await mountSpaces()

  await wrapper.get('[data-test="create-space"]').trigger('click')
  await wrapper.get('[data-test="space-name"]').setValue('新空间')
  await wrapper.get('[data-test="space-level"]').setValue('0')
  await wrapper.get('[data-test="space-submit"]').trigger('submit')

  const submitButton = wrapper.get('[data-test="space-submit-button"]')
  expect(submitButton.attributes('disabled')).toBeDefined()
  expect(submitButton.text()).toContain('创建中')
  expect(wrapper.get('[data-test="space-close"]').attributes('disabled')).toBeDefined()

  resolveAdd('s2')
  await flushPromises()

  expect(wrapper.find('[data-test="create-space-dialog"]').exists()).toBe(false)
})

it('surfaces a backend error and keeps the dialog open', async () => {
  vi.mocked(spaceApi.add).mockRejectedValueOnce(new Error('空间名称过长'))
  const wrapper = await mountSpaces()

  await wrapper.get('[data-test="create-space"]').trigger('click')
  await wrapper.get('[data-test="space-name"]').setValue('新空间')
  await wrapper.get('[data-test="space-level"]').setValue('0')
  await wrapper.get('[data-test="space-submit"]').trigger('submit')
  await flushPromises()

  expect(wrapper.get('[data-test="space-form-error"]').text()).toContain('空间名称过长')
  expect(wrapper.find('[data-test="create-space-dialog"]').exists()).toBe(true)
  expect(wrapper.get('[data-test="space-submit-button"]').attributes('disabled')).toBeUndefined()
})

it('blocks submission and shows a field error when the name is missing', async () => {
  const wrapper = await mountSpaces()

  await wrapper.get('[data-test="create-space"]').trigger('click')
  await wrapper.get('[data-test="space-submit"]').trigger('submit')
  await flushPromises()

  expect(spaceApi.add).not.toHaveBeenCalled()
  expect(wrapper.get('[data-test="space-name-error"]').text()).toContain('请输入空间名称')
  expect(wrapper.find('[data-test="create-space-dialog"]').exists()).toBe(true)
})

it('surfaces a list error and recovers on retry', async () => {
  vi.mocked(spaceApi.listPage)
    .mockRejectedValueOnce(new Error('网络异常'))
    .mockResolvedValueOnce({ current: 1, pageSize: 20, total: 0, records: [] })
  const wrapper = await mountSpaces()

  expect(wrapper.get('[role="alert"]').text()).toContain('网络异常')

  await wrapper.get('[role="alert"] button').trigger('click')
  await flushPromises()

  expect(wrapper.get('[data-test="spaces-empty"]').text()).toContain('还没有空间')
})
