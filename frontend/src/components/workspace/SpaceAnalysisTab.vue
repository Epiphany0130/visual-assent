<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { analyzeApi } from '@/api/analyze'
import type {
  CategoryAnalysis,
  SizeAnalysis,
  TagAnalysis,
  TimeDimension,
  UsageAnalysis,
  UserAnalysis
} from '@/api/types'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import AnalysisChart from '@/components/workspace/AnalysisChart.vue'
import type { EChartsOption } from '@/utils/charts'

const props = defineProps<{ spaceId: string }>()

const CHART_COLORS = ['#C8FF2E', '#E8894A', '#9A958C', '#B8532A', '#ECE6DC']
const AXIS_LABEL = { color: '#9A958C', fontSize: 10 }
const SPLIT_LINE = { lineStyle: { color: '#24272D' } }

const usage = ref<UsageAnalysis | null>(null)
const categories = ref<CategoryAnalysis[]>([])
const tags = ref<TagAnalysis[]>([])
const sizes = ref<SizeAnalysis[]>([])
const userActivity = ref<UserAnalysis[]>([])
const timeDimension = ref<TimeDimension>('day')

const usageLoading = ref(false)
const categoryLoading = ref(false)
const tagLoading = ref(false)
const sizeLoading = ref(false)
const userLoading = ref(false)

const usageError = ref<string | null>(null)
const categoryError = ref<string | null>(null)
const tagError = ref<string | null>(null)
const sizeError = ref<string | null>(null)
const userError = ref<string | null>(null)

let generation = 0
let userRequest = 0

const hasUsage = computed(
  () => Boolean(usage.value && ((usage.value.usedCount ?? 0) > 0 || (usage.value.usedSize ?? 0) > 0))
)

function toPercent(ratio: number | undefined, used: number | undefined, max: number | undefined): number {
  if (typeof ratio === 'number' && Number.isFinite(ratio) && ratio > 0) {
    return clampPercent(ratio <= 1 ? ratio * 100 : ratio)
  }
  if (!max || max <= 0) return 0
  return clampPercent(((used ?? 0) / max) * 100)
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0))
}

function formatPercent(value: number): string {
  return `${Math.round(value)}%`
}

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

const countPercent = computed(() =>
  toPercent(usage.value?.countUsageRatio, usage.value?.usedCount, usage.value?.maxCount)
)
const sizePercent = computed(() =>
  toPercent(usage.value?.sizeUsageRatio, usage.value?.usedSize, usage.value?.maxSize)
)

const categoryOption = computed<EChartsOption | null>(() => {
  if (!categories.value.length) return null
  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
    xAxis: {
      type: 'category',
      data: categories.value.map((item) => item.category),
      axisLabel: AXIS_LABEL
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLabel: AXIS_LABEL,
      splitLine: SPLIT_LINE
    },
    series: [
      {
        name: '图片数量',
        type: 'bar',
        barMaxWidth: 26,
        itemStyle: { color: CHART_COLORS[0] },
        data: categories.value.map((item) => item.count)
      }
    ]
  }
})

const tagOption = computed<EChartsOption | null>(() => {
  if (!tags.value.length) return null
  return {
    color: CHART_COLORS,
    tooltip: { trigger: 'item' },
    legend: {
      bottom: 0,
      textStyle: { color: AXIS_LABEL.color, fontSize: 10 }
    },
    series: [
      {
        name: '标签使用',
        type: 'pie',
        radius: ['42%', '68%'],
        center: ['50%', '44%'],
        itemStyle: { borderColor: '#0A0B0D', borderWidth: 2 },
        label: { color: '#ECE6DC', fontSize: 10 },
        data: tags.value.map((item) => ({ name: item.tag, value: item.count }))
      }
    ]
  }
})

const sizeOption = computed<EChartsOption | null>(() => {
  if (!sizes.value.length) return null
  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
    xAxis: {
      type: 'category',
      data: sizes.value.map((item) => item.sizeRange),
      axisLabel: AXIS_LABEL
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLabel: AXIS_LABEL,
      splitLine: SPLIT_LINE
    },
    series: [
      {
        name: '图片数量',
        type: 'bar',
        barMaxWidth: 26,
        itemStyle: { color: CHART_COLORS[1] },
        data: sizes.value.map((item) => item.count)
      }
    ]
  }
})

const userOption = computed<EChartsOption | null>(() => {
  if (!userActivity.value.length) return null
  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: userActivity.value.map((item) => item.period),
      axisLabel: AXIS_LABEL
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLabel: AXIS_LABEL,
      splitLine: SPLIT_LINE
    },
    series: [
      {
        name: '上传数量',
        type: 'line',
        smooth: true,
        symbolSize: 6,
        lineStyle: { color: CHART_COLORS[1] },
        itemStyle: { color: CHART_COLORS[1] },
        areaStyle: { color: 'rgba(232, 137, 74, 0.14)' },
        data: userActivity.value.map((item) => item.count)
      }
    ]
  }
})

