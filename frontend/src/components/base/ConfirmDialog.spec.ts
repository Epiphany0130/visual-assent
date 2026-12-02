import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import ConfirmDialog from './ConfirmDialog.vue'

it('emits confirm and cancel', async () => {
  const wrapper = mount(ConfirmDialog, {
    props: { open: true, title: '删除图片', content: '不可恢复' },
    attachTo: document.body
  })
  await wrapper.get('[data-test="cancel"]').trigger('click')
  expect(wrapper.emitted('cancel')).toHaveLength(1)
  await wrapper.get('[data-test="confirm"]').trigger('click')
  expect(wrapper.emitted('confirm')).toHaveLength(1)
  wrapper.unmount()
})

it('moves focus into the panel, traps Tab and cancels on Escape', async () => {
  const wrapper = mount(ConfirmDialog, {
    props: { open: true, title: '退出登录' },
    attachTo: document.body
  })
  await nextTick()

  expect(document.activeElement).toBe(wrapper.get('[data-test="cancel"]').element)

  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
  expect(document.activeElement).toBe(wrapper.get('[data-test="confirm"]').element)

  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
  expect(document.activeElement).toBe(wrapper.get('[data-test="cancel"]').element)

  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  expect(wrapper.emitted('cancel')).toHaveLength(1)

  wrapper.unmount()
})
