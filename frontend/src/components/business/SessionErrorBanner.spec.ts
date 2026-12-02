import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import SessionErrorBanner from './SessionErrorBanner.vue'
import { useUserStore } from '@/stores/user'

function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useUserStore()
  const wrapper = mount(SessionErrorBanner, { global: { plugins: [pinia] } })
  return { wrapper, store }
}

describe('SessionErrorBanner', () => {
  it('renders nothing while the session is healthy', () => {
    const { wrapper } = setup()
    expect(wrapper.find('[data-test="session-error"]').exists()).toBe(false)
  })

  it('shows the restore failure and retries the session fetch', async () => {
    const { wrapper, store } = setup()
    store.sessionError = '网络错误'
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-test="session-error"]').attributes('role')).toBe('alert')
    expect(wrapper.text()).toContain('网络错误')

    const retry = vi.spyOn(store, 'fetchCurrentUser').mockImplementation(async () => {
      store.sessionError = null
    })
    await wrapper.get('[data-test="session-retry"]').trigger('click')

    expect(retry).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-test="session-error"]').exists()).toBe(false)
  })
})
