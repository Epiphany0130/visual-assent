import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setActivePinia } from 'pinia'
import { createTestingPinia } from '@pinia/testing'
import SpaceDetailView from './SpaceDetailView.vue'
import { useUserStore } from '@/stores/user'
import SpaceUploadTab from '@/components/workspace/SpaceUploadTab.vue'
import { spaceApi, spaceUserApi } from '@/api/spaces'
import { userApi } from '@/api/users'
import { pictureApi } from '@/api/pictures'
import { analyzeApi } from '@/api/analyze'
import type { PictureVO, SpaceUserVO, SpaceVO } from '@/api/types'

vi.mock('@/api/spaces', () => ({
  spaceApi: { getVO: vi.fn(), update: vi.fn(), remove: vi.fn() },
  spaceUserApi: {
    list: vi.fn(),
    add: vi.fn(),
    edit: vi.fn(),
    remove: vi.fn()
  }
}))
vi.mock('@/api/analyze', () => ({
  analyzeApi: {
    usage: vi.fn(),
    category: vi.fn(),
    tag: vi.fn(),
    size: vi.fn(),
    user: vi.fn()
  }
}))
vi.mock('@/utils/charts', () => ({
  createChart: vi.fn(() => ({ setOption: vi.fn(), dispose: vi.fn() })),
  disposeChart: vi.fn()
}))
vi.mock('@/api/users', () => ({
  userApi: { search: vi.fn() }
}))
vi.mock('@/api/pictures', () => ({
  pictureApi: {
    listPage: vi.fn(),
    remove: vi.fn(),
    tagCategory: vi.fn()
  }
}))

const OWNER_PERMISSIONS = [
  'picture:view',
  'picture:upload',
  'picture:edit',
  'picture:delete',
  'picture:transfer',
  'spaceUser:manage'
]
const EDITOR_PERMISSIONS = ['picture:view', 'picture:upload', 'picture:edit', 'picture:delete']
const VIEWER_PERMISSIONS = ['picture:view']

const space: SpaceVO = {
  id: 's01',
  spaceName: 'Demo 私人空间',
  spaceDesc: 'Demo 的私人灵感与草稿。',
  spaceLevel: 0,
  spaceType: 0,
  maxSize: 104_857_600,
  maxCount: 100,
  totalSize: 420_000,
  totalCount: 1,
  userId: 'u01',
  user: { id: 'u01', userAccount: 'demo', userName: 'Demo 创作者' },
  permissionList: OWNER_PERMISSIONS
}

const picture: PictureVO = {
  id: 'p01',
  url: '/mock/pictures/p01.jpg',
  name: '黄昏天台 · 暖调',
  category: '建筑',
  tags: ['暖橙'],
  picSize: 420_000,
  spaceId: 's01'
}

const member: SpaceUserVO = {
  id: 'sm01',
  spaceId: 's01',
  userId: 'u01',
  spaceRole: 'admin',
  createTime: '2026-01-02T09:00:00.000Z',
  user: { id: 'u01', userAccount: 'demo', userName: 'Demo 创作者' }
}

async function mountDetail(
  permissionList: string[] = OWNER_PERMISSIONS,
  overrides: Partial<SpaceVO> = {},
  signedIn = true
) {
  vi.mocked(spaceApi.getVO).mockResolvedValue({ ...space, ...overrides, permissionList })
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  const user = useUserStore()
  if (signedIn) {
    user.user = { id: 'u01', userAccount: 'demo', userName: 'Demo 创作者', userRole: 'user' }
    user.initialized = true
  }

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/spaces', name: 'spaces', component: { template: '<div />' } },
      { path: '/spaces/:id', name: 'space-detail', component: { template: '<div />' } },
      { path: '/p/:id', name: 'picture', component: { template: '<div />' } }
    ]
  })
  await router.push('/spaces/s01')
  await router.isReady()

  const wrapper = mount(SpaceDetailView, {
    global: { plugins: [pinia, router] }
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(spaceApi.getVO).mockResolvedValue(space)
  vi.mocked(spaceApi.update).mockResolvedValue(true)
  vi.mocked(spaceApi.remove).mockResolvedValue(true)
  vi.mocked(pictureApi.listPage).mockResolvedValue({
    current: 1,
    pageSize: 20,
    total: 1,
    records: [picture]
  })
  vi.mocked(pictureApi.remove).mockResolvedValue(true)
  vi.mocked(pictureApi.tagCategory).mockResolvedValue({
    tagList: ['暖橙'],
    categoryList: ['建筑']
  })
  vi.mocked(spaceUserApi.list).mockResolvedValue([member])
  vi.mocked(spaceUserApi.add).mockResolvedValue('sm01')
  vi.mocked(spaceUserApi.edit).mockResolvedValue(true)
  vi.mocked(spaceUserApi.remove).mockResolvedValue(true)
  vi.mocked(userApi.search).mockResolvedValue([])
  vi.mocked(analyzeApi.usage).mockResolvedValue({
    usedSize: 420_000,
    maxSize: 104_857_600,
    sizeUsageRatio: 0.004,
    usedCount: 1,
    maxCount: 100,
    countUsageRatio: 0.01
  })
  vi.mocked(analyzeApi.category).mockResolvedValue([
    { category: '建筑', count: 1, totalSize: 420_000 }
  ])
  vi.mocked(analyzeApi.tag).mockResolvedValue([{ tag: '暖橙', count: 1 }])
  vi.mocked(analyzeApi.size).mockResolvedValue([{ sizeRange: '0-1MB', count: 1 }])
  vi.mocked(analyzeApi.user).mockResolvedValue([{ period: '2026-01-01', count: 1 }])
})

