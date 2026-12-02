import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AdminPager from './AdminPager.vue'

function mountPager(current: number, pageCount: number) {
  return mount(AdminPager, { props: { current, pageCount } })
}

describe('AdminPager', () => {
  it('shows the current page and total pages', () => {
    const wrapper = mountPager(2, 5)

    expect(wrapper.text()).toContain('第 2 / 5 页')
  })

  it('emits the previous and next page numbers', async () => {
    const wrapper = mountPager(2, 5)

    await wrapper.get('button[aria-label="上一页"]').trigger('click')
    await wrapper.get('button[aria-label="下一页"]').trigger('click')

    expect(wrapper.emitted('change')).toEqual([[1], [3]])
  })

  it('disables previous on the first page and next on the last page', () => {
    const first = mountPager(1, 5)
    expect(first.get('button[aria-label="上一页"]').attributes('disabled')).toBeDefined()
    expect(first.get('button[aria-label="下一页"]').attributes('disabled')).toBeUndefined()

    const last = mountPager(5, 5)
    expect(last.get('button[aria-label="上一页"]').attributes('disabled')).toBeUndefined()
    expect(last.get('button[aria-label="下一页"]').attributes('disabled')).toBeDefined()
  })
})
