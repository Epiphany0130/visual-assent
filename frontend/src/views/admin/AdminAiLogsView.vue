<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { aiApi } from '@/api/ai'
import type { AiTaskLogQueryRequest, AiTaskLogVO } from '@/api/types'
import AdminPager from '@/components/admin/AdminPager.vue'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'

const PAGE_SIZE = 10

const STATUS_LABELS: Record<number, string> = {
  0: '待生成',
  1: '生成中',
  2: '成功',
  3: '失败',
  4: '已放弃'
}

const tasks = ref<AiTaskLogVO[]>([])
const total = ref(0)
const current = ref(1)
const loading = ref(false)
const error = ref<string | null>(null)

const userQuery = ref('')
const statusQuery = ref('')
const searchQuery = ref('')

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function statusLabel(status?: number): string {
  return STATUS_LABELS[status ?? 0] ?? '未知'
}

function statusClass(status?: number): string {
  if (status === 2) return 'ai-log-status--success'
  if (status === 3) return 'ai-log-status--failed'
  if (status === 4) return 'ai-log-status--discarded'
  return 'ai-log-status--pending'
}

function userName(task: AiTaskLogVO): string {
  return task.userName || task.userAccount || task.userId
}

function formatTime(iso?: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function formatCost(costTime?: number): string {
  if (!costTime || costTime <= 0) return '—'
  if (costTime >= 1000) return `${(costTime / 1000).toFixed(1)} s`
  return `${costTime} ms`
}

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const query: AiTaskLogQueryRequest = {
      current: current.value,
      pageSize: PAGE_SIZE,
      userId: userQuery.value.trim() || undefined,
      status: statusQuery.value === '' ? undefined : Number(statusQuery.value),
      searchText: searchQuery.value.trim() || undefined
    }
    const page = await aiApi.adminListTasks(query)
    tasks.value = page.records
    total.value = page.total
    current.value = page.current
  } catch (cause) {
    error.value = toMessage(cause, '生图日志加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

function search(): void {
  current.value = 1
  void load()
}

function clearFilters(): void {
  userQuery.value = ''
  statusQuery.value = ''
  searchQuery.value = ''
  current.value = 1
  void load()
}

function goPage(page: number): void {
  if (page < 1 || page > pageCount.value || page === current.value) return
  current.value = page
  void load()
}

onMounted(() => {
  void load()
})
</script>

<template>
  <section
    class="admin-page"
    data-test="admin-ai-logs-page"
  >
    <header class="admin-head">
      <div>
        <p class="eyebrow">
          ADMIN / AI LOGS
        </p>
        <h1 class="admin-title">
          生图日志
        </h1>
        <p class="admin-lead">
          查看全站 AI 生图任务、生成状态、保存结果与耗时；普通用户和空间成员看不到这些记录。
        </p>
      </div>
    </header>

    <form
      class="admin-filter"
      data-test="ai-log-filter-form"
      @submit.prevent="search"
    >
      <label class="admin-field">
        <span>用户 ID</span>
        <input
          v-model="userQuery"
          data-test="ai-log-user"
          type="search"
          placeholder="搜索用户"
        >
      </label>
      <label class="admin-field">
        <span>任务状态</span>
        <select
          v-model="statusQuery"
          data-test="ai-log-status"
        >
          <option value="">
            全部状态
          </option>
          <option value="0">
            待生成
          </option>
          <option value="1">
            生成中
          </option>
          <option value="2">
            成功
          </option>
          <option value="3">
            失败
          </option>
          <option value="4">
            已放弃
          </option>
        </select>
      </label>
      <label class="admin-field">
        <span>Prompt / 错误</span>
        <input
          v-model="searchQuery"
          data-test="ai-log-search"
          type="search"
          placeholder="搜索 prompt 或错误信息"
        >
      </label>
      <div class="ai-log-filter__actions">
        <button
          type="submit"
          class="admin-btn admin-btn--primary"
          data-test="ai-log-search-submit"
        >
          搜索
        </button>
        <button
          type="button"
          class="admin-btn"
          @click="clearFilters"
        >
          清除
        </button>
      </div>
    </form>

    <AppSkeleton
      v-if="loading"
      variant="list"
      :rows="4"
    />
    <AppError
      v-else-if="error"
      :message="error"
      @retry="load"
    />
    <div
      v-else-if="!tasks.length"
      data-test="ai-logs-empty"
    >
      <AppEmpty
        title="暂无生图日志"
        description="用户发起 AI 生图后，任务会出现在这里。"
      />
    </div>

    <div
      v-else
      class="ai-log-table-wrap"
    >
      <table class="admin-table">
        <thead>
          <tr>
            <th>任务 ID</th>
            <th>用户</th>
            <th>Prompt</th>
            <th>状态</th>
            <th>结果</th>
            <th>耗时</th>
            <th>创建时间</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="task in tasks"
            :key="task.id"
            :data-test="`ai-log-row-${task.id}`"
          >
            <td class="ai-log-id">
              {{ task.id }}
            </td>
            <td class="ai-log-user">
              {{ userName(task) }}
            </td>
            <td>
              <p class="ai-log-prompt">
                {{ task.originalPrompt || '—' }}
              </p>
              <p
                v-if="task.optimizedPrompt && task.optimizedPrompt !== task.originalPrompt"
                class="ai-log-optimized"
              >
                优化：{{ task.optimizedPrompt }}
              </p>
            </td>
            <td>
              <span
                class="ai-log-status"
                :class="statusClass(task.status)"
                :data-test="`ai-log-status-${task.id}`"
              >
                {{ statusLabel(task.status) }}
              </span>
            </td>
            <td>
              <img
                v-if="task.imageUrl && task.status !== 4"
                class="ai-log-thumb"
                :src="task.imageUrl"
                :alt="task.originalPrompt"
                loading="lazy"
              >
              <RouterLink
                v-if="task.pictureId"
                class="ai-log-link"
                data-test="ai-log-picture-link"
                :to="{ name: 'picture', params: { id: task.pictureId } }"
              >
                查看图片
              </RouterLink>
              <span
                v-else
                class="ai-log-muted"
              >未入库</span>
              <p
                v-if="task.errorMsg"
                class="ai-log-error"
              >
                {{ task.errorMsg }}
              </p>
            </td>
            <td>{{ formatCost(task.costTime) }}</td>
            <td>{{ formatTime(task.createTime) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <AdminPager
      v-if="pageCount > 1 && !loading && !error"
      :current="current"
      :page-count="pageCount"
      @change="goPage"
    />
  </section>
</template>

<style scoped lang="scss">
.ai-log-filter__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

.ai-log-id {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--haze);
}

.ai-log-user {
  white-space: nowrap;
}

.ai-log-prompt {
  max-width: 360px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--bone);
}

.ai-log-optimized {
  max-width: 360px;
  margin-top: 4px;
  overflow: hidden;
  font-size: 11px;
  color: var(--haze);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-log-status {
  display: inline-block;
  padding: 3px 9px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.08em;
  border-radius: var(--radius-pill);
}

.ai-log-status--success {
  color: var(--volt);
  border: 1px solid color-mix(in srgb, var(--volt) 45%, transparent);
}

.ai-log-status--failed {
  color: var(--ember);
  border: 1px solid color-mix(in srgb, var(--ember) 45%, transparent);
}

.ai-log-status--discarded {
  color: var(--haze);
  border: 1px solid var(--ash);
}

.ai-log-status--pending {
  color: var(--dusk);
  border: 1px solid color-mix(in srgb, var(--dusk) 45%, transparent);
}

.ai-log-thumb {
  width: 64px;
  height: 48px;
  object-fit: cover;
  border-radius: 6px;
}

.ai-log-link {
  display: block;
  margin-top: 4px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--dusk);
  text-decoration: underline;
}

.ai-log-muted {
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--haze);
}

.ai-log-error {
  max-width: 220px;
  margin-top: 4px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--ember);
}
</style>
