<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { LogQueryRequest, LogStatus, LogVO } from '@/api/types'
import { logApi } from '@/api/logs'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import AdminPager from '@/components/admin/AdminPager.vue'
import { formatOperationDetail } from '@/utils/logs'

const PAGE_SIZE = 10

const OPERATION_TYPES = [
  'upload',
  'download',
  'delete',
  'edit',
  'share',
  'search',
  'permission_change',
  'approve',
  'login',
  'logout'
] as const

const OPERATION_LABELS: Record<string, string> = {
  upload: '上传',
  download: '下载',
  delete: '删除',
  edit: '编辑',
  share: '分享',
  search: '搜索',
  permission_change: '权限变更',
  approve: '审批',
  login: '登录',
  logout: '登出'
}

const TARGET_TYPES = ['picture', 'space', 'space_user', 'user'] as const

const TARGET_TYPE_LABELS: Record<string, string> = {
  picture: '图片',
  space: '空间',
  space_user: '空间成员',
  user: '用户'
}

const STATUS_LABELS: Record<number, string> = {
  0: '失败',
  1: '成功',
  2: '待审批'
}

const logs = ref<LogVO[]>([])
const total = ref(0)
const current = ref(1)
const loading = ref(false)
const error = ref<string | null>(null)

const userIdQuery = ref('')
const userNameQuery = ref('')
const operationTypeFilter = ref('')
const targetTypeFilter = ref('')
const targetNameQuery = ref('')
const spaceIdQuery = ref('')
const statusFilter = ref('')
const searchTextQuery = ref('')

const detailTarget = ref<LogVO | null>(null)

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function operationLabel(operationType?: string): string {
  if (!operationType) return '—'
  return OPERATION_LABELS[operationType] ?? operationType
}

function targetTypeLabel(targetType?: string): string {
  if (!targetType) return '—'
  return TARGET_TYPE_LABELS[targetType] ?? targetType
}

function statusLabel(status?: number): string {
  return STATUS_LABELS[status ?? -1] ?? '未知'
}

function statusClass(status?: number): string {
  if (status === 1) return 'log-status--success'
  if (status === 0) return 'log-status--failed'
  if (status === 2) return 'log-status--pending'
  return 'log-status--unknown'
}

function formatTime(value?: string): string {
  if (!value) return '—'
  return value.slice(0, 16).replace('T', ' ')
}

function detailSummary(raw?: string): string {
  const compact = formatOperationDetail(raw).replace(/\s+/g, ' ').trim()
  return compact.length > 48 ? `${compact.slice(0, 48)}…` : compact
}

