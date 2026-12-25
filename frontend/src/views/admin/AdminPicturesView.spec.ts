import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminPicturesView from './AdminPicturesView.vue'
import { pictureApi } from '@/api/pictures'
import type { PictureVO } from '@/api/types'

vi.mock('@/api/pictures', () => ({
  pictureApi: {
    listPage: vi.fn(),
    adminListPage: vi.fn(),
    getVO: vi.fn(),
    remove: vi.fn(),
    update: vi.fn(),
    upload: vi.fn(),
    uploadByUrl: vi.fn(),
    review: vi.fn(),
    batchReview: vi.fn(),
    batchFetch: vi.fn()
  }
}))

const pending: PictureVO = {
  id: 'p06',
  url: '/mock/pictures/p06.jpg',
  name: '黄昏天台 · 暖调',
  introduction: '待审核的暖橙场景',
  tags: ['创意', '高清'],
  category: '海报',
  picSize: 420_000,
  picWidth: 1600,
  picHeight: 1000,
  dominantColor: '暖橙',
  userId: 'u01',
  reviewStatus: 0,
  reviewMessage: 'AI 审核标记：疑似包含政治敏感内容（politics）',
  user: {
    id: 'u01',
    userAccount: 'demo',
    userName: 'Demo 创作者'
  }
}

const approved: PictureVO = {
  id: 'p02',
  url: '/mock/pictures/p02.jpg',
  name: '雨后街角 · 青柠',
  introduction: '已经通过的青柠场景',
  tags: ['生活'],
  category: '表情包',
  picSize: 500_000,
  picWidth: 1440,
  picHeight: 1080,
  dominantColor: '青柠',
  userId: 'u02',
  spaceId: 's01',
  reviewStatus: 1,
  user: {
    id: 'u02',
    userAccount: 'team',
    userName: 'Team 主理人'
  }
}

async function mountView(query = '') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/admin/pictures', name: 'admin-pictures', component: { template: '<div />' } }
    ]
  })
  await router.push(`/admin/pictures${query}`)
  await router.isReady()
  const wrapper = mount(AdminPicturesView, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(pictureApi.adminListPage).mockResolvedValue({
    current: 1,
    pageSize: 10,
    total: 2,
    records: [pending, approved]
  })
  vi.mocked(pictureApi.remove).mockResolvedValue(true)
  vi.mocked(pictureApi.update).mockResolvedValue(true)
  vi.mocked(pictureApi.review).mockResolvedValue(true)
  vi.mocked(pictureApi.batchReview).mockResolvedValue(1)
  vi.mocked(pictureApi.batchFetch).mockResolvedValue(5)
})

