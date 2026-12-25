import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SpacePicturesTab from './SpacePicturesTab.vue'
import { pictureApi } from '@/api/pictures'
import type { Page, PictureVO } from '@/api/types'

vi.mock('@/api/pictures', () => ({
  pictureApi: {
    listPage: vi.fn(),
    remove: vi.fn(),
    edit: vi.fn(),
    tagCategory: vi.fn()
  }
}))

const transferDialogStub = {
  name: 'TransferDialog',
  props: ['open', 'picture'],
  emits: ['close', 'submitted'],
  template: '<div v-if="open" data-test="transfer-dialog-stub" />'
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

function buildPage(current: number, total = 40): Page<PictureVO> {
  const start = (current - 1) * 20
  const records = Array.from({ length: Math.min(20, Math.max(0, total - start)) }, (_, index) => ({
    ...picture,
    id: `p${String(start + index + 1).padStart(2, '0')}`,
    name: `空间图片 ${start + index + 1}`
  }))
  return { current, pageSize: 20, total, records }
}

async function mountTab(permissions: string[] = ['picture:view', 'picture:delete']) {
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

  const wrapper = mount(SpacePicturesTab, {
    props: { spaceId: 's01', permissions },
    global: { plugins: [router], stubs: { TransferDialog: transferDialogStub } }
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(pictureApi.listPage).mockResolvedValue({
    current: 1,
    pageSize: 20,
    total: 1,
    records: [picture]
  })
  vi.mocked(pictureApi.remove).mockResolvedValue(true)
  vi.mocked(pictureApi.edit).mockResolvedValue(true)
  vi.mocked(pictureApi.tagCategory).mockResolvedValue({
    tagList: ['暖橙'],
    categoryList: ['建筑']
  })
})

describe('SpacePicturesTab', () => {
  it('loads the first page scoped to the space', async () => {
    const wrapper = await mountTab()

    expect(pictureApi.listPage).toHaveBeenCalledWith(
      expect.objectContaining({ spaceId: 's01', current: 1, pageSize: 20 })
    )
    expect(wrapper.text()).toContain('黄昏天台 · 暖调')
    expect(wrapper.get('[data-test="space-detail-picture"] a').attributes('href')).toBe('/p/p01')
  })

  it('resets to the first page when a search is submitted', async () => {
    vi.mocked(pictureApi.listPage).mockImplementation(async (query) =>
      buildPage(query.current ?? 1)
    )
    const wrapper = await mountTab()

    await wrapper.get('[data-test="space-pictures-next"]').trigger('click')
    await flushPromises()
    expect(pictureApi.listPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ spaceId: 's01', current: 2 })
    )

    const input = wrapper.get('input[data-test="search"]')
    await input.setValue('夜景')
    await input.trigger('keyup.enter')
    await flushPromises()

    expect(pictureApi.listPage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        spaceId: 's01',
        current: 1,
        searchText: '夜景'
      })
    )
  })

  it('resets to the first page when a category filter changes', async () => {
    vi.mocked(pictureApi.listPage).mockImplementation(async (query) =>
      buildPage(query.current ?? 1)
    )
    const wrapper = await mountTab()

    await wrapper.get('[data-test="space-pictures-next"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-test="category-chip"]').trigger('click')
    await flushPromises()

    expect(pictureApi.listPage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        spaceId: 's01',
        current: 1,
        category: '建筑'
      })
    )
  })

  it('hides the delete action for a viewer', async () => {
    const wrapper = await mountTab(['picture:view'])

    expect(wrapper.find('[data-test="picture-delete"]').exists()).toBe(false)
  })

  it('shows the transfer action per picture only when permitted', async () => {
    const allowed = await mountTab(['picture:view', 'picture:delete', 'picture:transfer'])
    expect(allowed.find('[data-test="picture-transfer"]').exists()).toBe(true)

    const viewer = await mountTab(['picture:view', 'picture:delete'])
    expect(viewer.find('[data-test="picture-transfer"]').exists()).toBe(false)
  })

  it('refreshes the list and usage when a move has executed', async () => {
    const wrapper = await mountTab(['picture:view', 'picture:transfer'])
    await wrapper.get('[data-test="picture-transfer"]').trigger('click')
    vi.mocked(pictureApi.listPage).mockResolvedValue(buildPage(1, 0))
    wrapper.getComponent({ name: 'TransferDialog' }).vm.$emit('submitted', 't1', { reviewStatus: 1, status: 1 })
    await flushPromises()
    expect(wrapper.emitted('changed')).toHaveLength(1)
    expect(wrapper.find('[data-test="space-detail-picture"]').exists()).toBe(false)
  })

  it('opens the transfer dialog for the selected picture', async () => {
    const wrapper = await mountTab(['picture:view', 'picture:transfer'])

    await wrapper.get('[data-test="picture-transfer"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="transfer-dialog-stub"]').exists()).toBe(true)
  })

  it('asks for confirmation before deleting a picture', async () => {
    const wrapper = await mountTab()

    await wrapper.get('[data-test="picture-delete"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="dialog"]').text()).toContain('删除图片')
    expect(pictureApi.remove).not.toHaveBeenCalled()

    await wrapper.get('[data-test="confirm"]').trigger('click')
    await flushPromises()

    expect(pictureApi.remove).toHaveBeenCalledWith('p01')
    expect(wrapper.emitted('changed')).toHaveLength(1)
  })

  it('returns to page 1 after deleting the only picture on page 2', async () => {
    vi.mocked(pictureApi.listPage).mockImplementation(async (query) =>
      buildPage(query.current ?? 1, 21)
    )
    const wrapper = await mountTab()

    await wrapper.get('[data-test="space-pictures-next"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-test="space-detail-picture"]')).toHaveLength(1)

    await wrapper.get('[data-test="picture-delete"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-test="confirm"]').trigger('click')
    await flushPromises()

    expect(pictureApi.listPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ spaceId: 's01', current: 1 })
    )
    expect(wrapper.findAll('[data-test="space-detail-picture"]')).toHaveLength(20)
    expect(wrapper.find('[data-test="space-pictures-empty"]').exists()).toBe(false)
  })

  it('shows an empty state when the space has no pictures', async () => {
    vi.mocked(pictureApi.listPage).mockResolvedValue({
      current: 1,
      pageSize: 20,
      total: 0,
      records: []
    })
    const wrapper = await mountTab()

    expect(wrapper.get('[data-test="space-pictures-empty"]').text()).toContain('还没有图片')
  })

  it('surfaces a load error and recovers on retry', async () => {
    vi.mocked(pictureApi.listPage).mockRejectedValueOnce(new Error('图片加载失败'))
    const wrapper = await mountTab()

    expect(wrapper.get('[role="alert"]').text()).toContain('图片加载失败')

    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('黄昏天台 · 暖调')
  })
})

