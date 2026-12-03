import { mount, flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import AdminTransfersView from './AdminTransfersView.vue'
import { transferApi } from '@/api/transfers'
import type { PictureTransferVO } from '@/api/types'

vi.mock('@/api/transfers', () => ({
  transferApi: {
    add: vi.fn(),
    getVO: vi.fn(),
    listPage: vi.fn(),
    pendingPage: vi.fn(),
    review: vi.fn()
  }
}))

const pendingTransfer: PictureTransferVO = {
  id: 't01',
  pictureId: 'p01',
  picture: {
    id: 'p01',
    url: '/mock/pictures/p01.jpg',
    name: '黄昏天台 · 暖调',
    userId: 'u01'
  },
  sourceSpaceId: 's01',
  sourceSpace: {
    id: 's01',
    spaceName: 'Demo 私人空间',
    spaceType: 0,
    userId: 'u01'
  },
  targetSpaceId: 's02',
  targetSpace: {
    id: 's02',
    spaceName: 'Team 协作空间',
    spaceType: 1,
    userId: 'u02'
  },
  userId: 'u01',
  user: { id: 'u01', userAccount: 'demo', userName: 'Demo 创作者' },
  transferType: 'MOVE',
  reason: '项目归档到团队空间',
  reviewStatus: 0,
  status: 0,
  createTime: '2026-01-12T09:00:00.000Z'
}

const approvedTransfer: PictureTransferVO = {
  id: 't04',
  pictureId: 'p36',
  picture: {
    id: 'p36',
    url: '/mock/pictures/p36.jpg',
    name: '海边公路 · 夜色',
    userId: 'u03'
  },
  sourceSpaceId: 's03',
  sourceSpace: { id: 's03', spaceName: 'Team 品牌素材库', userId: 'u02' },
  targetSpaceId: 's04',
  targetSpace: { id: 's04', spaceName: 'LUMEN 官方素材', userId: 'u03' },
  userId: 'u03',
  user: { id: 'u03', userAccount: 'admin', userName: 'LUMEN Admin' },
  transferType: 'MOVE',
  reason: '官方素材移交',
  reviewStatus: 1,
  reviewMessage: '已通过，移交完成',
  status: 1,
  createTime: '2026-01-10T08:20:00.000Z'
}

const rejectedTransfer: PictureTransferVO = {
  id: 't05',
  pictureId: 'p37',
  picture: {
    id: 'p37',
    url: '/mock/pictures/p37.jpg',
    name: '城市夜航 · 冷灰',
    userId: 'u03'
  },
  sourceSpaceId: 's05',
  sourceSpace: { id: 's05', spaceName: 'Admin 私人空间', userId: 'u03' },
  targetSpaceId: 's06',
  targetSpace: { id: 's06', spaceName: 'Demo 灵感收集', userId: 'u01' },
  userId: 'u03',
  user: { id: 'u03', userAccount: 'admin', userName: 'LUMEN Admin' },
  transferType: 'MOVE',
  reason: '尝试转出私有空间',
  reviewStatus: 2,
  reviewMessage: '源空间无权转出',
  status: 0,
  createTime: '2026-01-11T16:45:00.000Z'
}

async function mountView(path = '/admin/transfers') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/admin/transfers',
        name: 'admin-transfers',
        component: AdminTransfersView
      }
    ]
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(AdminTransfersView, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(transferApi.pendingPage).mockResolvedValue({
    current: 1,
    pageSize: 10,
    total: 1,
    records: [pendingTransfer]
  })
  vi.mocked(transferApi.listPage).mockResolvedValue({
    current: 1,
    pageSize: 10,
    total: 3,
    records: [pendingTransfer, approvedTransfer, rejectedTransfer]
  })
  vi.mocked(transferApi.review).mockResolvedValue(true)
})

