import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import { logApi } from '@/api/logs'
import { pictureApi } from '@/api/pictures'
import type { PictureVO } from '@/api/types'
import PictureDetailView from './PictureDetailView.vue'

vi.mock('@/api/pictures', () => ({
  pictureApi: { getVO: vi.fn() }
}))

vi.mock('@/api/logs', () => ({
  logApi: { share: vi.fn(), download: vi.fn() }
}))

const fullPicture: PictureVO = {
  id: 'p01',
  url: '/mock/pictures/p01.jpg',
  name: '混凝土美术馆',
  introduction: '以暖橙为主色的建筑场景。',
  tags: ['建筑', '艺术'],
  category: '建筑',
  picSize: 420_000,
  picWidth: 1600,
  picHeight: 1000,
  picFormat: 'jpg',
  dominantColor: '暖橙',
  dominantColorHex: '#E8894A',
  ocrResult: JSON.stringify({ text: 'LUMEN / 混凝土美术馆', confidence: 96 }),
  aiAnalysis: JSON.stringify({ scene: '城市建筑', palette: '暖橙', tags: ['建筑'] }),
  createTime: '2026-01-01T09:00:00.000Z',
  user: { id: 'u01', userAccount: 'demo', userName: '林一' },
  permissionList: ['picture:view']
}

const barePicture: PictureVO = {
  id: 'p02',
  url: '/mock/pictures/p02.jpg',
  name: '雨后街角',
  permissionList: ['picture:view']
}

function createDetailRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/p/:id', name: 'picture', component: PictureDetailView },
      { path: '/gallery', name: 'gallery', component: { template: '<div />' } }
    ]
  })
}

async function mountDetail(id = 'p01') {
  const router = createDetailRouter()
  await router.push(`/p/${id}`)
  const wrapper = mount(PictureDetailView, { global: { plugins: [router] } })
  await flushPromises()
  return { router, wrapper }
}

beforeEach(() => {
  vi.mocked(pictureApi.getVO).mockReset()
  vi.mocked(pictureApi.getVO).mockResolvedValue(fullPicture)
  vi.mocked(logApi.download).mockReset()
  vi.mocked(logApi.download).mockResolvedValue(true)
  vi.mocked(logApi.share).mockReset()
  vi.mocked(logApi.share).mockResolvedValue(true)
  Reflect.deleteProperty(navigator, 'share')
  Reflect.deleteProperty(navigator, 'clipboard')
})

it('renders the full metadata and both analysis sections', async () => {
  const { wrapper } = await mountDetail()

  expect(pictureApi.getVO).toHaveBeenCalledWith('p01')
  expect(wrapper.text()).toContain('混凝土美术馆')
  expect(wrapper.text()).toContain('以暖橙为主色的建筑场景。')
  expect(wrapper.text()).toContain('1600 × 1000 px')
  expect(wrapper.text()).toContain('410 KB')
  expect(wrapper.text()).toContain('暖橙')
  expect(wrapper.text()).toContain('#E8894A')
  expect(wrapper.text()).toContain('林一')
  expect(wrapper.text()).toContain('2026')

  const ocr = wrapper.get('[data-test="ocr"]')
  expect(ocr.text()).toContain('LUMEN / 混凝土美术馆')
  expect(ocr.text()).toContain('96')

  const ai = wrapper.get('[data-test="ai"]')
  expect(ai.text()).toContain('城市建筑')
  expect(ai.text()).toContain('暖橙')

  expect(wrapper.find('[data-test="action-download"]').exists()).toBe(true)
  expect(wrapper.find('[data-test="action-share"]').exists()).toBe(true)
})

it('omits the OCR and AI sections when the analysis fields are missing', async () => {
  vi.mocked(pictureApi.getVO).mockResolvedValue(barePicture)
  const { wrapper } = await mountDetail('p02')

  expect(wrapper.find('[data-test="ocr"]').exists()).toBe(false)
  expect(wrapper.find('[data-test="ai"]').exists()).toBe(false)
  expect(wrapper.text()).toContain('雨后街角')
})

it('computes permission flags but renders no management actions for a viewer', async () => {
  const { wrapper } = await mountDetail()
  const exposed = wrapper.vm as unknown as {
    actionPermissions: { canEdit: boolean; canDelete: boolean; canTransfer: boolean }
  }

  expect(exposed.actionPermissions).toEqual({
    canEdit: false,
    canDelete: false,
    canTransfer: false
  })
  expect(wrapper.text()).not.toContain('编辑')
  expect(wrapper.text()).not.toContain('删除')
  expect(wrapper.text()).not.toContain('流转')
  expect(wrapper.find('[data-test="action-edit"]').exists()).toBe(false)
  expect(wrapper.find('[data-test="action-delete"]').exists()).toBe(false)
  expect(wrapper.find('[data-test="action-transfer"]').exists()).toBe(false)
})

it('shows a not-found state with a back link and retries the request', async () => {
  vi.mocked(pictureApi.getVO)
    .mockRejectedValueOnce(new ApiError(40400, '请求数据不存在'))
    .mockResolvedValueOnce(fullPicture)
  const { wrapper } = await mountDetail()

  const notFound = wrapper.get('[data-test="detail-not-found"]')
  expect(notFound.text()).toContain('图片不存在')
  expect(wrapper.get('[data-test="back-to-gallery"]').attributes('href')).toBe('/gallery')

  await wrapper.get('[data-test="detail-retry"]').trigger('click')
  await flushPromises()

  expect(pictureApi.getVO).toHaveBeenCalledTimes(2)
  expect(wrapper.text()).toContain('混凝土美术馆')
})

it('downloads and shares through the utilities and logs without blocking', async () => {
  const pictured = { ...fullPicture, spaceId: 's01' }
  vi.mocked(pictureApi.getVO).mockResolvedValue(pictured)
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('cors')))
  const open = vi.spyOn(window, 'open').mockImplementation(() => null)
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText }
  })
  vi.mocked(logApi.download).mockRejectedValue(new Error('log down'))

  const { wrapper } = await mountDetail()

  await wrapper.get('[data-test="action-download"]').trigger('click')
  await flushPromises()

  expect(open).toHaveBeenCalledWith('/mock/pictures/p01.jpg', '_blank', 'noopener')
  expect(logApi.download).toHaveBeenCalledWith({
    targetType: 'picture',
    targetId: 'p01',
    targetName: '混凝土美术馆',
    spaceId: 's01'
  })
  expect(wrapper.get('[data-test="action-status"]').text()).toContain('新窗口')
  expect(wrapper.find('[data-test="detail-error"]').exists()).toBe(false)

  await wrapper.get('[data-test="action-share"]').trigger('click')
  await flushPromises()

  expect(writeText).toHaveBeenCalledWith(window.location.href)
  expect(logApi.share).toHaveBeenCalledWith({
    targetType: 'picture',
    targetId: 'p01',
    targetName: '混凝土美术馆',
    spaceId: 's01'
  })
  expect(wrapper.get('[data-test="action-status"]').text()).toContain('复制')
})
