import { mount, flushPromises } from '@vue/test-utils'
import { vi } from 'vitest'
import { createTestingPinia } from '@pinia/testing'
import { createRouter, createMemoryHistory } from 'vue-router'
import type { Page, PictureVO } from '@/api/types'
import { pictureApi } from '@/api/pictures'
import GalleryView from './GalleryView.vue'

vi.mock('@/api/pictures', () => ({
  pictureApi: { listPage: vi.fn().mockResolvedValue({ current: 1, pageSize: 20, total: 1, records: [{
    id: 'p01', url: '/mock/pictures/p01.jpg', name: '混凝土美术馆',
    tags: ['建筑'], category: '建筑', permissionList: []
  }] }),
    searchColor: vi.fn(),
    searchImage: vi.fn(),
    colorPalette: vi.fn().mockResolvedValue([]),
    tagCategory: vi.fn()
  }
}))

function record(id: string, name: string, patch: Partial<PictureVO> = {}): PictureVO {
  return {
    id,
    url: `/mock/pictures/${id}.jpg`,
    name,
    tags: [],
    category: '素材',
    permissionList: [],
    ...patch
  }
}

function page(records: PictureVO[], total = records.length, current = 1): Page<PictureVO> {
  return { current, pageSize: 20, total, records }
}

const firstPage = page([record('p01', '混凝土美术馆', { tags: ['建筑'], category: '建筑' })])

function createGalleryRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/gallery', name: 'gallery', component: GalleryView },
      { path: '/p/:id', name: 'picture', component: { template: '<div />' } },
      { path: '/login', name: 'login', component: { template: '<div />' } }
    ]
  })
}

function testPinia() {
  return createTestingPinia({
    stubActions: false,
    initialState: {
      user: {
        user: { id: 'u1', userAccount: 'demo', userName: 'Demo', userRole: 'user' },
        initialized: true
      }
    }
  })
}

async function mountGallery(path = '/gallery') {
  const router = createGalleryRouter()
  await router.push(path)
  const wrapper = mount(GalleryView, {
    global: { plugins: [router, testPinia()] }
  })
  return { router, wrapper }
}

async function mountSettledGallery(path = '/gallery') {
  const mounted = await mountGallery(path)
  await flushPromises()
  return mounted
}

beforeEach(() => {
  vi.mocked(pictureApi.listPage).mockReset()
  vi.mocked(pictureApi.listPage).mockResolvedValue(firstPage)
  vi.mocked(pictureApi.searchColor).mockReset()
  vi.mocked(pictureApi.searchImage).mockReset()
  vi.mocked(pictureApi.colorPalette).mockReset()
  vi.mocked(pictureApi.colorPalette).mockResolvedValue([])
  vi.mocked(pictureApi.tagCategory).mockReset()
})

it('renders cards and syncs search text into the query', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [
  { path: '/gallery', name: 'gallery', component: GalleryView },
  { path: '/p/:id', name: 'picture', component: { template: '<div />' } },
  { path: '/login', name: 'login', component: { template: '<div />' } }
] })
  await router.push('/gallery')
  const wrapper = mount(GalleryView, { global: { plugins: [router, testPinia()] } })
  await flushPromises()
  expect(wrapper.text()).toContain('混凝土美术馆')
  await wrapper.get('[data-test="search"]').setValue('美术馆')
  await wrapper.get('[data-test="search"]').trigger('keyup.enter')
  await flushPromises()
  expect(router.currentRoute.value.query.q).toBe('美术馆')
})

it('restores filters and the current page from the URL', async () => {
  vi.mocked(pictureApi.listPage).mockImplementation(async (query) => {
    const current = query.current ?? 1
    return page([record(`p${current}`, `第${current}页`, { tags: ['热门'], category: '素材' })], 40, current)
  })

  const { router, wrapper } = await mountSettledGallery(
    '/gallery?q=霓虹&category=海报&tags=热门,高清&sort=ascend&page=2'
  )

  expect(vi.mocked(pictureApi.listPage)).toHaveBeenCalledTimes(1)
  expect(vi.mocked(pictureApi.listPage)).toHaveBeenCalledWith(
    expect.objectContaining({
      current: 2,
      pageSize: 20,
      searchText: '霓虹',
      category: '海报',
      tags: ['热门', '高清'],
      sortField: 'createTime',
      sortOrder: 'ascend'
    })
  )
  expect(wrapper.text()).toContain('第2页')
  expect((wrapper.get('[data-test="search"]').element as HTMLInputElement).value).toBe('霓虹')
  expect((wrapper.get('[data-test="sort"]').element as HTMLSelectElement).value).toBe('ascend')
  expect(router.currentRoute.value.query.page).toBe('2')
})

