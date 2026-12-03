import { mount, flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SpaceEditDialog from './SpaceEditDialog.vue'
import { spaceApi } from '@/api/spaces'
import type { SpaceVO } from '@/api/types'

vi.mock('@/api/spaces', () => ({
  spaceApi: { update: vi.fn() }
}))

const space: SpaceVO = {
  id: 's01',
  spaceName: 'Demo 私人空间',
  spaceDesc: 'Demo 的私人灵感与草稿。',
  userId: 'u01'
}

function mountDialog(overrides: Partial<SpaceVO> = {}) {
  return mount(SpaceEditDialog, {
    props: { open: true, space: { ...space, ...overrides } },
    attachTo: document.body
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(spaceApi.update).mockResolvedValue(true)
})

describe('SpaceEditDialog', () => {
  it('prefills the current name and description', () => {
    const wrapper = mountDialog()

    const name = wrapper.get('[data-test="space-edit-name"]').element as HTMLInputElement
    const desc = wrapper.get('[data-test="space-edit-desc"]').element as HTMLTextAreaElement
    expect(name.value).toBe('Demo 私人空间')
    expect(desc.value).toBe('Demo 的私人灵感与草稿。')

    wrapper.unmount()
  })

  it('blocks an empty name and shows a hint', async () => {
    const wrapper = mountDialog()

    await wrapper.get('[data-test="space-edit-name"]').setValue('   ')
    await wrapper.get('[data-test="space-edit-form"]').trigger('submit')
    await flushPromises()

    expect(spaceApi.update).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="space-edit-name-error"]').text()).toContain('请输入空间名称')
    expect(wrapper.emitted('saved')).toBeUndefined()

    wrapper.unmount()
  })

  it('saves the trimmed fields and emits saved', async () => {
    const wrapper = mountDialog()

    await wrapper.get('[data-test="space-edit-name"]').setValue('  新名称  ')
    await wrapper.get('[data-test="space-edit-desc"]').setValue('  新描述  ')
    await wrapper.get('[data-test="space-edit-form"]').trigger('submit')
    await flushPromises()

    expect(spaceApi.update).toHaveBeenCalledWith({
      id: 's01',
      spaceName: '新名称',
      spaceDesc: '新描述'
    })
    expect(wrapper.emitted('saved')).toHaveLength(1)

    wrapper.unmount()
  })

  it('keeps the dialog open and shows an error when saving fails', async () => {
    vi.mocked(spaceApi.update).mockRejectedValueOnce(new Error('空间名称已存在'))
    const wrapper = mountDialog()

    await wrapper.get('[data-test="space-edit-name"]').setValue('新名称')
    await wrapper.get('[data-test="space-edit-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[data-test="space-edit-form-error"]').text()).toContain('空间名称已存在')
    expect(wrapper.emitted('saved')).toBeUndefined()

    wrapper.unmount()
  })

  it('emits close when the cancel button is clicked', async () => {
    const wrapper = mountDialog()

    await wrapper.get('[data-test="space-edit-cancel"]').trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)

    wrapper.unmount()
  })
})
