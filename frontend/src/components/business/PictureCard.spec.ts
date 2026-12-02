import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { PictureVO } from '@/api/types'
import PictureCard from './PictureCard.vue'

const picture: PictureVO = {
  id: 'p01',
  url: '/mock/pictures/p01.jpg',
  thumbnailUrl: '/mock/pictures/p01.jpg',
  name: '混凝土美术馆',
  category: '建筑',
  tags: ['建筑', '艺术'],
  permissionList: []
}

async function mountCard(): Promise<ReturnType<typeof mount>> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/p/:id', name: 'picture', component: { template: '<div />' } }
    ]
  })
  await router.push('/')
  return mount(PictureCard, {
    props: { picture },
    global: { plugins: [router] }
  })
}

it('renders the name, category, tags and a link to the picture route', async () => {
  const wrapper = await mountCard()
  const link = wrapper.get('a')
  expect(link.attributes('href')).toBe('/p/p01')
  expect(link.attributes('aria-label')).toContain('混凝土美术馆')
  expect(wrapper.text()).toContain('混凝土美术馆')
  expect(wrapper.text()).toContain('建筑')
  expect(wrapper.text()).toContain('艺术')
})

it('falls back to the picture name when the image fails to load', async () => {
  const wrapper = await mountCard()
  await wrapper.get('img').trigger('error')
  expect(wrapper.get('.app-cover__fallback').text()).toContain('混凝土美术馆')
})