it('applies category and tag filters together and resets the page', async () => {
  vi.mocked(pictureApi.listPage).mockImplementation(async (query) => {
    const current = query.current ?? 1
    return page([record(`p${current}`, `第${current}页`, { tags: ['热门'], category: '素材' })], 40, current)
  })
  const { router, wrapper } = await mountSettledGallery('/gallery?page=2')
  expect(router.currentRoute.value.query.page).toBe('2')

  await wrapper.get('[data-test="category-chip"]').trigger('click')
  await flushPromises()
  await wrapper.get('[data-test="tag-chip"]').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.query.category).toBe('素材')
  expect(router.currentRoute.value.query.tags).toBe('热门')
  expect(router.currentRoute.value.query.page).toBeUndefined()
  expect(vi.mocked(pictureApi.listPage)).toHaveBeenLastCalledWith(
    expect.objectContaining({ current: 1, category: '素材', tags: ['热门'] })
  )
})

it('replays the previous filter state when the browser goes back', async () => {
  vi.mocked(pictureApi.listPage).mockImplementation(async (query) => {
    const searchText = query.searchText ?? ''
    return page([record('p01', searchText ? `结果-${searchText}` : '全部结果')], 1)
  })
  const { router, wrapper } = await mountSettledGallery()

  await wrapper.get('[data-test="search"]').setValue('建筑')
  await wrapper.get('[data-test="search"]').trigger('keyup.enter')
  await flushPromises()
  await wrapper.get('[data-test="search"]').setValue('海报')
  await wrapper.get('[data-test="search"]').trigger('keyup.enter')
  await flushPromises()
  expect(router.currentRoute.value.query.q).toBe('海报')

  vi.mocked(pictureApi.listPage).mockClear()
  router.go(-1)
  await flushPromises()

  expect(router.currentRoute.value.query.q).toBe('建筑')
  expect(vi.mocked(pictureApi.listPage)).toHaveBeenCalledTimes(1)
  expect(vi.mocked(pictureApi.listPage)).toHaveBeenCalledWith(
    expect.objectContaining({ current: 1, searchText: '建筑' })
  )
  expect(wrapper.text()).toContain('结果-建筑')
})

it('discards a stale response when filters change mid-flight', async () => {
  const pending: Array<(value: Page<PictureVO>) => void> = []
  vi.mocked(pictureApi.listPage).mockImplementation(
    () => new Promise<Page<PictureVO>>((resolve) => pending.push(resolve))
  )
  const { wrapper } = await mountGallery()
  expect(pending).toHaveLength(1)
  pending[0](page([record('p-initial', '初始结果')]))
  await flushPromises()
  expect(wrapper.text()).toContain('初始结果')

  await wrapper.get('[data-test="search"]').setValue('旧')
  await wrapper.get('[data-test="search"]').trigger('keyup.enter')
  await flushPromises()
  expect(pending).toHaveLength(2)

  await wrapper.get('[data-test="search"]').setValue('新')
  await wrapper.get('[data-test="search"]').trigger('keyup.enter')
  await flushPromises()
  expect(pending).toHaveLength(3)

  pending[2](page([record('p-new', '新结果')]))
  await flushPromises()
  expect(wrapper.text()).toContain('新结果')

  pending[1](page([record('p-old', '旧结果')]))
  await flushPromises()
  expect(wrapper.text()).not.toContain('旧结果')
})

it('paginates with prev/next and page numbers', async () => {
  vi.mocked(pictureApi.listPage).mockImplementation(async (query) => {
    const current = query.current ?? 1
    return page([record(`p${current}`, `第${current}页`)], 40, current)
  })
  const { router, wrapper } = await mountSettledGallery()
  expect(wrapper.text()).toContain('第1页')
  expect(wrapper.get('[data-test="gallery-count"]').text()).toContain('40')

  await wrapper.get('[data-test="gallery-next"]').trigger('click')
  await flushPromises()

  expect(wrapper.text()).toContain('第2页')
  expect(vi.mocked(pictureApi.listPage)).toHaveBeenLastCalledWith(
    expect.objectContaining({ current: 2, pageSize: 20 })
  )
  expect(router.currentRoute.value.query.page).toBe('2')

  await wrapper.get('[data-test="gallery-page-1"]').trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('第1页')
  expect(router.currentRoute.value.query.page).toBeUndefined()
})

