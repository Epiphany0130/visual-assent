<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  createChart,
  disposeChart,
  type ECharts,
  type EChartsOption
} from '@/utils/charts'

const props = withDefaults(
  defineProps<{
    title: string
    option: EChartsOption | null
    emptyText?: string
  }>(),
  { emptyText: '暂无数据' }
)

const chartEl = ref<HTMLElement | null>(null)
let chart: ECharts | null = null

function teardown(): void {
  if (!chart) return
  disposeChart(chart)
  chart = null
}

async function render(): Promise<void> {
  if (!props.option) {
    teardown()
    return
  }
  // option 从空态切回数据时容器刚被 v-if 挂载，需要等 DOM 就绪再初始化。
  await nextTick()
  if (!props.option || !chartEl.value) return
  if (!chart) chart = createChart(chartEl.value)
  chart.setOption(props.option, true)
}

watch(
  () => props.option,
  () => {
    void render()
  }
)

onMounted(() => {
  void render()
})

onBeforeUnmount(teardown)
</script>

<template>
  <section class="analysis-chart">
    <h3
      class="analysis-chart__title"
      data-test="chart-title"
    >
      {{ title }}
    </h3>
    <div
      v-if="option"
      ref="chartEl"
      class="analysis-chart__canvas"
      data-test="chart-canvas"
    />
    <div
      v-else
      class="analysis-chart__empty"
      data-test="chart-empty"
    >
      {{ emptyText }}
    </div>
  </section>
</template>

<style scoped lang="scss">
.analysis-chart {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.analysis-chart__title {
  font-family: var(--font-display);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--bone);
}

.analysis-chart__canvas {
  width: 100%;
  height: 240px;
}

.analysis-chart__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 240px;
  font-size: 13px;
  color: var(--haze);
  border: 1px dashed var(--ash);
  border-radius: var(--radius-card);
}
</style>