describe('SpacePicturesTab editing', () => {
  it('hides the edit action for a viewer', async () => {
    const wrapper = await mountTab(['picture:view'])

    expect(wrapper.find('[data-test="picture-edit"]').exists()).toBe(false)
  })

  it('opens the edit dialog prefilled and updates the card after saving', async () => {
    const wrapper = await mountTab(['picture:view', 'picture:edit'])

    await wrapper.get('[data-test="picture-edit"]').trigger('click')
    await flushPromises()

    const nameInput = wrapper.get('[data-test="picture-edit-name"]').element as HTMLInputElement
    expect(nameInput.value).toBe('黄昏天台 · 暖调')

    await wrapper.get('[data-test="picture-edit-name"]').setValue('改名后的图片')
    await wrapper.get('[data-test="picture-edit-tags"]').setValue('暖橙, 城市')
    await wrapper.get('[data-test="picture-edit-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.edit).toHaveBeenCalledWith({
      id: 'p01',
      name: '改名后的图片',
      introduction: '',
      category: '建筑',
      tags: ['暖橙', '城市']
    })
    expect(wrapper.text()).toContain('改名后的图片')
    expect(wrapper.get('[data-test="space-pictures-success"]').text()).toContain('图片信息已更新')
    expect(wrapper.find('[data-test="picture-edit-dialog"]').exists()).toBe(false)
  })
})