describe('AdminTransfersView', () => {
  it('loads only the pending queue on the pending tab', async () => {
    const { wrapper } = await mountView()

    expect(transferApi.pendingPage).toHaveBeenCalledWith(
      expect.objectContaining({ current: 1, pageSize: 10 })
    )
    expect(transferApi.listPage).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="transfer-row-t01"]').text()).toContain('待审核')
    expect(wrapper.find('[data-test="transfer-row-t04"]').exists()).toBe(false)
  })

  it('starts on the all tab from ?tab=all and filters with reviewStatus', async () => {
    const { wrapper, router } = await mountView('/admin/transfers?tab=all')

    expect(transferApi.listPage).toHaveBeenCalledWith(
      expect.objectContaining({ current: 1, pageSize: 10 })
    )
    expect(transferApi.pendingPage).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('已拒绝')

    await wrapper.get('[data-test="transfer-search-picture"]').setValue('p01')
    await wrapper.get('[data-test="transfer-search-source"]').setValue('s01')
    await wrapper.get('[data-test="transfer-search-target"]').setValue('s02')
    await wrapper.get('[data-test="transfer-search-user"]').setValue('u01')
    await wrapper.get('[data-test="transfer-review-filter"]').setValue('0')
    await wrapper.get('[data-test="transfer-filter-form"]').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.query.tab).toBe('all')
    expect(transferApi.listPage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        pictureId: 'p01',
        sourceSpaceId: 's01',
        targetSpaceId: 's02',
        userId: 'u01',
        reviewStatus: 0,
        current: 1,
        pageSize: 10
      })
    )
  })

  it('switches to the all tab, syncs ?tab=all and requests the all-records page', async () => {
    const { wrapper, router } = await mountView()

    await wrapper.get('[data-test="transfer-tab-all"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.query.tab).toBe('all')
    expect(transferApi.listPage).toHaveBeenCalledWith(
      expect.objectContaining({ current: 1, pageSize: 10 })
    )
    expect(wrapper.text()).toContain('已拒绝')
  })

  it('approves a pending transfer, refreshes the queue and removes the row', async () => {
    vi.mocked(transferApi.pendingPage)
      .mockResolvedValueOnce({ current: 1, pageSize: 10, total: 1, records: [pendingTransfer] })
      .mockResolvedValueOnce({ current: 1, pageSize: 10, total: 0, records: [] })

    const { wrapper } = await mountView()

    await wrapper.get('[data-test="approve-transfer-t01"]').trigger('click')
    await wrapper.get('[data-test="transfer-review-form"]').trigger('submit')
    await flushPromises()

    expect(transferApi.review).toHaveBeenCalledWith({
      transferId: 't01',
      reviewStatus: 1,
      reviewMessage: undefined
    })
    expect(transferApi.pendingPage).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-test="transfer-row-t01"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="transfer-success"]').text()).toContain('通过')
  })

  it('requires a rejection message and does not call the api when it is empty', async () => {
    const { wrapper } = await mountView()

    await wrapper.get('[data-test="reject-transfer-t01"]').trigger('click')
    await wrapper.get('[data-test="transfer-review-form"]').trigger('submit')
    await flushPromises()

    expect(transferApi.review).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="transfer-review-status"]').element).toHaveProperty('value', '2')
    expect(wrapper.get('[data-test="transfer-review-error"]').text()).toContain('拒绝')

    await wrapper.get('[data-test="transfer-review-message"]').setValue('目标空间已删除')
    await wrapper.get('[data-test="transfer-review-form"]').trigger('submit')
    await flushPromises()

    expect(transferApi.review).toHaveBeenCalledWith({
      transferId: 't01',
      reviewStatus: 2,
      reviewMessage: '目标空间已删除'
    })
  })

  it('shows the backend failure message and keeps the transfer pending', async () => {
    vi.mocked(transferApi.review).mockRejectedValue(new Error('目标空间不存在'))

    const { wrapper } = await mountView()

    await wrapper.get('[data-test="approve-transfer-t01"]').trigger('click')
    await wrapper.get('[data-test="transfer-review-form"]').trigger('submit')
    await flushPromises()

    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('目标空间不存在')
    expect(wrapper.get('[data-test="transfer-row-t01"]').text()).toContain('待审核')
    expect(transferApi.pendingPage).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-test="transfer-success"]').exists()).toBe(false)
  })

  it('opens a detail drawer with source, target, initiator, reason and statuses', async () => {
    const { wrapper } = await mountView()

    await wrapper.get('[data-test="detail-transfer-t01"]').trigger('click')

    const drawer = wrapper.get('[data-test="transfer-drawer"]')
    expect(drawer.text()).toContain('黄昏天台 · 暖调')
    expect(drawer.text()).toContain('Demo 私人空间')
    expect(drawer.text()).toContain('Team 协作空间')
    expect(drawer.text()).toContain('Demo 创作者')
    expect(drawer.text()).toContain('项目归档到团队空间')
    expect(drawer.text()).toContain('待审核')
    expect(drawer.text()).toContain('未执行')
  })

  it('requests the next page through the shared pager', async () => {
    vi.mocked(transferApi.pendingPage).mockResolvedValue({
      current: 1,
      pageSize: 10,
      total: 15,
      records: [pendingTransfer]
    })

    const { wrapper } = await mountView()

    await wrapper.get('button[aria-label="下一页"]').trigger('click')
    await flushPromises()

    expect(transferApi.pendingPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ current: 2, pageSize: 10 })
    )
  })
})