function buildQuery(): LogQueryRequest {
  return {
    current: current.value,
    pageSize: PAGE_SIZE,
    userId: userIdQuery.value.trim() || undefined,
    userName: userNameQuery.value.trim() || undefined,
    operationType: operationTypeFilter.value || undefined,
    targetType: targetTypeFilter.value || undefined,
    targetName: targetNameQuery.value.trim() || undefined,
    spaceId: spaceIdQuery.value.trim() || undefined,
    status:
      statusFilter.value === ''
        ? undefined
        : (Number(statusFilter.value) as LogStatus),
    searchText: searchTextQuery.value.trim() || undefined
  }
}

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const page = await logApi.listPage(buildQuery())
    logs.value = page.records
    total.value = page.total
    current.value = page.current
  } catch (cause) {
    error.value = toMessage(cause, '日志列表加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

function search(): void {
  current.value = 1
  void load()
}

function clearFilters(): void {
  userIdQuery.value = ''
  userNameQuery.value = ''
  operationTypeFilter.value = ''
  targetTypeFilter.value = ''
  targetNameQuery.value = ''
  spaceIdQuery.value = ''
  statusFilter.value = ''
  searchTextQuery.value = ''
  current.value = 1
  void load()
}

function goPage(page: number): void {
  if (page < 1 || page > pageCount.value || page === current.value) return
  current.value = page
  void load()
}

function openDetail(log: LogVO): void {
  detailTarget.value = log
}

onMounted(() => {
  void load()
})
</script>

<template>
  <section
    class="admin-page"
    data-test="admin-logs-page"
  >
    <header class="admin-head">
      <div>
        <p class="eyebrow">
          ADMIN / LOGS
        </p>
        <h1 class="admin-title">
          操作日志
        </h1>
        <p class="admin-lead">
          按用户、操作、对象、空间与状态检索管理端审计记录；点击任意行查看格式化详情。
        </p>
      </div>
    </header>

    <form
      class="admin-filter"
      data-test="log-filter-form"
      @submit.prevent="search"
    >
      <label class="admin-field">
        <span>用户 ID</span>
        <input
          v-model="userIdQuery"
          data-test="log-search-user-id"
          type="search"
          placeholder="搜索用户 ID"
        >
      </label>
      <label class="admin-field">
        <span>用户名</span>
        <input
          v-model="userNameQuery"
          data-test="log-search-user-name"
          type="search"
          placeholder="搜索用户名"
        >
      </label>
      <label class="admin-field">
        <span>操作类型</span>
        <select
          v-model="operationTypeFilter"
          data-test="log-operation-filter"
        >
          <option value="">
            全部操作
          </option>
          <option
            v-for="type in OPERATION_TYPES"
            :key="type"
            :value="type"
          >
            {{ OPERATION_LABELS[type] }}
          </option>
        </select>
      </label>
      <label class="admin-field">
        <span>对象类型</span>
        <select
          v-model="targetTypeFilter"
          data-test="log-target-filter"
        >
          <option value="">
            全部对象
          </option>
          <option
            v-for="type in TARGET_TYPES"
            :key="type"
            :value="type"
          >
            {{ TARGET_TYPE_LABELS[type] }}
          </option>
        </select>
      </label>
      <label class="admin-field">
        <span>对象名称</span>
        <input
          v-model="targetNameQuery"
          data-test="log-search-target-name"
          type="search"
          placeholder="搜索对象名称"
        >
      </label>
      <label class="admin-field">
        <span>空间 ID</span>
        <input
          v-model="spaceIdQuery"
          data-test="log-search-space"
          type="search"
          placeholder="搜索空间 ID"
        >
      </label>
      <label class="admin-field">
        <span>状态</span>
        <select
          v-model="statusFilter"
          data-test="log-status-filter"
        >
          <option value="">
            全部状态
          </option>
          <option value="0">
            失败
          </option>
          <option value="1">
            成功
          </option>
          <option value="2">
            待审批
          </option>
        </select>
      </label>
      <label class="admin-field log-field--wide">
        <span>搜索词</span>
        <input
          v-model="searchTextQuery"
          data-test="log-search-text"
          type="search"
          placeholder="搜索用户、操作、对象或状态"
        >
      </label>
      <div class="log-filter__actions">
        <button
          type="submit"
          class="admin-btn admin-btn--primary"
          data-test="log-search-submit"
        >
          搜索
        </button>
        <button
          type="button"
          class="admin-btn"
          data-test="log-filter-clear"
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
      v-else-if="!logs.length"
      data-test="logs-empty"
    >
      <AppEmpty
        title="没有匹配的操作日志"
        description="调整筛选条件后重试，已填写的条件会保留。"
      />
    </div>

    <div
      v-else
      class="log-table-wrap"
    >
      <table class="admin-table">
        <thead>
          <tr>
            <th>时间</th>
            <th>用户</th>
            <th>操作</th>
            <th>对象</th>
            <th>IP</th>
            <th>状态</th>
            <th>详情</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="log in logs"
            :key="log.id"
            class="log-row"
            :data-test="`log-row-${log.id}`"
            tabindex="0"
            @click="openDetail(log)"
            @keydown.enter="openDetail(log)"
          >
            <td class="log-time">
              {{ formatTime(log.operationTime) }}
            </td>
            <td>
              <p>{{ log.userName || '—' }}</p>
              <p class="log-meta">
                {{ log.userId || '—' }}
              </p>
            </td>
            <td>
              <p>{{ operationLabel(log.operationType) }}</p>
              <p class="log-meta">
                {{ log.operationType || '—' }}
              </p>
            </td>
            <td class="log-target">
              <p>{{ log.targetName || '—' }}</p>
              <p class="log-meta">
                {{ targetTypeLabel(log.targetType) }} · {{ log.targetId || '—' }}
              </p>
            </td>
            <td class="log-ip">
              {{ log.ipAddress || '—' }}
            </td>
            <td>
              <span
                class="log-status"
                :class="statusClass(log.status)"
                :data-test="`log-status-${log.id}`"
              >
                {{ statusLabel(log.status) }}
              </span>
            </td>
            <td>
              <button
                type="button"
                class="admin-btn log-detail-btn"
                :data-test="`detail-log-${log.id}`"
                @click.stop="openDetail(log)"
              >
                详情
              </button>
              <p class="log-detail-preview">
                {{ detailSummary(log.operationDetail) }}
              </p>
            </td>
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

    <Teleport to="body">
      <div
        v-if="detailTarget"
        class="log-drawer"
        data-test="log-drawer"
      >
        <div
          class="log-drawer__overlay"
          @click="detailTarget = null"
        />
        <aside
          class="log-drawer__panel"
          role="dialog"
          aria-modal="true"
          aria-label="操作日志详情"
        >
          <header class="log-drawer__head">
            <div>
              <p class="eyebrow">
                LOG / {{ detailTarget.id }}
              </p>
              <h2 class="log-drawer__title">
                {{ detailTarget.targetName || '操作详情' }}
              </h2>
            </div>
            <button
              type="button"
              class="log-drawer__close"
              data-test="log-drawer-close"
              aria-label="关闭详情"
              @click="detailTarget = null"
            >
              ×
            </button>
          </header>

          <dl class="log-facts">
            <div class="log-facts__row">
              <dt>操作用户</dt>
              <dd>{{ detailTarget.userName || '—' }}（{{ detailTarget.userId || '—' }}）</dd>
            </div>
            <div class="log-facts__row">
              <dt>操作类型</dt>
              <dd>
                {{ operationLabel(detailTarget.operationType) }}
                <span class="log-meta">{{ detailTarget.operationType || '—' }}</span>
              </dd>
            </div>
            <div class="log-facts__row">
              <dt>对象类型</dt>
              <dd>{{ targetTypeLabel(detailTarget.targetType) }}</dd>
            </div>
            <div class="log-facts__row">
              <dt>操作对象</dt>
              <dd>{{ detailTarget.targetName || '—' }}</dd>
            </div>
            <div class="log-facts__row">
              <dt>对象 ID</dt>
              <dd>{{ detailTarget.targetId || '—' }}</dd>
            </div>
            <div class="log-facts__row">
              <dt>IP 地址</dt>
              <dd>{{ detailTarget.ipAddress || '—' }}</dd>
            </div>
            <div class="log-facts__row">
              <dt>状态</dt>
              <dd>
                <span
                  class="log-status"
                  :class="statusClass(detailTarget.status)"
                >
                  {{ statusLabel(detailTarget.status) }}
                </span>
              </dd>
            </div>
            <div class="log-facts__row">
              <dt>操作时间</dt>
              <dd>{{ formatTime(detailTarget.operationTime) }}</dd>
            </div>
          </dl>

          <section class="log-detail">
            <h3 class="log-detail__title">
              操作详情
            </h3>
            <pre
              class="log-detail__code"
              data-test="log-detail"
            >{{ formatOperationDetail(detailTarget.operationDetail) }}</pre>
          </section>
        </aside>
      </div>
    </Teleport>
  </section>
</template>

<style scoped lang="scss">
.log-filter__actions {
  display: flex;
  gap: 8px;
}

.log-field--wide {
  flex: 1 1 240px;
}

.log-table-wrap {
  overflow-x: auto;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.log-row {
  cursor: pointer;
}

.log-row:focus-visible {
  outline: 1px solid var(--volt);
  outline-offset: -1px;
}

.log-time,
.log-ip {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--haze);
  white-space: nowrap;
}

.log-meta {
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
  color: var(--dusk);
}

.log-target {
  max-width: 240px;
}

.log-target p:first-child {
  overflow-wrap: anywhere;
}

.log-status {
  display: inline-block;
  padding: 3px 8px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.08em;
  white-space: nowrap;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.log-status--success {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 45%, transparent);
}

.log-status--failed {
  color: var(--rust);
  border-color: color-mix(in srgb, var(--rust) 45%, transparent);
}

.log-status--pending {
  color: var(--haze);
}

.log-status--unknown {
  color: var(--dusk);
}

.log-detail-btn {
  padding: 4px 10px;
  font-size: 10px;
}

.log-detail-preview {
  max-width: 200px;
  margin-top: 6px;
  overflow: hidden;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--dusk);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.log-drawer {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  justify-content: flex-end;
}

.log-drawer__overlay {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--night) 72%, transparent);
}

