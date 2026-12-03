<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { analyzeApi } from '@/api/analyze'
import type { SpaceVO, TimeDimension, UsageAnalysis, UserAnalysis } from '@/api/types'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import AnalysisChart from '@/components/workspace/AnalysisChart.vue'
import type { EChartsOption } from '@/utils/charts'

const TOP_N_OPTIONS = [5, 10, 20] as const
const CHART_COLORS = ['#C8FF2E', '#E8894A', '#9A958C', '#B8532A', '#ECE6DC']
const AXIS_LABEL = { color: '#9A958C', fontSize: 10 }
const SPLIT_LINE = { lineStyle: { color: '#24272D' } }

const topN = ref<number>(5)
const timeDimension = ref<TimeDimension>('day')

const rankedSpaces = ref<SpaceVO[]>([])
const usage = ref<UsageAnalysis | null>(null)
const userActivity = ref<UserAnalysis[]>([])

const rankLoading = ref(false)
const usageLoading = ref(false)
const userLoading = ref(false)

const rankError = ref<string | null>(null)
const usageError = ref<string | null>(null)
const userError = ref<string | null>(null)

let generation = 0
let rankRequest = 0
let userRequest = 0

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function formatPercent(value: number): string {
  return `${Math.round(Number.isFinite(value) ? value : 0)}%`
}

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

const hasUsage = computed(
  () => Boolean(usage.value && ((usage.value.usedCount ?? 0) > 0 || (usage.value.usedSize ?? 0) > 0))
)

const countPercent = computed(() => {
  const current = usage.value
  if (!current || !current.maxCount) return 0
  return Math.min(100, Math.max(0, (current.countUsageRatio ?? current.usedCount / current.maxCount) * 100))
})

const sizePercent = computed(() => {
  const current = usage.value
  if (!current || !current.maxSize) return 0
  return Math.min(100, Math.max(0, (current.sizeUsageRatio ?? current.usedSize / current.maxSize) * 100))
})

/** 后端可能返回未排序结果，视图统一按占用容量降序，保证排行图口径一致。 */
const sortedSpaces = computed(() =>
  [...rankedSpaces.value].sort((a, b) => (b.totalSize ?? 0) - (a.totalSize ?? 0))
)

