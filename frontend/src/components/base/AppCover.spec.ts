import { mount } from '@vue/test-utils'
import AppCover from './AppCover.vue'

it('shows the fallback when the image fails', async () => {
  const wrapper = mount(AppCover, {
    props: { src: '/broken.jpg', alt: '测试图' },
    slots: { fallback: '<span class="fallback">图片不可用</span>' }
  })
  await wrapper.find('img').trigger('error')
  expect(wrapper.find('.fallback').exists()).toBe(true)
  expect(wrapper.emitted('error')).toHaveLength(1)
})