async function loadUsage(): Promise<void> {
  const current = generation
  usageLoading.value = true
  usageError.value = null
  try {
    const data = await analyzeApi.usage({ spaceId: props.spaceId })
    if (current !== generation) return
    usage.value = data ?? null
  } catch (cause) {
    if (current !== generation) return
    usageError.value = toMessage(cause, '用量加载失败，请稍后重试')
  } finally {
    if (current === generation) usageLoading.value = false
  }
}

async function loadCategory(): Promise<void> {
  const current = generation
  categoryLoading.value = true
  categoryError.value = null
  try {
    const data = await analyzeApi.category({ spaceId: props.spaceId })
    if (current !== generation) return
    categories.value = data ?? []
  } catch (cause) {
    if (current !== generation) return
    categoryError.value = toMessage(cause, '分类加载失败，请稍后重试')
  } finally {
    if (current === generation) categoryLoading.value = false
  }
}

async function loadTag(): Promise<void> {
  const current = generation
  tagLoading.value = true
  tagError.value = null
  try {
    const data = await analyzeApi.tag({ spaceId: props.spaceId })
    if (current !== generation) return
    tags.value = data ?? []
  } catch (cause) {
    if (current !== generation) return
    tagError.value = toMessage(cause, '标签加载失败，请稍后重试')
  } finally {
    if (current === generation) tagLoading.value = false
  }
}

async function loadSize(): Promise<void> {
  const current = generation
  sizeLoading.value = true
  sizeError.value = null
  try {
    const data = await analyzeApi.size({ spaceId: props.spaceId })
    if (current !== generation) return
    sizes.value = data ?? []
  } catch (cause) {
    if (current !== generation) return
    sizeError.value = toMessage(cause, '大小分布加载失败，请稍后重试')
  } finally {
    if (current === generation) sizeLoading.value = false
  }
}

async function loadUser(): Promise<void> {
  const request = ++userRequest
  userLoading.value = true
  userError.value = null
  try {
    const data = await analyzeApi.user({
      spaceId: props.spaceId,
      timeDimension: timeDimension.value
    })
    if (request !== userRequest) return
    userActivity.value = data ?? []
  } catch (cause) {
    if (request !== userRequest) return
    userError.value = toMessage(cause, '上传行为加载失败，请稍后重试')
  } finally {
    if (request === userRequest) userLoading.value = false
  }
}

function loadAll(): void {
  void Promise.allSettled([loadUsage(), loadCategory(), loadTag(), loadSize(), loadUser()])
}

watch(
  () => props.spaceId,
  () => {
    generation += 1
    usage.value = null
    categories.value = []
    tags.value = []
    sizes.value = []
    userActivity.value = []
    loadAll()
  },
  { immediate: true }
)

watch(timeDimension, () => {
  void loadUser()
})

onBeforeUnmount(() => {
  generation += 1
  userRequest += 1
})
</script>