it('shows an error when a page fails and retries the same page', async () => {
  vi.mocked(pictureApi.listPage)
    .mockResolvedValueOnce(page([record('p01', '第一张')], 40, 1))
    .mockRejectedValueOnce(new Error('翻页失败'))
    .mockResolvedValueOnce(page([record('p02', '第二张')], 40, 2))
  const { wrapper } = await mountSettledGallery()

  await wrapper.get('[data-test="gallery-next"]').trigger('click')
  await flushPromises()
  expect(wrapper.get('[role="alert"]').text()).toContain('翻页失败')

  await wrapper.get('[role="alert"] button').trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('第二张')
})

it('shows the skeleton while loading and the pager when complete', async () => {
  const pending: Array<(value: Page<PictureVO>) => void> = []
  vi.mocked(pictureApi.listPage).mockImplementation(
    () => new Promise<Page<PictureVO>>((resolve) => pending.push(resolve))
  )
  const { wrapper } = await mountGallery()
  expect(wrapper.find('.app-skeleton').exists()).toBe(true)
  expect(pending).toHaveLength(1)

  pending[0](page([record('p01', '混凝土美术馆')], 40))
  await flushPromises()

  expect(wrapper.find('.app-skeleton').exists()).toBe(false)
  expect(wrapper.get('[data-test="gallery-pager"]').text()).toContain('第 1 / 2 页')
})

it('shows the empty state when the public gallery has no pictures', async () => {
  vi.mocked(pictureApi.listPage).mockResolvedValue(page([], 0))
  const { wrapper } = await mountSettledGallery()
  expect(wrapper.get('[data-test="gallery-empty"]').text()).toContain('还没有')
})

it('shows an error with retry and recovers', async () => {
  vi.mocked(pictureApi.listPage)
    .mockRejectedValueOnce(new Error('网络异常'))
    .mockResolvedValueOnce(firstPage)
  const { wrapper } = await mountSettledGallery()
  expect(wrapper.get('[role="alert"]').text()).toContain('网络异常')

  await wrapper.get('[role="alert"] button').trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('混凝土美术馆')
})

it('searches by palette color and restores the default list when closed', async () => {
  vi.mocked(pictureApi.searchColor).mockResolvedValue([
    record('p02', '暖橙海报', { category: '海报' })
  ])
  const { router, wrapper } = await mountSettledGallery()
  expect(wrapper.text()).toContain('混凝土美术馆')

  await wrapper.get('[data-test="color-mode"]').trigger('click')
  await wrapper.get('[data-test="color-option"]').trigger('click')
  await wrapper.get('[data-test="color-search"]').trigger('click')
  await flushPromises()

  expect(pictureApi.searchColor).toHaveBeenCalledWith('#E8894A')
  expect(wrapper.get('[data-test="color-results"]').text()).toContain('暖橙海报')
  expect(router.currentRoute.value.query.q).toBeUndefined()

  await wrapper.get('[data-test="color-close"]').trigger('click')
  expect(wrapper.find('[data-test="color-panel"]').exists()).toBe(false)
  expect(wrapper.get('[data-test="gallery-grid"]').text()).toContain('混凝土美术馆')
})

it('rejects a non-image file before uploading', async () => {
  const { wrapper } = await mountSettledGallery()
  await wrapper.get('[data-test="image-mode"]').trigger('click')
  const input = wrapper.get('[data-test="image-input"]')
  const file = new File(['not an image'], 'notes.txt', { type: 'text/plain' })
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })

  await input.trigger('change')
  await flushPromises()

  expect(pictureApi.searchImage).not.toHaveBeenCalled()
  expect(wrapper.get('[data-test="image-error"]').text()).toContain('仅支持')
})

