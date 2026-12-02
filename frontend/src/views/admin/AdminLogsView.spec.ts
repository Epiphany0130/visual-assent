import { mount, flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminLogsView from './AdminLogsView.vue'
import { logApi } from '@/api/logs'
import type { LogVO } from '@/api/types'

vi.mock('@/api/logs', () => ({
  logApi: {
    listPage: vi.fn(),
    getVO: vi.fn(),
    share: vi.fn(),
    download: vi.fn()
  }
}))

const successLog: LogVO = {
  id: 'l01',
  userId: 'u01',
  userName: 'Demo 创作者',
  operationType: 'delete',
  targetType: 'picture',
  targetId: 'p01',
  targetName: '黄昏天台 · 暖调',
  ipAddress: '10.0.0.1',
  operationDetail: '{"before":{"spaceId":"s01"},"after":null}',
  status: 1,
  operationTime: '2026-01-15T10:00:00.000Z'
}

const failedLog: LogVO = {
  id: 'l02',
  userId: 'u02',
  userName: 'Team 主理人',
  operationType: 'share',
  targetType: 'space',
  targetId: 's02',
  targetName: 'Team 协作空间',
  ipAddress: '10.0.0.2',
  operationDetail: 'space quota exceeded',
  status: 0,
  operationTime: '2026-01-16T11:30:00.000Z'
}

async function mountView() {
  const wrapper = mount(AdminLogsView)
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(logApi.listPage).mockResolvedValue({
    current: 1,
    pageSize: 10,
    total: 2,
    records: [successLog, failedLog]
  })
})

describe('AdminLogsView', () => {
  it('loads the first page and renders the required log columns', async () => {
    const wrapper = await mountView()

    expect(logApi.listPage).toHaveBeenCalledWith(
      expect.objectContaining({ current: 1, pageSize: 10 })
    )
    expect(wrapper.get('thead').text()).toContain('时间')
    expect(wrapper.get('thead').text()).toContain('用户')
    expect(wrapper.get('thead').text()).toContain('操作')
    expect(wrapper.get('thead').text()).toContain('对象')
    expect(wrapper.get('thead').text()).toContain('IP')
    expect(wrapper.get('thead').text()).toContain('状态')
    expect(wrapper.get('thead').text()).toContain('详情')

    const row = wrapper.get('[data-test="log-row-l01"]')
    expect(row.text()).toContain('Demo 创作者')
    expect(row.text()).toContain('删除')
    expect(row.text()).toContain('黄昏天台 · 暖调')
    expect(row.text()).toContain('10.0.0.1')
    expect(row.text()).toContain('成功')
  })

  it('submits every supported filter to the api', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="log-search-user-id"]').setValue('u01')
    await wrapper.get('[data-test="log-search-user-name"]').setValue('Demo')
    await wrapper.get('[data-test="log-operation-filter"]').setValue('delete')
    await wrapper.get('[data-test="log-target-filter"]').setValue('picture')
    await wrapper.get('[data-test="log-search-target-name"]').setValue('天台')
    await wrapper.get('[data-test="log-search-space"]').setValue('s01')
    await wrapper.get('[data-test="log-status-filter"]').setValue('0')
    await wrapper.get('[data-test="log-search-text"]').setValue('暖调')
    await wrapper.get('[data-test="log-filter-form"]').trigger('submit')
    await flushPromises()

    expect(logApi.listPage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        current: 1,
        pageSize: 10,
        userId: 'u01',
        userName: 'Demo',
        operationType: 'delete',
        targetType: 'picture',
        targetName: '天台',
        spaceId: 's01',
        status: 0,
        searchText: '暖调'
      })
    )
  })

  it('keeps the filter bar visible while showing the empty state', async () => {
    vi.mocked(logApi.listPage).mockResolvedValue({
      current: 1,
      pageSize: 10,
      total: 0,
      records: []
    })

    const wrapper = await mountView()

    expect(wrapper.get('[data-test="logs-empty"]').text()).toContain('没有匹配')
    expect(wrapper.find('[data-test="log-filter-form"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="log-operation-filter"]').exists()).toBe(true)
  })

  it('opens a drawer with actor, target, IP, time, status and formatted detail', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="log-row-l01"]').trigger('click')

    const drawer = wrapper.get('[data-test="log-drawer"]')
    expect(drawer.text()).toContain('Demo 创作者')
    expect(drawer.text()).toContain('黄昏天台 · 暖调')
    expect(drawer.text()).toContain('10.0.0.1')
    expect(drawer.text()).toContain('2026-01-15 10:00')
    expect(drawer.text()).toContain('成功')
    expect(wrapper.get('[data-test="log-detail"]').text()).toContain('"before": {')
    expect(wrapper.get('[data-test="log-detail"]').text()).toContain('"spaceId": "s01"')
  })

  it('requests the next page through the shared pager', async () => {
    vi.mocked(logApi.listPage).mockResolvedValue({
      current: 1,
      pageSize: 10,
      total: 15,
      records: [successLog]
    })

    const wrapper = await mountView()

    await wrapper.get('button[aria-label="下一页"]').trigger('click')
    await flushPromises()

    expect(logApi.listPage).toHaveBeenLastCalledWith(
      expect.objectContaining({ current: 2, pageSize: 10 })
    )
  })
})
