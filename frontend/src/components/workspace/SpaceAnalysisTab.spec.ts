import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  CategoryAnalysis,
  SizeAnalysis,
  TagAnalysis,
  UsageAnalysis,
  UserAnalysis
} from '@/api/types'
import SpaceAnalysisTab from './SpaceAnalysisTab.vue'
import { analyzeApi } from '@/api/analyze'
import { createChart } from '@/utils/charts'

vi.mock('@/api/analyze', () => ({
  analyzeApi: {
    usage: vi.fn(),
    category: vi.fn(),
    tag: vi.fn(),
    size: vi.fn(),
    user: vi.fn()
  }
}))

vi.mock('@/utils/charts', () => ({
  createChart: vi.fn(() => ({ setOption: vi.fn(), dispose: vi.fn() })),
  disposeChart: vi.fn()
}))

const usage: UsageAnalysis = {
  usedSize: 420_000,
  maxSize: 104_857_600,
  sizeUsageRatio: 0.004,
  usedCount: 1,
  maxCount: 100,
  countUsageRatio: 0.01
}

const categories: CategoryAnalysis[] = [
  { category: '模板', count: 3, totalSize: 1_200_000 },
  { category: '电商', count: 1, totalSize: 420_000 }
]

const tags: TagAnalysis[] = [
  { tag: '热门', count: 3 },
  { tag: '创意', count: 2 }
]

const sizes: SizeAnalysis[] = [
  { sizeRange: '0-1MB', count: 3 },
  { sizeRange: '1-5MB', count: 1 }
]

const users: UserAnalysis[] = [
  { period: '2026-01-01', count: 2 },
  { period: '2026-01-02', count: 3 }
]

function resetDefaults(): void {
  vi.mocked(analyzeApi.usage).mockResolvedValue(usage)
  vi.mocked(analyzeApi.category).mockResolvedValue(categories)
  vi.mocked(analyzeApi.tag).mockResolvedValue(tags)
  vi.mocked(analyzeApi.size).mockResolvedValue(sizes)
  vi.mocked(analyzeApi.user).mockResolvedValue(users)
}

async function mountTab(spaceId = 's01') {
  const wrapper = mount(SpaceAnalysisTab, { props: { spaceId } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  resetDefaults()
})

describe('SpaceAnalysisTab', () => {
  it('loads the five blocks concurrently with the space id and day dimension', () => {
    const wrapper = mount(SpaceAnalysisTab, { props: { spaceId: 's01' } })

    expect(analyzeApi.usage).toHaveBeenCalledWith({ spaceId: 's01' })
    expect(analyzeApi.category).toHaveBeenCalledWith({ spaceId: 's01' })
    expect(analyzeApi.tag).toHaveBeenCalledWith({ spaceId: 's01' })
    expect(analyzeApi.size).toHaveBeenCalledWith({ spaceId: 's01' })
    expect(analyzeApi.user).toHaveBeenCalledWith({ spaceId: 's01', timeDimension: 'day' })

    wrapper.unmount()
  })

  it('renders the usage progress bars and four charts with titles', async () => {
    const wrapper = await mountTab()

    expect(wrapper.get('[data-test="analysis-usage"]').text()).toContain('1 / 100 张')
    expect(wrapper.get('[data-test="analysis-usage"]').text()).toContain('MB')
    expect(wrapper.findAll('[data-test="chart-title"]')).toHaveLength(5)
    expect(wrapper.findAll('[data-test="chart-canvas"]')).toHaveLength(4)
    expect(wrapper.find('[data-test="chart-empty"]').exists()).toBe(false)
    expect(createChart).toHaveBeenCalledTimes(4)
  })

  it('shows five empty states and never creates a chart when all data is empty', async () => {
    vi.mocked(analyzeApi.usage).mockResolvedValue({
      usedSize: 0,
      maxSize: 104_857_600,
      sizeUsageRatio: 0,
      usedCount: 0,
      maxCount: 100,
      countUsageRatio: 0
    })
    vi.mocked(analyzeApi.category).mockResolvedValue([])
    vi.mocked(analyzeApi.tag).mockResolvedValue([])
    vi.mocked(analyzeApi.size).mockResolvedValue([])
    vi.mocked(analyzeApi.user).mockResolvedValue([])

    const wrapper = await mountTab()

    expect(wrapper.get('[data-test="analysis-usage-empty"]').text()).toContain('暂无')
    expect(wrapper.findAll('[data-test="chart-empty"]')).toHaveLength(4)
    expect(wrapper.findAll('[data-test="chart-title"]')).toHaveLength(5)
    expect(createChart).not.toHaveBeenCalled()
  })

  it('only reloads the user activity when switching week and month', async () => {
    const wrapper = await mountTab()

    await wrapper.get('[data-test="analysis-range-week"]').trigger('click')
    await flushPromises()

    expect(analyzeApi.user).toHaveBeenCalledTimes(2)
    expect(analyzeApi.user).toHaveBeenLastCalledWith({ spaceId: 's01', timeDimension: 'week' })
    expect(analyzeApi.usage).toHaveBeenCalledTimes(1)
    expect(analyzeApi.category).toHaveBeenCalledTimes(1)
    expect(analyzeApi.tag).toHaveBeenCalledTimes(1)
    expect(analyzeApi.size).toHaveBeenCalledTimes(1)

    await wrapper.get('[data-test="analysis-range-month"]').trigger('click')
    await flushPromises()

    expect(analyzeApi.user).toHaveBeenCalledTimes(3)
    expect(analyzeApi.user).toHaveBeenLastCalledWith({ spaceId: 's01', timeDimension: 'month' })
    expect(wrapper.get('[data-test="analysis-range-month"]').attributes('aria-pressed')).toBe('true')
  })

  it('keeps the other blocks when usage fails and recovers on retry', async () => {
    vi.mocked(analyzeApi.usage).mockRejectedValueOnce(new Error('用量加载失败'))

    const wrapper = await mountTab()

    expect(wrapper.get('[data-test="analysis-usage-error"]').text()).toContain('用量加载失败')
    expect(wrapper.findAll('[data-test="chart-canvas"]')).toHaveLength(4)

    await wrapper.get('[data-test="analysis-usage-error"] button').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-test="analysis-usage"]').text()).toContain('1 / 100 张')
  })

  it('keeps the other blocks when user activity fails and recovers on retry', async () => {
    vi.mocked(analyzeApi.user).mockRejectedValueOnce(new Error('上传行为加载失败'))

    const wrapper = await mountTab()

    expect(wrapper.get('[data-test="analysis-user-error"]').text()).toContain('上传行为加载失败')
    expect(wrapper.findAll('[data-test="chart-canvas"]')).toHaveLength(3)

    await wrapper.get('[data-test="analysis-user-error"] button').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="analysis-user-error"]').exists()).toBe(false)
    expect(analyzeApi.user).toHaveBeenLastCalledWith({ spaceId: 's01', timeDimension: 'day' })
  })
})
