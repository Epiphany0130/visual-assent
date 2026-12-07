import { mount, flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import CreditsView from './CreditsView.vue'

vi.mock('@/stores/user', () => ({ useUserStore: () => ({ isAdmin: false }) }))
vi.mock('@/api/credits', () => ({
  creditsApi: {
    overview: vi.fn().mockResolvedValue({
      userId: '9007199254740993',
      available: 26,
      gift: 6,
      purchased: 20,
      monthlyGift: 60,
      giftExpiresAt: '2027-01-01T00:00:00+08:00',
      prices: [{ action: 'GENERATE', label: '生图', points: 30 }],
      history: [{ action: 'GENERATE', state: 'SPENT', points: 30, createdAt: '2026-12-07T00:00:00Z' }]
    })
  }
}))

describe('CreditsView', () => {
  it('shows the balance, usage, and a recharge email to signed-in users', async () => {
    const wrapper = mount(CreditsView)
    await flushPromises()

    expect(wrapper.get('[data-test="balance"]').text()).toContain('26')
    expect(wrapper.text()).toContain('9007199254740993')
    expect(wrapper.text()).toContain('已扣除')
    expect(wrapper.text()).toContain('¥10 / 1000 积分')
    expect(wrapper.text()).toContain('每月赠送 60 分')
    expect(wrapper.get('a[href^="mailto:"]').attributes('href')).toContain('mailto:sdguyq010@gmail.com')
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
