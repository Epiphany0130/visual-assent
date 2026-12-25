import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { curationApi } from '@/api/curation'
import { ApiError } from '@/api/client'
import { logApi } from '@/api/logs'
import { pictureApi } from '@/api/pictures'
import { spaceApi, spaceUserApi } from '@/api/spaces'
import { transferApi } from '@/api/transfers'
import type { PictureTransferVO, PictureVO, SpaceVO } from '@/api/types'
import PictureDetailView from './PictureDetailView.vue'

vi.mock('@/api/pictures', () => ({
  pictureApi: { getVO: vi.fn() }
}))

vi.mock('@/api/logs', () => ({
  logApi: { share: vi.fn(), download: vi.fn() }
}))

vi.mock('@/api/transfers', () => ({
  transferApi: { getVO: vi.fn(), add: vi.fn() }
}))

vi.mock('@/api/spaces', () => ({
  spaceApi: { getVO: vi.fn(), listPage: vi.fn() },
  spaceUserApi: { listMy: vi.fn() }
}))

vi.mock('@/api/curation', () => ({ curationApi: { collect: vi.fn() } }))
vi.mock('@/stores/user', () => ({ useUserStore: () => ({ user: { id: 'u01' } }) }))

const TRANSFER_KEY = 'lumen-transfer:p01'

const transferDialogStub = {
  name: 'TransferDialog',
  props: ['open', 'picture'],
  emits: ['close', 'submitted'],
  template:
    '<button v-if="open" data-test="stub-transfer-submit" @click="$emit(\'submitted\', \'t99\')">提交</button>'
}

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
      { path: '/p/:id/room', name: 'collab-room', component: { template: '<div />' } },
      { path: '/gallery', name: 'gallery', component: { template: '<div />' } }
    ]
  })
}

async function mountDetail(id = 'p01') {
  const router = createDetailRouter()
  await router.push(`/p/${id}`)
  const wrapper = mount(PictureDetailView, {
    global: { plugins: [router], stubs: { TransferDialog: transferDialogStub } }
  })
  await flushPromises()
  return { router, wrapper }
}

