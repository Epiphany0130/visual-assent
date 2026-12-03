import type { ComposeOption, ECharts } from 'echarts/core'
import type { BarSeriesOption, LineSeriesOption, PieSeriesOption } from 'echarts/charts'
import type {
  GridComponentOption,
  LegendComponentOption,
  TooltipComponentOption
} from 'echarts/components'

export type EChartsOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | PieSeriesOption
  | GridComponentOption
  | LegendComponentOption
  | TooltipComponentOption
>
export type { ECharts }

let runtimePromise: Promise<typeof import('./echarts-runtime')> | null = null

/**
 * 在指定容器上创建 ECharts 实例。
 * ECharts 运行时通过动态 import 单独成 chunk，图表首次真正渲染时才下载；
 * 仅注册分析页实际用到的柱/线/饼图与 grid/legend/tooltip，避免全量引入。
 */
export async function createChart(el: HTMLElement): Promise<ECharts> {
  runtimePromise ??= import('./echarts-runtime')
  const runtime = await runtimePromise
  return runtime.initChart(el)
}

/** 安全销毁图表实例；重复调用或空实例都被忽略。 */
export function disposeChart(chart: ECharts | null | undefined): void {
  chart?.dispose()
}
