import { mount } from '@vue/test-utils'
import AppError from './AppError.vue'

it('emits retry', async () => {
  const wrapper = mount(AppError, { props: { message: '加载失败' } })
  await wrapper.get('button').trigger('click')
  expect(wrapper.emitted('retry')).toHaveLength(1)
})