beforeEach(() => {
  localStorage.clear()
  vi.mocked(spaceUserApi.listMy).mockResolvedValue([])
  vi.mocked(curationApi.collect).mockReset()
  vi.mocked(pictureApi.getVO).mockReset()
  vi.mocked(pictureApi.getVO).mockResolvedValue(fullPicture)
  vi.mocked(logApi.download).mockReset()
  vi.mocked(logApi.download).mockResolvedValue(true)
  vi.mocked(logApi.share).mockReset()
  vi.mocked(logApi.share).mockResolvedValue(true)
  vi.mocked(transferApi.getVO).mockReset()
  vi.mocked(transferApi.getVO).mockResolvedValue({
    id: 't01',
    pictureId: 'p01',
    userId: 'u01',
    transferType: 'MOVE',
    reviewStatus: 1,
    status: 1
  })
  vi.mocked(spaceApi.getVO).mockReset()
  vi.mocked(spaceApi.getVO).mockResolvedValue({
    id: 's01',
    spaceName: 'Team 协作空间',
    spaceType: 1
  } satisfies SpaceVO)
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

it('opens the transfer dialog for a permitted picture and shows the pending record after submitting', async () => {
  vi.mocked(transferApi.getVO).mockResolvedValueOnce({
    id: 't99', pictureId: 'p01', userId: 'u01', transferType: 'MOVE', reviewStatus: 0, status: 0
  })
  vi.mocked(pictureApi.getVO).mockResolvedValue({
    ...fullPicture,
    permissionList: ['picture:view', 'picture:transfer']
  })
  const { wrapper } = await mountDetail()

  await wrapper.get('[data-test="action-transfer"]').trigger('click')
  await flushPromises()

  await wrapper.get('[data-test="stub-transfer-submit"]').trigger('click')
  await flushPromises()

  const status = wrapper.get('[data-test="transfer-status"]')
  expect(status.text()).toContain('待审核')
  expect(status.text()).toContain('t99')
  expect(localStorage.getItem(TRANSFER_KEY)).toBe('t99')
})

it('restores a locally recorded transfer status on mount', async () => {
  const transfer: PictureTransferVO = {
    id: 't01',
    pictureId: 'p01',
    userId: 'u01',
    transferType: 'MOVE',
    reviewStatus: 1,
    status: 0
  }
  localStorage.setItem(TRANSFER_KEY, 't01')
  vi.mocked(transferApi.getVO).mockResolvedValue(transfer)
  const { wrapper } = await mountDetail()

  expect(transferApi.getVO).toHaveBeenCalledWith('t01')
  const status = wrapper.get('[data-test="transfer-status"]')
  expect(status.text()).toContain('已通过')
  expect(status.text()).toContain('未执行')
  expect(status.text()).toContain('t01')
})

it('clears the local transfer record when the stored transfer no longer exists', async () => {
  localStorage.setItem(TRANSFER_KEY, 't-deleted')
  vi.mocked(transferApi.getVO).mockRejectedValue(new ApiError(40400, '流转记录不存在'))
  const { wrapper } = await mountDetail()

  expect(transferApi.getVO).toHaveBeenCalledWith('t-deleted')
  expect(localStorage.getItem(TRANSFER_KEY)).toBeNull()
  expect(wrapper.find('[data-test="transfer-status"]').exists()).toBe(false)
})

it('links to the collaboration room for an editable team-space picture', async () => {
  vi.mocked(pictureApi.getVO).mockResolvedValue({
    ...fullPicture,
    spaceId: 's01',
    permissionList: ['picture:view', 'picture:edit']
  })

  const { wrapper } = await mountDetail()

  expect(spaceApi.getVO).toHaveBeenCalledWith('s01')
  const entry = wrapper.get('[data-test="action-collab"]')
  expect(entry.attributes('href')).toBe('/p/p01/room')
})

it('hides the collaboration entry for a private-space picture', async () => {
  vi.mocked(pictureApi.getVO).mockResolvedValue({
    ...fullPicture,
    spaceId: 's01',
    permissionList: ['picture:view', 'picture:edit']
  })
  vi.mocked(spaceApi.getVO).mockResolvedValue({
    id: 's01',
    spaceName: 'Demo 私人空间',
    spaceType: 0
  } satisfies SpaceVO)

  const { wrapper } = await mountDetail()

  expect(wrapper.find('[data-test="action-collab"]').exists()).toBe(false)
})

it('waits for an explicit private space selection and submits that space ID', async () => {
  vi.mocked(spaceApi.listPage)
    .mockResolvedValueOnce({
      current: 1, pageSize: 1, total: 2,
      records: [{ id: 's01', spaceType: 0, spaceName: '第一个私有空间' }]
    })
    .mockResolvedValueOnce({
      current: 2, pageSize: 1, total: 2,
      records: [{ id: '9007199254740993', spaceType: 0, spaceName: '第二个私有空间' }]
    })
  vi.mocked(curationApi.collect).mockResolvedValue('9007199254740993')
  const { wrapper } = await mountDetail()

  await wrapper.get('[data-test="action-collect"]').trigger('click')
  await flushPromises()
  const select = wrapper.get<HTMLSelectElement>('select')
  expect(select.element.value).toBe('')
  expect(wrapper.get<HTMLButtonElement>('[data-test="collect-submit"]').element.disabled).toBe(true)
  expect(curationApi.collect).not.toHaveBeenCalled()
  expect(spaceApi.listPage).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u01', spaceType: 0, current: 2 }))

  await select.setValue('9007199254740993')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(curationApi.collect).toHaveBeenCalledWith('p01', '9007199254740993')
  expect(wrapper.get('[data-test="action-status"]').text()).toContain('第二个私有空间')
})


it('offers writable teams even without a private space, and submits a copy to the chosen team', async () => {
  vi.mocked(spaceApi.listPage).mockResolvedValue({ current: 1, pageSize: 20, total: 0, records: [] })
  vi.mocked(spaceUserApi.listMy).mockResolvedValue([
    { id: 'm1', spaceId: 's02', userId: 'u01', spaceRole: 'editor',
      space: { id: 's02', spaceType: 1, spaceName: '设计组', permissionList: [] } },
    { id: 'm2', spaceId: 's03', userId: 'u01', spaceRole: 'viewer',
      space: { id: 's03', spaceType: 1, spaceName: '只读组' } }
  ])
  vi.mocked(curationApi.collect).mockResolvedValue('s02')
  const { wrapper } = await mountDetail()
  await wrapper.get('[data-test="action-collect"]').trigger('click')
  await flushPromises()
  const select = wrapper.get('select')
  expect(select.text()).toContain('设计组')
  expect(select.text()).not.toContain('只读组')
  await select.setValue('s02')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(curationApi.collect).toHaveBeenCalledWith('p01', 's02')
  expect(wrapper.get('[data-test="action-status"]').text()).toContain('设计组')
})
