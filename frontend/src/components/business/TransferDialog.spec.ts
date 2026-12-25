import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Page, PictureVO, SpaceUserVO, SpaceVO } from '@/api/types'
import { spaceApi, spaceUserApi } from '@/api/spaces'
import { transferApi } from '@/api/transfers'
import TransferDialog from './TransferDialog.vue'

vi.mock('@/api/spaces', () => ({
  spaceApi: { listPage: vi.fn() },
  spaceUserApi: { listMy: vi.fn() }
}))

vi.mock('@/api/transfers', () => ({
  transferApi: { add: vi.fn(), getVO: vi.fn() }
}))

vi.mock('@/stores/user', () => ({
  useUserStore: () => ({ user: { id: 'u01', userAccount: 'demo', userName: 'Demo 创作者' } })
}))

function space(id: string, spaceName: string, spaceType = 1): SpaceVO {
  return { id, spaceName, spaceType, userId: 'u02' }
}

function membership(spaceId: string, spaceName: string): SpaceUserVO {
  return { id: `sm-${spaceId}`, spaceId, userId: 'u01', spaceRole: 'editor', space: space(spaceId, spaceName) }
}

function page(records: SpaceVO[]): Page<SpaceVO> {
  return { current: 1, pageSize: 20, total: records.length, records }
}

const transferPicture: PictureVO = {
  id: 'p34',
  url: '/mock/pictures/p10.jpg',
  name: '霓虹招牌 · 暖调',
  spaceId: 's02',
  permissionList: ['picture:view', 'picture:transfer']
}

const publicPicture: PictureVO = {
  id: 'p01',
  url: '/mock/pictures/p01.jpg',
  name: '混凝土美术馆',
  permissionList: ['picture:view', 'picture:transfer']
}

function mountDialog(picture: PictureVO = transferPicture) {
  return mount(TransferDialog, {
    props: { open: true, picture }
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  // s02 是源空间，s03 同时出现在"我的空间"和团队空间里，应按 id 去重。
  vi.mocked(spaceApi.listPage).mockResolvedValue(page([space('s01', 'Demo 私人空间', 0), space('s02', 'Team 协作空间')]))
  vi.mocked(spaceUserApi.listMy).mockResolvedValue([
    membership('s02', 'Team 协作空间'),
    membership('s03', 'Team 品牌素材库'),
    membership('s04', 'LUMEN 官方素材')
  ])
  vi.mocked(transferApi.add).mockResolvedValue('t99')
  vi.mocked(transferApi.getVO).mockResolvedValue({
    id: 't99', pictureId: 'p34', userId: 'u01', transferType: 'MOVE', reviewStatus: 0, status: 0
  })
})

describe('TransferDialog', () => {
  it('offers the public library and other spaces, excluding and deduplicating the source space', async () => {
    const wrapper = mountDialog()
    await flushPromises()

    expect(spaceApi.listPage).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u01' }))
    expect(spaceUserApi.listMy).toHaveBeenCalled()
    expect(wrapper.find('[data-test="transfer-target-public"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="transfer-target-s01"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="transfer-target-s03"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="transfer-target-s04"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="transfer-target-s02"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-test^="transfer-target-"]')).toHaveLength(4)
  })

  it('does not offer the public library when the picture already belongs to it', async () => {
    const wrapper = mountDialog(publicPicture)
    await flushPromises()

    expect(wrapper.find('[data-test="transfer-target-public"]').exists()).toBe(false)
  })

  it('excludes read-only teams and reports an immediate move from the user’s private space', async () => {
    vi.mocked(spaceUserApi.listMy).mockResolvedValue([
      membership('s02', '设计组'),
      { ...membership('s03', '只读组'), spaceRole: 'viewer' }
    ])
    vi.mocked(transferApi.getVO).mockResolvedValue({
      id: 't99', pictureId: 'p34', userId: 'u01', transferType: 'MOVE',
      sourceSpaceId: 's01', targetSpaceId: 's02', reviewStatus: 1, status: 1
    })
    const wrapper = mountDialog({ ...transferPicture, spaceId: 's01', userId: 'u01' })
    await flushPromises()
    expect(wrapper.find('[data-test="transfer-target-s03"]').exists()).toBe(false)
    await wrapper.get('[data-test="transfer-target-s02"]').trigger('click')
    expect(wrapper.get('[data-test="transfer-submit"]').text()).toContain('移动')
    expect(wrapper.text()).not.toContain('需管理员审核')
    await wrapper.get('[data-test="transfer-form"]').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toContain('已移动')
    expect(wrapper.text()).not.toContain('待审核')
    expect(wrapper.emitted('submitted')?.[0]).toEqual(['t99', expect.objectContaining({ status: 1 })])
  })

  it('filters targets by space name', async () => {
    const wrapper = mountDialog()
    await flushPromises()

    await wrapper.get('[data-test="transfer-search"]').setValue('品牌')
    await flushPromises()

    expect(wrapper.find('[data-test="transfer-target-s03"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="transfer-target-s01"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="transfer-target-public"]').exists()).toBe(false)
  })

  it('submits to the public library without a targetSpaceId and shows the pending record', async () => {
    const wrapper = mountDialog()
    await flushPromises()

    await wrapper.get('[data-test="transfer-target-public"]').trigger('click')
    await wrapper.get('[data-test="transfer-form"]').trigger('submit')
    await flushPromises()

    expect(transferApi.add).toHaveBeenCalledWith({
      pictureId: 'p34',
      targetSpaceId: undefined,
      transferType: 'MOVE'
    })
    const success = wrapper.get('[data-test="transfer-dialog-success"]')
    expect(success.text()).toContain('待审核')
    expect(success.text()).toContain('t99')
    expect(wrapper.emitted('submitted')).toEqual([['t99', expect.objectContaining({ reviewStatus: 0 })]])
  })

  it('submits to the selected space with its targetSpaceId', async () => {
    const wrapper = mountDialog()
    await flushPromises()

    await wrapper.get('[data-test="transfer-target-s03"]').trigger('click')
    await wrapper.get('[data-test="transfer-form"]').trigger('submit')
    await flushPromises()

    expect(transferApi.add).toHaveBeenCalledWith({
      pictureId: 'p34',
      targetSpaceId: 's03',
      transferType: 'MOVE'
    })
  })

  it('shows the API error and keeps the dialog open when submission fails', async () => {
    vi.mocked(transferApi.add).mockRejectedValue(new Error('空间额度已满'))
    const wrapper = mountDialog()
    await flushPromises()

    await wrapper.get('[data-test="transfer-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('空间额度已满')
    expect(wrapper.emitted('submitted')).toBeUndefined()
  })

  it('emits close when cancelled', async () => {
    const wrapper = mountDialog()
    await flushPromises()

    await wrapper.get('[data-test="transfer-cancel"]').trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
