import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminAiLogsView from './AdminAiLogsView.vue'
import { aiApi } from '@/api/ai'
import type { AiTaskLogVO } from '@/api/types'

vi.mock('@/api/ai', () => ({
  aiApi: {
    adminListTasks: vi.fn()
  }
}))

const saved: AiTaskLogVO = {
  id: 'ai001',
  userId: 'u01',
  userName: 'Demo 创作者',
  originalPrompt: '黄昏天台上的霓虹招牌',
  optimizedPrompt: '黄昏天台上的霓虹招牌，电影感光线',
  status: 2,
  imageUrl: '/mock/pictures/p01.jpg',
  pictureId: 'p01',
  costTime: 48200,
  createTime: '2026-12-02T09:15:00.000Z'
}

const discarded: AiTaskLogVO = {
  id: 'ai005',
  userId: 'u03',
  userName: 'LUMEN Admin',
  originalPrompt: '一张过度拥挤的票根收藏图',
  status: 4,
  costTime: 46600,
  createTime: '2026-12-02T13:40:00.000Z'
}

async function mountView() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/admin/ai-logs', name: 'admin-ai-logs', component: { template: '<div />' } },
      { path: '/p/:id', name: 'picture', component: { template: '<div />' } }
    ]
  })
  await router.push('/admin/ai-logs')
  await router.isReady()
  const wrapper = mount(AdminAiLogsView, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(aiApi.adminListTasks).mockResolvedValue({
    current: 1,
    pageSize: 10,
    total: 2,
    records: [saved, discarded]
  })
})

describe('AdminAiLogsView', () => {
  it('loads AI generation logs with prompts, users and statuses', async () => {
    const wrapper = await mountView()

    expect(aiApi.adminListTasks).toHaveBeenCalledWith(
      expect.objectContaining({ current: 1, pageSize: 10 })
    )
    expect(wrapper.text()).toContain('黄昏天台上的霓虹招牌')
    expect(wrapper.text()).toContain('Demo 创作者')
    expect(wrapper.get('[data-test="ai-log-status-ai001"]').text()).toContain('成功')
    expect(wrapper.get('[data-test="ai-log-status-ai005"]').text()).toContain('已放弃')
    expect(wrapper.get('[data-test="ai-log-picture-link"]').attributes('href')).toBe('/p/p01')
  })

  it('passes user, status and keyword filters to the api', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="ai-log-user"]').setValue('u01')
    await wrapper.get('[data-test="ai-log-status"]').setValue('3')
    await wrapper.get('[data-test="ai-log-search"]').setValue('超时')
    await wrapper.get('[data-test="ai-log-filter-form"]').trigger('submit')
    await flushPromises()

    expect(aiApi.adminListTasks).toHaveBeenLastCalledWith({
      current: 1,
      pageSize: 10,
      userId: 'u01',
      status: 3,
      searchText: '超时'
    })
  })

  it('shows an empty state when there are no logs', async () => {
    vi.mocked(aiApi.adminListTasks).mockResolvedValue({
      current: 1,
      pageSize: 10,
      total: 0,
      records: []
    })
    const wrapper = await mountView()

    expect(wrapper.get('[data-test="ai-logs-empty"]').text()).toContain('暂无生图日志')
  })

  it('shows a load error and retries', async () => {
    vi.mocked(aiApi.adminListTasks).mockRejectedValueOnce(new Error('日志加载失败'))
    const wrapper = await mountView()

    expect(wrapper.get('[role="alert"]').text()).toContain('日志加载失败')

    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('黄昏天台上的霓虹招牌')
  })
})
