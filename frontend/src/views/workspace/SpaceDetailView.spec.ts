import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { setActivePinia } from 'pinia'
import { createTestingPinia } from '@pinia/testing'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SpaceDetailView from './SpaceDetailView.vue'
import { useUserStore } from '@/stores/user'
import { spaceApi } from '@/api/spaces'
import { pictureApi } from '@/api/pictures'
import type { PictureVO, SpaceVO } from '@/api/types'

vi.mock('@/api/spaces', () => ({
  spaceApi: { getVO: vi.fn() }
}))
vi.mock('@/api/pictures', () => ({
  pictureApi: { listPage: vi.fn() }
}))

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
  permissionList: ['picture:view', 'picture:upload', 'picture:edit']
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

async function mountDetail(path = '/spaces/s01') {
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  const user = useUserStore()
  user.user = { id: 'u01', userAccount: 'demo', userName: 'Demo 创作者', userRole: 'user' }
  user.initialized = true

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/spaces', name: 'spaces', component: { template: '<div />' } },
      { path: '/spaces/:id', name: 'space-detail', component: { template: '<div />' } },
      { path: '/p/:id', name: 'picture', component: { template: '<div />' } }
    ]
  })
  await router.push(path)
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
  vi.mocked(pictureApi.listPage).mockResolvedValue({
    current: 1,
    pageSize: 20,
    total: 1,
    records: [picture]
  })
})

describe('SpaceDetailView', () => {
  it('renders the space header and its pictures', async () => {
    const wrapper = await mountDetail()

    expect(wrapper.text()).toContain('Demo 私人空间')
    expect(wrapper.text()).toContain('免费版')
    expect(wrapper.text()).toContain('1 张')
    expect(wrapper.text()).toContain('黄昏天台 · 暖调')
    expect(wrapper.get('[data-test="space-detail-picture"] a').attributes('href')).toBe('/p/p01')
  })

  it('shows an empty state when the space has no pictures', async () => {
    vi.mocked(pictureApi.listPage).mockResolvedValue({
      current: 1,
      pageSize: 20,
      total: 0,
      records: []
    })
    const wrapper = await mountDetail()

    expect(wrapper.get('[data-test="space-pictures-empty"]').text()).toContain('还没有图片')
  })

  it('surfaces a load error and recovers on retry', async () => {
    vi.mocked(spaceApi.getVO).mockRejectedValueOnce(new Error('空间加载失败'))
    const wrapper = await mountDetail()

    expect(wrapper.get('[role="alert"]').text()).toContain('空间加载失败')

    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Demo 私人空间')
  })
})
