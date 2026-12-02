import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SpaceVO, UsageAnalysis, UserAnalysis } from '@/api/types'
import AnalysisChart from '@/components/workspace/AnalysisChart.vue'
import { analyzeApi } from '@/api/analyze'
import { createChart } from '@/utils/charts'
import AdminAnalyzeView from './AdminAnalyzeView.vue'

vi.mock('@/api/analyze', () => ({
  analyzeApi: {
    usage: vi.fn(),
    category: vi.fn(),
    tag: vi.fn(),
    size: vi.fn(),
    user: vi.fn(),
    rank: vi.fn()
  }
}))

vi.mock('@/utils/charts', () => ({
  createChart: vi.fn(() => ({ setOption: vi.fn(), dispose: vi.fn() })),
  disposeChart: vi.fn()
}))

const spaces: SpaceVO[] = [
  { id: 's01', spaceName: 'Demo 私人空间', totalSize: 100, totalCount: 1 },
  { id: 's03', spaceName: 'Team 品牌素材库', totalSize: 900, totalCount: 3 },
  { id: 's02', spaceName: 'Team 协作空间', totalSize: 400, totalCount: 2 }
]

const usage: UsageAnalysis = {
  usedSize: 1_400,
  maxSize: 2_048,
  sizeUsageRatio: 0.68,
  usedCount: 6,
  maxCount: 10,
  countUsageRatio: 0.6
}

const activity: UserAnalysis[] = [
  { period: '2026-01-01', count: 2 },
  { period: '2026-01-02', count: 4 }
]

function resetDefaults(): void {
  vi.mocked(analyzeApi.rank).mockResolvedValue(spaces)
  vi.mocked(analyzeApi.usage).mockResolvedValue(usage)
  vi.mocked(analyzeApi.user).mockResolvedValue(activity)
}

async function mountView() {
  const wrapper = mount(AdminAnalyzeView)
  await flushPromises()
  return wrapper
}

interface ChartOptionShape {
  xAxis: { data: string[] }
  series: Array<{ data: number[] }>
}

function chartOption(
  wrapper: Awaited<ReturnType<typeof mountView>>,
  title: string
): ChartOptionShape | null {
  const chart = wrapper
    .findAllComponents(AnalysisChart)
    .find((component) => component.props('title') === title)
  if (!chart) throw new Error(`chart not found: ${title}`)
  return chart.props('option') as ChartOptionShape | null
}

beforeEach(() => {
  vi.clearAllMocks()
  resetDefaults()
})

describe('AdminAnalyzeView', () => {
  it('loads the global rank, usage and upload activity with queryAll on mount', async () => {
    const wrapper = await mountView()

    expect(analyzeApi.rank).toHaveBeenCalledWith(5)
    expect(analyzeApi.usage).toHaveBeenCalledWith({ spaceId: '', queryAll: true })
    expect(analyzeApi.user).toHaveBeenCalledWith({
      spaceId: '',
      queryAll: true,
      timeDimension: 'day'
    })

    expect(wrapper.find('[data-test="admin-analyze-page"]').exists()).toBe(true)
    expect(wrapper.get('[data-test="analyze-usage"]').text()).toContain('6 / 10 张')
  })

  it('sorts the rank option by totalSize descending', async () => {
    const wrapper = await mountView()
    const option = chartOption(wrapper, '空间容量排行')

    expect(option).not.toBeNull()
    expect(option?.xAxis.data).toEqual([
      'Team 品牌素材库',
      'Team 协作空间',
      'Demo 私人空间'
    ])
    expect(option?.series[0].data).toEqual([900, 400, 100])
  })

  it('requests the rank again when topN changes and keeps chart option filled', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="analyze-topn"]').setValue('10')
    await flushPromises()

    expect(analyzeApi.rank).toHaveBeenLastCalledWith(10)
    expect(chartOption(wrapper, '空间容量排行')).not.toBeNull()
    expect(wrapper.get('[data-test="analyze-topn"]').element).toHaveProperty('value', '10')
  })

  it('re-requests upload activity with the month dimension', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="analyze-range-month"]').trigger('click')
    await flushPromises()

    expect(analyzeApi.user).toHaveBeenLastCalledWith({
      spaceId: '',
      queryAll: true,
      timeDimension: 'month'
    })
    expect(chartOption(wrapper, '全站上传行为')).not.toBeNull()
  })

  it('shows empty states without creating charts when every response is empty', async () => {
    vi.mocked(analyzeApi.rank).mockResolvedValue([])
    vi.mocked(analyzeApi.usage).mockResolvedValue({
      usedSize: 0,
      maxSize: 2_048,
      sizeUsageRatio: 0,
      usedCount: 0,
      maxCount: 10,
      countUsageRatio: 0
    })
    vi.mocked(analyzeApi.user).mockResolvedValue([])

    const wrapper = await mountView()

    expect(wrapper.get('[data-test="analyze-usage-empty"]').text()).toContain('暂无')
    expect(wrapper.findAll('[data-test="chart-empty"]').length).toBe(2)
    expect(chartOption(wrapper, '空间容量排行')).toBeNull()
    expect(chartOption(wrapper, '全站上传行为')).toBeNull()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(createChart).not.toHaveBeenCalled()
  })
})