describe('AdminPicturesView', () => {
  it('uploads a local file to the public gallery and refreshes the list', async () => {
    vi.mocked(pictureApi.upload).mockResolvedValue({ ...pending, name: '公共素材', reviewStatus: 1 })
    const wrapper = await mountView()
    const file = new File(['image'], '公共素材.png', { type: 'image/png' })

    await wrapper.get('[data-test="open-public-upload"]').trigger('click')
    const input = wrapper.get('[data-test="upload-input"]')
    Object.defineProperty(input.element, 'files', { value: [file] })
    await input.trigger('change')
    await flushPromises()

    expect(pictureApi.upload).toHaveBeenCalledWith(file, { picName: '公共素材' })
    expect(pictureApi.adminListPage).toHaveBeenCalledTimes(2)
  })

  it('uploads a URL to the public gallery and refreshes the list', async () => {
    vi.mocked(pictureApi.uploadByUrl).mockResolvedValue({ ...pending, reviewStatus: 1 })
    const wrapper = await mountView()
    const fileUrl = 'https://example.com/picture.jpg'

    await wrapper.get('[data-test="open-public-upload"]').trigger('click')
    await wrapper.get('[data-test="upload-url-toggle"]').trigger('click')
    await wrapper.get('[data-test="upload-url"]').setValue(fileUrl)
    await wrapper.get('[data-test="upload-url-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.uploadByUrl).toHaveBeenCalledWith({ fileUrl })
    expect(pictureApi.adminListPage).toHaveBeenCalledTimes(2)
  })

  it('loads pictures and passes id/name/user/status filters to the api', async () => {
    const wrapper = await mountView()

    expect(wrapper.text()).toContain('黄昏天台 · 暖调')
    expect(wrapper.text()).toContain('雨后街角 · 青柠')
    expect(pictureApi.adminListPage).toHaveBeenCalledWith(
      expect.objectContaining({ current: 1, pageSize: 10 })
    )

    await wrapper.get('[data-test="picture-search-id"]').setValue('p06')
    await wrapper.get('[data-test="picture-search-name"]').setValue('天台')
    await wrapper.get('[data-test="picture-search-user"]').setValue('u01')
    await wrapper.get('[data-test="picture-review-filter"]').setValue('0')
    await wrapper.get('[data-test="picture-filter-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.adminListPage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: 'p06',
        name: '天台',
        userId: 'u01',
        reviewStatus: 0,
        current: 1,
        pageSize: 10
      })
    )
  })

  it('shows AI flags and can filter to pictures marked by AI review', async () => {
    const wrapper = await mountView()

    expect(wrapper.get('[data-test="picture-ai-flag-p06"]').text()).toContain('AI 标记')
    expect(wrapper.get('[data-test="picture-row-p06"]').text()).toContain('AI 审核标记')

    await wrapper.get('[data-test="picture-ai-filter"]').setValue(true)
    await wrapper.get('[data-test="picture-filter-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.adminListPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ aiFlagged: true, current: 1 })
    )
  })

  it('applies review filters from the admin alert query', async () => {
    const wrapper = await mountView('?reviewStatus=0&aiFlagged=1')

    expect(pictureApi.adminListPage).toHaveBeenCalledWith(
      expect.objectContaining({ reviewStatus: 0, aiFlagged: true })
    )
    expect(
      (wrapper.get('[data-test="picture-ai-filter"]').element as HTMLInputElement).checked
    ).toBe(true)
  })

  it('splits comma separated tags and passes category, space and search text', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="picture-search-category"]').setValue('海报')
    await wrapper.get('[data-test="picture-search-tags"]').setValue('创意, 高清')
    await wrapper.get('[data-test="picture-search-space"]').setValue('s01')
    await wrapper.get('[data-test="picture-search-text"]').setValue('暖橙')
    await wrapper.get('[data-test="picture-filter-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.adminListPage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        category: '海报',
        tags: ['创意', '高清'],
        spaceId: 's01',
        searchText: '暖橙'
      })
    )
  })

  it('reapplies filters when the admin alert query changes while mounted', async () => {
    const wrapper = await mountView()

    await wrapper.vm.$router.push('/admin/pictures?reviewStatus=0&aiFlagged=1')
    await flushPromises()

    expect(pictureApi.adminListPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ reviewStatus: 0, aiFlagged: true, current: 1 })
    )
  })

  it('approves a picture and updates the row status', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="review-picture-p06"]').trigger('click')
    await wrapper.get('[data-test="picture-review-status"]').setValue('1')
    await wrapper.get('[data-test="picture-review-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.review).toHaveBeenCalledWith({
      id: 'p06',
      reviewStatus: 1,
      reviewMessage: undefined
    })
    expect(wrapper.get('[data-test="picture-row-p06"]').text()).toContain('已通过')
    expect(wrapper.find('[data-test="picture-review-form"]').exists()).toBe(false)
  })

  it('requires a message before rejecting a picture', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="review-picture-p06"]').trigger('click')
    await wrapper.get('[data-test="picture-review-status"]').setValue('2')
    await wrapper.get('[data-test="picture-review-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.review).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="picture-review-error"]').text()).toContain('拒绝')

    await wrapper.get('[data-test="picture-review-message"]').setValue('包含违规内容')
    await wrapper.get('[data-test="picture-review-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.review).toHaveBeenCalledWith({
      id: 'p06',
      reviewStatus: 2,
      reviewMessage: '包含违规内容'
    })
  })

  it('batch approves the selected pictures', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="picture-select-p06"]').setValue(true)
    expect(wrapper.get('[data-test="picture-batch-bar"]').text()).toContain('已选 1 张')

    await wrapper.get('[data-test="batch-approve"]').trigger('click')
    await wrapper.get('[data-test="batch-review-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.batchReview).toHaveBeenCalledWith({
      ids: ['p06'],
      reviewStatus: 1,
      reviewMessage: undefined
    })
    expect(wrapper.get('[data-test="picture-success"]').text()).toContain('批量通过 1 张')
    expect(wrapper.find('[data-test="picture-batch-bar"]').exists()).toBe(false)
  })

  it('requires a message before batch rejecting pictures', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="picture-select-p06"]').setValue(true)
    await wrapper.get('[data-test="batch-reject"]').trigger('click')
    await wrapper.get('[data-test="batch-review-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.batchReview).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="batch-review-error"]').text()).toContain('批量拒绝')

    await wrapper.get('[data-test="batch-review-message"]').setValue('包含违规内容')
    await wrapper.get('[data-test="batch-review-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.batchReview).toHaveBeenCalledWith({
      ids: ['p06'],
      reviewStatus: 2,
      reviewMessage: '包含违规内容'
    })
  })

  it('selects and clears all pictures on the current page', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="picture-select-all"]').setValue(true)
    expect(wrapper.get('[data-test="picture-batch-bar"]').text()).toContain('已选 2 张')

    await wrapper.get('[data-test="picture-select-all"]').setValue(false)
    expect(wrapper.find('[data-test="picture-batch-bar"]').exists()).toBe(false)
  })

  it('batch fetches pictures, reports the count and refreshes the list', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="open-batch-fetch"]').trigger('click')
    await wrapper.get('[data-test="batch-search-text"]').setValue('城市夜景')
    await wrapper.get('[data-test="batch-count"]').setValue('5')
    await wrapper.get('[data-test="batch-name-prefix"]').setValue('城市')
    await wrapper.get('[data-test="batch-space-id"]').setValue('s01')
    await wrapper.get('[data-test="batch-fetch-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.batchFetch).toHaveBeenCalledWith({
      searchText: '城市夜景',
      count: 5,
      namePrefix: '城市',
      spaceId: 's01'
    })
    expect(wrapper.get('[data-test="picture-success"]').text()).toContain('本次抓取 5 张')
    expect(wrapper.find('[data-test="batch-fetch-form"]').exists()).toBe(false)
    expect(pictureApi.adminListPage).toHaveBeenCalledTimes(2)
  })

  it('deletes a picture only after confirmation', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="delete-picture-p06"]').trigger('click')
    expect(pictureApi.remove).not.toHaveBeenCalled()

    await wrapper.get('[data-test="confirm"]').trigger('click')
    await flushPromises()

    expect(pictureApi.remove).toHaveBeenCalledWith('p06')
    expect(pictureApi.adminListPage).toHaveBeenCalledTimes(2)
  })

  it('opens a detail drawer with picture metadata', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="detail-picture-p06"]').trigger('click')

    const drawer = wrapper.get('[data-test="picture-drawer"]')
    expect(drawer.text()).toContain('待审核的暖橙场景')
    expect(drawer.text()).toContain('暖橙')
    expect(drawer.text()).toContain('Demo 创作者')
    expect(drawer.text()).toContain('创意')
    expect(drawer.text()).toContain('1600')
    expect(drawer.find('img').attributes('src')).toBe('/mock/pictures/p06.jpg')
  })

  it('edits picture metadata through the edit form', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="edit-picture-p06"]').trigger('click')
    await wrapper.get('[data-test="picture-edit-name"]').setValue('新的名称')
    await wrapper.get('[data-test="picture-edit-introduction"]').setValue('新的简介')
    await wrapper.get('[data-test="picture-edit-category"]').setValue('素材')
    await wrapper.get('[data-test="picture-edit-tags"]').setValue('创意, 高清')
    await wrapper.get('[data-test="picture-edit-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.update).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'p06',
        name: '新的名称',
        introduction: '新的简介',
        category: '素材',
        tags: ['创意', '高清']
      })
    )
    expect(wrapper.get('[data-test="picture-row-p06"]').text()).toContain('新的名称')
    expect(wrapper.find('[data-test="picture-edit-form"]').exists()).toBe(false)
  })
})
