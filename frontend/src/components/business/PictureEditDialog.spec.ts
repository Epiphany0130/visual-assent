import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PictureEditDialog from './PictureEditDialog.vue'
import { pictureApi } from '@/api/pictures'
import type { PictureVO } from '@/api/types'

vi.mock('@/api/pictures', () => ({
  pictureApi: {
    edit: vi.fn()
  }
}))

const picture: PictureVO = {
  id: 'p01',
  url: '/mock/pictures/p01.jpg',
  name: '黄昏天台 · 暖调',
  introduction: '暖橙主色的城市天台。',
  category: '建筑',
  tags: ['暖橙', '城市'],
  spaceId: 's01'
}

function mountDialog(overrides: Partial<PictureVO> = {}) {
  return mount(PictureEditDialog, {
    props: { open: true, picture: { ...picture, ...overrides } }
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(pictureApi.edit).mockResolvedValue(true)
})

describe('PictureEditDialog', () => {
  it('prefills the current picture metadata', () => {
    const wrapper = mountDialog()

    expect(
      (wrapper.get('[data-test="picture-edit-name"]').element as HTMLInputElement).value
    ).toBe('黄昏天台 · 暖调')
    expect(
      (wrapper.get('[data-test="picture-edit-introduction"]').element as HTMLTextAreaElement).value
    ).toBe('暖橙主色的城市天台。')
    expect(
      (wrapper.get('[data-test="picture-edit-category"]').element as HTMLInputElement).value
    ).toBe('建筑')
    expect(
      (wrapper.get('[data-test="picture-edit-tags"]').element as HTMLInputElement).value
    ).toBe('暖橙, 城市')
  })

  it('rejects an empty name without calling the api', async () => {
    const wrapper = mountDialog()

    await wrapper.get('[data-test="picture-edit-name"]').setValue('   ')
    await wrapper.get('[data-test="picture-edit-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[data-test="picture-edit-error"]').text()).toContain('图片名称不能为空')
    expect(pictureApi.edit).not.toHaveBeenCalled()
    expect(wrapper.emitted('saved')).toBeUndefined()
  })

  it('saves trimmed fields and deduplicated tags', async () => {
    const wrapper = mountDialog()

    await wrapper.get('[data-test="picture-edit-name"]').setValue('  新名字  ')
    await wrapper.get('[data-test="picture-edit-introduction"]').setValue('新的简介')
    await wrapper.get('[data-test="picture-edit-category"]').setValue('海报')
    await wrapper.get('[data-test="picture-edit-tags"]').setValue('暖橙, 夜景, 暖橙')
    await wrapper.get('[data-test="picture-edit-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.edit).toHaveBeenCalledWith({
      id: 'p01',
      name: '新名字',
      introduction: '新的简介',
      category: '海报',
      tags: ['暖橙', '夜景']
    })
    expect(wrapper.emitted('saved')?.[0]?.[0]).toMatchObject({ id: 'p01', name: '新名字' })
  })

  it('keeps the dialog open and shows the backend error when saving fails', async () => {
    vi.mocked(pictureApi.edit).mockRejectedValueOnce(new Error('没有编辑权限'))
    const wrapper = mountDialog()

    await wrapper.get('[data-test="picture-edit-name"]').setValue('新名字')
    await wrapper.get('[data-test="picture-edit-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[data-test="picture-edit-error"]').text()).toContain('没有编辑权限')
    expect(wrapper.emitted('saved')).toBeUndefined()
    expect(wrapper.find('[data-test="picture-edit-dialog"]').exists()).toBe(true)
  })

  it('emits close from the cancel button', async () => {
    const wrapper = mountDialog()

    await wrapper.get('[data-test="picture-edit-cancel"]').trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
