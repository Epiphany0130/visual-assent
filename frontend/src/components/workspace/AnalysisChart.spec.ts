import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EChartsOption } from '@/utils/charts'
import AnalysisChart from './AnalysisChart.vue'
import { createChart, disposeChart } from '@/utils/charts'

vi.mock('@/utils/charts', () => ({
  createChart: vi.fn(),
  disposeChart: vi.fn()
}))

const option: EChartsOption = {
  xAxis: { type: 'category', data: ['模板'] },
  yAxis: { type: 'value' },
  series: [{ type: 'bar', data: [4] }]
}

const nextOption: EChartsOption = {
  xAxis: { type: 'category', data: ['模板', '电商'] },
  yAxis: { type: 'value' },
  series: [{ type: 'bar', data: [4, 2] }]
}

let chart: { setOption: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> }

beforeEach(() => {
  vi.clearAllMocks()
  chart = { setOption: vi.fn(), dispose: vi.fn() }
  vi.mocked(createChart).mockResolvedValue(chart as never)
})

describe('AnalysisChart', () => {
  it('creates one chart on mount and renders the option', async () => {
    const wrapper = mount(AnalysisChart, { props: { title: '图片分类', option } })
    await flushPromises()

    expect(wrapper.get('[data-test="chart-title"]').text()).toContain('图片分类')
    expect(createChart).toHaveBeenCalledTimes(1)
    expect(createChart).toHaveBeenCalledWith(
      wrapper.get('[data-test="chart-canvas"]').element
    )
    expect(chart.setOption).toHaveBeenCalledWith(option, true)
    expect(wrapper.find('[data-test="chart-empty"]').exists()).toBe(false)
  })

  it('updates the existing chart when the option changes', async () => {
    const wrapper = mount(AnalysisChart, { props: { title: '图片分类', option } })
    await flushPromises()

    await wrapper.setProps({ option: nextOption })
    await flushPromises()

    expect(createChart).toHaveBeenCalledTimes(1)
    expect(chart.setOption).toHaveBeenLastCalledWith(nextOption, true)
  })

  it('shows the empty state without creating a chart when option is null', async () => {
    const wrapper = mount(AnalysisChart, {
      props: { title: '标签分布', option: null, emptyText: '暂无标签数据' }
    })
    await flushPromises()

    expect(createChart).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="chart-empty"]').text()).toContain('暂无标签数据')
    expect(wrapper.find('[data-test="chart-canvas"]').exists()).toBe(false)
  })

  it('disposes the chart when option becomes null', async () => {
    const wrapper = mount(AnalysisChart, { props: { title: '图片分类', option } })
    await flushPromises()

    await wrapper.setProps({ option: null })
    await flushPromises()

    expect(disposeChart).toHaveBeenCalledWith(chart)
    expect(wrapper.find('[data-test="chart-empty"]').exists()).toBe(true)
  })

  it('disposes the chart on unmount', async () => {
    const wrapper = mount(AnalysisChart, { props: { title: '图片分类', option } })
    await flushPromises()

    wrapper.unmount()

    expect(disposeChart).toHaveBeenCalledWith(chart)
  })
})