<template>
  <section
    class="space-analysis"
    data-test="space-analysis"
  >
    <section
      class="analysis-block analysis-block--usage"
      data-test="analysis-usage"
    >
      <h3
        class="analysis-block__title"
        data-test="chart-title"
      >
        空间用量
      </h3>
      <AppSkeleton
        v-if="usageLoading"
        data-test="analysis-usage-loading"
        variant="list"
        :rows="2"
      />
      <div
        v-else-if="usageError"
        data-test="analysis-usage-error"
      >
        <AppError
          :message="usageError"
          @retry="loadUsage"
        />
      </div>
      <div
        v-else-if="!hasUsage"
        data-test="analysis-usage-empty"
      >
        <AppEmpty
          title="暂无上传数据"
          description="这个空间还没有可分析的图片，上传后即可看到用量。"
        />
      </div>
      <div
        v-else
        class="analysis-usage"
      >
        <div class="analysis-usage__metric">
          <div class="analysis-usage__head">
            <span>图片数量</span>
            <span>{{ usage?.usedCount ?? 0 }} / {{ usage?.maxCount ?? 0 }} 张 · {{ formatPercent(countPercent) }}</span>
          </div>
          <div
            class="analysis-usage__track"
            role="progressbar"
            aria-label="图片数量使用率"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(countPercent)"
          >
            <span
              class="analysis-usage__fill analysis-usage__fill--count"
              :style="{ width: `${countPercent}%` }"
            />
          </div>
        </div>
        <div class="analysis-usage__metric">
          <div class="analysis-usage__head">
            <span>存储容量</span>
            <span>{{ formatSize(usage?.usedSize) }} / {{ formatSize(usage?.maxSize) }} · {{ formatPercent(sizePercent) }}</span>
          </div>
          <div
            class="analysis-usage__track"
            role="progressbar"
            aria-label="存储容量使用率"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(sizePercent)"
          >
            <span
              class="analysis-usage__fill analysis-usage__fill--size"
              :style="{ width: `${sizePercent}%` }"
            />
          </div>
        </div>
      </div>
    </section>

    <section
      class="analysis-block"
      data-test="analysis-category"
    >
      <AppSkeleton
        v-if="categoryLoading"
        data-test="analysis-category-loading"
        variant="list"
        :rows="2"
      />
      <div
        v-else-if="categoryError"
        data-test="analysis-category-error"
      >
        <AppError
          :message="categoryError"
          @retry="loadCategory"
        />
      </div>
      <AnalysisChart
        v-else
        title="图片分类"
        :option="categoryOption"
        empty-text="暂无分类数据"
      />
    </section>

    <section
      class="analysis-block"
      data-test="analysis-tag"
    >
      <AppSkeleton
        v-if="tagLoading"
        data-test="analysis-tag-loading"
        variant="list"
        :rows="2"
      />
      <div
        v-else-if="tagError"
        data-test="analysis-tag-error"
      >
        <AppError
          :message="tagError"
          @retry="loadTag"
        />
      </div>
      <AnalysisChart
        v-else
        title="标签分布"
        :option="tagOption"
        empty-text="暂无标签数据"
      />
    </section>

    <section
      class="analysis-block"
      data-test="analysis-size"
    >
      <AppSkeleton
        v-if="sizeLoading"
        data-test="analysis-size-loading"
        variant="list"
        :rows="2"
      />
      <div
        v-else-if="sizeError"
        data-test="analysis-size-error"
      >
        <AppError
          :message="sizeError"
          @retry="loadSize"
        />
      </div>
      <AnalysisChart
        v-else
        title="图片大小"
        :option="sizeOption"
        empty-text="暂无大小分布数据"
      />
    </section>

    <section
      class="analysis-block analysis-block--user"
      data-test="analysis-user"
    >
      <AppSkeleton
        v-if="userLoading"
        data-test="analysis-user-loading"
        variant="list"
        :rows="2"
      />
      <div
        v-else-if="userError"
        data-test="analysis-user-error"
      >
        <AppError
          :message="userError"
          @retry="loadUser"
        />
      </div>
      <AnalysisChart
        v-else
        title="上传行为"
        :option="userOption"
        empty-text="暂无上传记录"
      />
      <div
        class="analysis-user__ranges"
        role="group"
        aria-label="上传行为时间维度"
      >
        <button
          type="button"
          data-test="analysis-range-day"
          :aria-pressed="timeDimension === 'day'"
          :class="{ 'analysis-user__range--active': timeDimension === 'day' }"
          @click="timeDimension = 'day'"
        >
          按天
        </button>
        <button
          type="button"
          data-test="analysis-range-week"
          :aria-pressed="timeDimension === 'week'"
          :class="{ 'analysis-user__range--active': timeDimension === 'week' }"
          @click="timeDimension = 'week'"
        >
          按周
        </button>
        <button
          type="button"
          data-test="analysis-range-month"
          :aria-pressed="timeDimension === 'month'"
          :class="{ 'analysis-user__range--active': timeDimension === 'month' }"
          @click="timeDimension = 'month'"
        >
          按月
        </button>
      </div>
    </section>
  </section>
</template>

<style scoped lang="scss">
.space-analysis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr));
  gap: 18px;
  width: 100%;
}

.analysis-block {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 18px;
  background: color-mix(in srgb, var(--charcoal) 60%, transparent);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.analysis-block--usage,
.analysis-block--user {
  grid-column: 1 / -1;
}

.analysis-block__title {
  font-family: var(--font-display);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--bone);
}

.analysis-usage {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.analysis-usage__metric {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.analysis-usage__head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.06em;
  color: var(--haze);
}

.analysis-usage__track {
  width: 100%;
  height: 8px;
  overflow: hidden;
  background: var(--ash);
  border-radius: var(--radius-pill);
}

.analysis-usage__fill {
  display: block;
  height: 100%;
  border-radius: var(--radius-pill);
}

.analysis-usage__fill--count {
  background: var(--volt);
}

.analysis-usage__fill--size {
  background: var(--dusk);
}

.analysis-user__ranges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.analysis-user__ranges button {
  padding: 6px 14px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    border-color 0.2s ease;
}

.analysis-user__ranges button:hover {
  color: var(--bone);
  border-color: var(--haze);
}

.analysis-user__ranges .analysis-user__range--active {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 45%, transparent);
}
</style>