describe('SpaceDetailView', () => {
  it('renders the space header and the first pictures tab', async () => {
    const wrapper = await mountDetail()

    expect(wrapper.text()).toContain('Demo 私人空间')
    expect(wrapper.text()).toContain('免费版')
    expect(wrapper.text()).toContain('Demo 创作者')
    expect(wrapper.text()).toContain('黄昏天台 · 暖调')
    expect(wrapper.get('[data-test="space-tab-pictures"]').attributes('aria-selected')).toBe('true')
  })

  it('shows every tab to an owner', async () => {
    const wrapper = await mountDetail(OWNER_PERMISSIONS)

    for (const key of ['pictures', 'upload', 'members', 'analysis']) {
      expect(wrapper.find(`[data-test="space-tab-${key}"]`).exists()).toBe(true)
    }
  })

  it('hides the members tab for an editor who cannot manage members', async () => {
    const wrapper = await mountDetail(EDITOR_PERMISSIONS)

    expect(wrapper.find('[data-test="space-tab-pictures"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="space-tab-upload"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="space-tab-analysis"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="space-tab-members"]').exists()).toBe(false)
  })

  it('hides upload, members and delete actions for a viewer', async () => {
    const wrapper = await mountDetail(VIEWER_PERMISSIONS)

    expect(wrapper.find('[data-test="space-tab-pictures"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="space-tab-analysis"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="space-tab-upload"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="space-tab-members"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="picture-delete"]').exists()).toBe(false)
  })

  it('shows a forbidden state when the space lacks picture:view', async () => {
    const wrapper = await mountDetail(['picture:upload'])

    expect(wrapper.get('[data-test="space-pictures-forbidden"]').text()).toContain('没有查看权限')
    expect(wrapper.find('[data-test="space-tab-pictures"]').exists()).toBe(false)
  })

  it('renders the members tab for an owner', async () => {
    const wrapper = await mountDetail(OWNER_PERMISSIONS)

    await wrapper.get('[data-test="space-tab-members"]').trigger('click')
    await flushPromises()

    expect(spaceUserApi.list).toHaveBeenCalledWith('s01')
    expect(wrapper.get('[data-test="space-members"]').text()).toContain('demo')
    expect(wrapper.find('[data-test="space-tab-placeholder"]').exists()).toBe(false)
  })

  it('renders the analysis tab with five data blocks', async () => {
    const wrapper = await mountDetail(OWNER_PERMISSIONS)

    await wrapper.get('[data-test="space-tab-analysis"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-test="space-analysis"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-test="chart-title"]')).toHaveLength(5)
    expect(analyzeApi.usage).toHaveBeenCalledWith({ spaceId: 's01' })
    expect(wrapper.find('[data-test="space-tab-placeholder"]').exists()).toBe(false)
  })

  it('renders the upload tab instead of a placeholder and reloads the space after upload', async () => {
    const wrapper = await mountDetail(OWNER_PERMISSIONS)

    await wrapper.get('[data-test="space-tab-upload"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="space-tab-placeholder"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="upload-input"]').exists()).toBe(true)

    wrapper.findComponent(SpaceUploadTab).vm.$emit('uploaded')
    await flushPromises()

    expect(spaceApi.getVO).toHaveBeenCalledTimes(2)
  })

  it('surfaces a space load error and recovers on retry', async () => {
    vi.mocked(spaceApi.getVO).mockRejectedValueOnce(new Error('空间加载失败'))
    const wrapper = await mountDetail()

    expect(wrapper.get('[role="alert"]').text()).toContain('空间加载失败')

    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Demo 私人空间')
  })

  it('shows edit and delete actions to the space owner', async () => {
    const wrapper = await mountDetail(OWNER_PERMISSIONS)

    expect(wrapper.find('[data-test="space-edit"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="space-delete"]').exists()).toBe(true)
  })

  it('shows edit and delete actions to an admin who can manage the space', async () => {
    const wrapper = await mountDetail(OWNER_PERMISSIONS, { userId: 'u02' })

    expect(wrapper.find('[data-test="space-edit"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="space-delete"]').exists()).toBe(true)
  })

  it('hides edit and delete actions from a non-owner member', async () => {
    const wrapper = await mountDetail(EDITOR_PERMISSIONS, { userId: 'u02' })

    expect(wrapper.find('[data-test="space-edit"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="space-delete"]').exists()).toBe(false)
  })

  it('hides edit and delete actions when no session and no space owner are known', async () => {
    const wrapper = await mountDetail(VIEWER_PERMISSIONS, { userId: undefined }, false)

    expect(useUserStore().user).toBeNull()
    expect(wrapper.find('[data-test="space-edit"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="space-delete"]').exists()).toBe(false)
  })

  it('confirms the cascade deletion and returns to the space list', async () => {
    const wrapper = await mountDetail(OWNER_PERMISSIONS)

    await wrapper.get('[data-test="space-delete"]').trigger('click')
    await flushPromises()

    const dialog = wrapper.get('[role="dialog"]')
    expect(dialog.text()).toContain('删除空间')
    expect(dialog.text()).toContain('空间内所有图片将一并删除，且不可恢复')

    await wrapper.get('[data-test="confirm"]').trigger('click')
    await flushPromises()

    expect(spaceApi.remove).toHaveBeenCalledWith('s01')
    expect(wrapper.vm.$router.currentRoute.value.name).toBe('spaces')
  })

  it('opens the edit dialog prefilled and refreshes the header after saving', async () => {
    const wrapper = await mountDetail(OWNER_PERMISSIONS)

    await wrapper.get('[data-test="space-edit"]').trigger('click')
    await flushPromises()

    const name = wrapper.get('[data-test="space-edit-name"]').element as HTMLInputElement
    expect(name.value).toBe('Demo 私人空间')

    vi.mocked(spaceApi.getVO).mockResolvedValue({ ...space, spaceName: '改名后的空间' })
    await wrapper.get('[data-test="space-edit-name"]').setValue('改名后的空间')
    await wrapper.get('[data-test="space-edit-form"]').trigger('submit')
    await flushPromises()

    expect(spaceApi.update).toHaveBeenCalledWith({
      id: 's01',
      spaceName: '改名后的空间',
      spaceDesc: 'Demo 的私人灵感与草稿。'
    })
    expect(wrapper.find('[data-test="space-edit-dialog"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('改名后的空间')
    expect(wrapper.get('[data-test="space-tab-pictures"]').attributes('aria-selected')).toBe('true')
  })
})

describe('SpaceDetailView upload draft retention', () => {
  it('keeps upload drafts when switching to the pictures tab and back', async () => {
    const wrapper = await mountDetail(OWNER_PERMISSIONS)

    await wrapper.get('[data-test="space-tab-upload"]').trigger('click')
    await flushPromises()

    await wrapper.get('[data-test="upload-url-toggle"]').trigger('click')
    await wrapper.get('[data-test="upload-url"]').setValue('https://cdn.example.com/keep.jpg')
    await wrapper.get('[data-test="space-tab-pictures"]').trigger('click')
    await flushPromises()

    expect(wrapper.findComponent(SpaceUploadTab).attributes('style')).toContain('display: none')

    await wrapper.get('[data-test="space-tab-upload"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-test="upload-url"]').isVisible()).toBe(true)
    expect(
      (wrapper.get('[data-test="upload-url"]').element as HTMLInputElement).value
    ).toBe('https://cdn.example.com/keep.jpg')
  })
})