it('previews a selected image and renders similar pictures', async () => {
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(() => 'blob:preview')
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn()
  })
  vi.mocked(pictureApi.searchImage).mockResolvedValue([record('p05', '相似图片')])
  const { wrapper } = await mountSettledGallery()
  await wrapper.get('[data-test="image-mode"]').trigger('click')
  const input = wrapper.get('[data-test="image-input"]')
  const file = new File(['pixels'], 'scene.png', { type: 'image/png' })
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })

  await input.trigger('change')
  await flushPromises()

  expect(pictureApi.searchImage).toHaveBeenCalledWith(file)
  expect(wrapper.get('[data-test="image-preview"]').attributes('src')).toBe('blob:preview')
  expect(wrapper.get('[data-test="image-results"]').text()).toContain('相似图片')
})

it('searches a custom color instead of only the preset palette', async () => {
  vi.mocked(pictureApi.searchColor).mockResolvedValue([])
  const { wrapper } = await mountSettledGallery()
  await wrapper.get('[data-test="color-mode"]').trigger('click')
  const input = wrapper.get('[data-test="color-custom"]')
  await input.setValue('#3366ff')
  await wrapper.get('[data-test="color-search"]').trigger('click')
  await flushPromises()

  expect(pictureApi.searchColor).toHaveBeenCalledWith('#3366FF')
})

it('asks a guest to log in before using image search', async () => {
  const router = createGalleryRouter()
  await router.push('/gallery')
  const pinia = createTestingPinia({
    stubActions: false,
    initialState: { user: { user: null, initialized: true } }
  })
  const wrapper = mount(GalleryView, { global: { plugins: [router, pinia] } })
  await flushPromises()

  await wrapper.get('[data-test="image-mode"]').trigger('click')

  expect(wrapper.get('[data-test="image-login-required"]').text()).toContain('登录')
  expect(wrapper.find('[data-test="image-input"]').exists()).toBe(false)
})

it('only offers controlled tags when the tag dictionary loads', async () => {
  vi.mocked(pictureApi.tagCategory).mockResolvedValue({
    tagList: ['自然', '城市'],
    categoryList: ['素材']
  })
  const { wrapper } = await mountSettledGallery('/gallery')
  await flushPromises()

  const chips = wrapper.findAll('[data-test="tag-chip"]').map((chip) => chip.text())
  expect(chips).toEqual(['#自然', '#城市'])
  // 图片自带的「建筑」标签不应混进筛选行
  expect(chips).not.toContain('#建筑')
})

it('uses AI only for the AI button and switches back to keyword search', async () => {
  const { wrapper, router } = await mountSettledGallery()
  const { curationApi } = await import('@/api/curation')
  vi.spyOn(curationApi, 'search').mockResolvedValueOnce({
    prompt: '冷色建筑横图', count: 8, layout: 1,
    matches: [{ id: 'p02', name: '玻璃幕墙', imageUrl: '/mock/pictures/p02.jpg', note: '冷色建筑线条', difference: '' }],
    similar: [{ id: 'p03', name: '相似候选', imageUrl: '/mock/pictures/p03.jpg', note: '冷色', difference: '缺少建筑' }]
  })
  await wrapper.get('[data-test="search"]').setValue('冷色建筑横图')
  await wrapper.get('[data-test="ai-search"]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.ai).toBe('1')
  expect(curationApi.search).toHaveBeenCalledWith('冷色建筑横图')
  expect(wrapper.text()).toContain('玻璃幕墙')
  expect(wrapper.text()).not.toContain('相似候选')
  expect(pictureApi.listPage).toHaveBeenCalledTimes(1)
  await wrapper.get('[data-test="search"]').trigger('keyup.enter')
  await flushPromises()
  expect(router.currentRoute.value.query.ai).toBeUndefined()
  expect(pictureApi.listPage).toHaveBeenLastCalledWith(expect.objectContaining({ searchText: '冷色建筑横图' }))
  vi.mocked(curationApi.search).mockRestore()
})

it('does not report zero AI matches when the search request fails', async () => {
  const { curationApi } = await import('@/api/curation')
  const search = vi.spyOn(curationApi, 'search').mockRejectedValueOnce(new Error('AI 搜索服务暂时不可用'))
  try {
    const { wrapper } = await mountSettledGallery('/gallery?q=猫&ai=1')
    expect(wrapper.text()).toContain('AI 搜索服务暂时不可用')
    expect(wrapper.find('[data-test="gallery-count"]').exists()).toBe(false)
  } finally {
    search.mockRestore()
  }
})