.log-drawer__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: min(520px, 100%);
  height: 100%;
  padding: 26px;
  overflow-y: auto;
  background: var(--charcoal);
  border-left: 1px solid var(--ash);
  box-shadow: -24px 0 64px color-mix(in srgb, var(--night) 60%, transparent);
}

.log-drawer__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.log-drawer__title {
  margin-top: 6px;
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 700;
  line-height: 1.1;
  color: var(--bone);
  overflow-wrap: anywhere;
}

.log-drawer__close {
  width: 32px;
  height: 32px;
  font-size: 22px;
  line-height: 1;
  color: var(--haze);
  background: transparent;
  border: 0;
}

.log-facts {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.log-facts__row {
  display: grid;
  grid-template-columns: 88px 1fr;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid color-mix(in srgb, var(--ash) 60%, transparent);
}

.log-facts__row dt {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--dusk);
}

.log-facts__row dd {
  font-size: 13px;
  line-height: 1.6;
  color: var(--bone);
  overflow-wrap: anywhere;
}

.log-detail__title {
  margin-bottom: 8px;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--dusk);
}

.log-detail__code {
  max-height: 360px;
  padding: 14px;
  overflow: auto;
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.6;
  color: var(--bone);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 8px;
}

@media (max-width: 760px) {
  .log-drawer__panel {
    width: 100%;
  }

  .log-facts__row {
    grid-template-columns: 72px 1fr;
  }
}
</style>