const rankOption = computed<EChartsOption | null>(() => {
  if (!sortedSpaces.value.length) return null
  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
    xAxis: {
      type: 'category',
      data: sortedSpaces.value.map((space) => space.spaceName),
      axisLabel: {
        ...AXIS_LABEL,
        interval: 0,
        rotate: sortedSpaces.value.length > 5 ? 30 : 0
      }
    },
    yAxis: {
      type: 'value',
      axisLabel: AXIS_LABEL,
      splitLine: SPLIT_LINE
    },
    series: [
      {
        name: '占用容量',
        type: 'bar',
        barMaxWidth: 26,
        itemStyle: { color: CHART_COLORS[0] },
        data: sortedSpaces.value.map((space) => space.totalSize ?? 0)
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

async function loadRank(): Promise<void> {
  const request = ++rankRequest
  rankLoading.value = true
  rankError.value = null
  try {
    const data = await analyzeApi.rank(topN.value)
    if (request !== rankRequest) return
    rankedSpaces.value = data ?? []
  } catch (cause) {
    if (request !== rankRequest) return
    rankError.value = toMessage(cause, '空间排行加载失败，请稍后重试')
  } finally {
    if (request === rankRequest) rankLoading.value = false
  }
}

async function loadUsage(): Promise<void> {
  const current = generation
  usageLoading.value = true
  usageError.value = null
  try {
    // 全站用量不绑定单个空间：spaceId 传空字符串，靠 queryAll 通过后端 guard。
    const data = await analyzeApi.usage({ spaceId: '', queryAll: true })
    if (current !== generation) return
    usage.value = data ?? null
  } catch (cause) {
    if (current !== generation) return
    usageError.value = toMessage(cause, '全站用量加载失败，请稍后重试')
  } finally {
    if (current === generation) usageLoading.value = false
  }
}

async function loadUser(): Promise<void> {
  const request = ++userRequest
  userLoading.value = true
  userError.value = null
  try {
    const data = await analyzeApi.user({
      spaceId: '',
      queryAll: true,
      timeDimension: timeDimension.value
    })
    if (request !== userRequest) return
    userActivity.value = data ?? []
  } catch (cause) {
    if (request !== userRequest) return
    userError.value = toMessage(cause, '全站上传行为加载失败，请稍后重试')
  } finally {
    if (request === userRequest) userLoading.value = false
  }
}

watch(topN, () => {
  void loadRank()
})

watch(timeDimension, () => {
  void loadUser()
})

generation += 1
void loadRank()
void loadUsage()
void loadUser()

onBeforeUnmount(() => {
  generation += 1
  rankRequest += 1
  userRequest += 1
})
</script>

<template>
  <section
    class="admin-page"
    data-test="admin-analyze-page"
  >
    <header class="admin-head">
      <div>
        <p class="eyebrow">
          ADMIN / ANALYZE
        </p>
        <h1 class="admin-title">
          全站分析
        </h1>
        <p class="admin-lead">
          汇总全站空间容量排行、总用量与上传行为，按天 / 周 / 月观察平台节奏。
        </p>
      </div>
      <label class="admin-field admin-analyze__topn">
        <span>排行数量</span>
        <select
          v-model.number="topN"
          data-test="analyze-topn"
        >
          <option
            v-for="option in TOP_N_OPTIONS"
            :key="option"
            :value="option"
          >
            Top {{ option }}
          </option>
        </select>
      </label>
    </header>

    <section
      class="admin-block"
      data-test="analyze-usage"
    >
      <h3
        class="admin-block__title"
        data-test="analyze-usage-title"
      >
        全站用量
      </h3>
      <AppSkeleton
        v-if="usageLoading"
        data-test="analyze-usage-loading"
        variant="list"
        :rows="2"
      />
      <div
        v-else-if="usageError"
        data-test="analyze-usage-error"
      >
        <AppError
          :message="usageError"
          @retry="loadUsage"
        />
      </div>
      <div
        v-else-if="!hasUsage"
        data-test="analyze-usage-empty"
      >
        <AppEmpty
          title="暂无全站用量"
          description="全站还没有可分析的图片，上传后即可看到总用量。"
        />
      </div>
      <div
        v-else
        class="admin-usage"
      >
        <div class="admin-usage__metric">
          <div class="admin-usage__head">
            <span>图片数量</span>
            <span v-if="usage?.maxCount">{{ usage.usedCount }} / {{ usage.maxCount }} 张 · {{ formatPercent(countPercent) }}</span>
            <span v-else>{{ usage?.usedCount ?? 0 }} 张 · 全站</span>
          </div>
          <div
            v-if="usage?.maxCount"
            class="admin-usage__track"
            role="progressbar"
            aria-label="全站图片数量使用率"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(countPercent)"
          >
            <span
              class="admin-usage__fill admin-usage__fill--count"
              :style="{ width: `${countPercent}%` }"
            />
          </div>
        </div>
        <div class="admin-usage__metric">
          <div class="admin-usage__head">
            <span>存储容量</span>
            <span v-if="usage?.maxSize">{{ formatSize(usage.usedSize) }} / {{ formatSize(usage.maxSize) }} · {{ formatPercent(sizePercent) }}</span>
            <span v-else>{{ formatSize(usage?.usedSize) }} · 全站</span>
          </div>
          <div
            v-if="usage?.maxSize"
            class="admin-usage__track"
            role="progressbar"
            aria-label="全站存储容量使用率"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(sizePercent)"
          >
            <span
              class="admin-usage__fill admin-usage__fill--size"
              :style="{ width: `${sizePercent}%` }"
            />
          </div>
        </div>
      </div>
    </section>

    <section
      class="admin-block"
      data-test="analyze-rank"
    >
      <AppSkeleton
        v-if="rankLoading"
        data-test="analyze-rank-loading"
        variant="list"
        :rows="2"
      />
      <div
        v-else-if="rankError"
        data-test="analyze-rank-error"
      >
        <AppError
          :message="rankError"
          @retry="loadRank"
        />
      </div>
      <AnalysisChart
        v-else
        title="空间容量排行"
        :option="rankOption"
        empty-text="暂无空间排行数据"
      />
    </section>

    <section
      class="admin-block"
      data-test="analyze-user"
    >
      <AppSkeleton
        v-if="userLoading"
        data-test="analyze-user-loading"
        variant="list"
        :rows="2"
      />
      <div
        v-else-if="userError"
        data-test="analyze-user-error"
      >
        <AppError
          :message="userError"
          @retry="loadUser"
        />
      </div>
      <AnalysisChart
        v-else
        title="全站上传行为"
        :option="userOption"
        empty-text="暂无上传记录"
      />
      <div
        class="admin-analyze__ranges"
        role="group"
        aria-label="全站上传行为时间维度"
      >
        <button
          type="button"
          data-test="analyze-range-day"
          :aria-pressed="timeDimension === 'day'"
          :class="{ 'admin-analyze__range--active': timeDimension === 'day' }"
          @click="timeDimension = 'day'"
        >
          按天
        </button>
        <button
          type="button"
          data-test="analyze-range-week"
          :aria-pressed="timeDimension === 'week'"
          :class="{ 'admin-analyze__range--active': timeDimension === 'week' }"
          @click="timeDimension = 'week'"
        >
          按周
        </button>
        <button
          type="button"
          data-test="analyze-range-month"
          :aria-pressed="timeDimension === 'month'"
          :class="{ 'admin-analyze__range--active': timeDimension === 'month' }"
          @click="timeDimension = 'month'"
        >
          按月
        </button>
      </div>
    </section>
  </section>
</template>

<style scoped lang="scss">
.admin-analyze__topn {
  min-width: 140px;
}

.admin-block {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 18px;
  background: color-mix(in srgb, var(--charcoal) 60%, transparent);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.admin-block__title {
  font-family: var(--font-display);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--bone);
}

.admin-usage {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.admin-usage__metric {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.admin-usage__head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.06em;
  color: var(--haze);
}

.admin-usage__track {
  width: 100%;
  height: 8px;
  overflow: hidden;
  background: var(--ash);
  border-radius: var(--radius-pill);
}

.admin-usage__fill {
  display: block;
  height: 100%;
  border-radius: var(--radius-pill);
}

.admin-usage__fill--count {
  background: var(--volt);
}

.admin-usage__fill--size {
  background: var(--dusk);
}

.admin-analyze__ranges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.admin-analyze__ranges button {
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

.admin-analyze__ranges button:hover {
  color: var(--bone);
  border-color: var(--haze);
}

.admin-analyze__ranges .admin-analyze__range--active {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 45%, transparent);
}
</style>
