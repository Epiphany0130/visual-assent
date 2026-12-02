import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it } from 'vitest'
import SpaceCard from './SpaceCard.vue'
import type { SpaceVO } from '@/api/types'

const space: SpaceVO = {
  id: 's01',
  spaceName: 'Demo 私人空间',
  spaceDesc: 'Demo 的私人灵感与草稿。',
  spaceLevel: 0,
  spaceType: 0,
  totalCount: 1,
  userId: 'u01',
  permissionList: ['picture:view']
}

async function mountCard() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/spaces', name: 'spaces', component: { template: '<div />' } },
      { path: '/spaces/:id', name: 'space-detail', component: { template: '<div />' } }
    ]
  })
  await router.push('/spaces')
  await router.isReady()
  return mount(SpaceCard, {
    props: { space, levelLabel: '免费版' },
    global: { plugins: [router] }
  })
}

describe('SpaceCard', () => {
  it('links the whole card into the space detail', async () => {
    const wrapper = await mountCard()

    expect(wrapper.get('[data-test="space-card-link"]').attributes('href')).toBe('/spaces/s01')
    expect(wrapper.text()).toContain('进入空间')
    expect(wrapper.text()).toContain('Demo 私人空间')
  })
})
