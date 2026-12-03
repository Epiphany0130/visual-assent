<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type {
  PictureTransferVO,
  TransferQueryRequest,
  TransferReviewStatus
} from '@/api/types'
import { transferApi } from '@/api/transfers'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import AdminPager from '@/components/admin/AdminPager.vue'

type TransferTab = 'pending' | 'all'

const PAGE_SIZE = 10

const REVIEW_LABELS: Record<number, string> = {
  0: '待审核',
  1: '已通过',
  2: '已拒绝'
}

const route = useRoute()
const router = useRouter()

const activeTab = ref<TransferTab>(route.query.tab === 'all' ? 'all' : 'pending')
const transfers = ref<PictureTransferVO[]>([])
const total = ref(0)
const current = ref(1)
const loading = ref(false)
const error = ref<string | null>(null)
const successMessage = ref('')

const pictureQuery = ref('')
const sourceSpaceQuery = ref('')
const targetSpaceQuery = ref('')
const userQuery = ref('')
const reviewFilter = ref('')

const detailTarget = ref<PictureTransferVO | null>(null)

const reviewOpen = ref(false)
const reviewingTransfer = ref<PictureTransferVO | null>(null)
const reviewStatus = ref<1 | 2>(1)
const reviewMessage = ref('')
const reviewSubmitting = ref(false)
const reviewError = ref('')

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function reviewLabel(status?: number): string {
  return REVIEW_LABELS[status ?? 0] ?? '待审核'
}

function reviewClass(status?: number): string {
  if (status === 1) return 'transfer-status--approved'
  if (status === 2) return 'transfer-status--rejected'
  return 'transfer-status--pending'
}

function executionLabel(status?: number): string {
  return status === 1 ? '已执行' : '未执行'
}

function pictureName(transfer: PictureTransferVO | null): string {
  if (!transfer) return '—'
  return transfer.picture?.name || transfer.pictureId
}

function spaceLabel(spaceId?: string, space?: PictureTransferVO['sourceSpace']): string {
  if (space?.spaceName) return `${space.spaceName}（${spaceId}）`
  if (spaceId) return `${spaceId}（不存在）`
  return '公共图库'
}

function userLabel(transfer: PictureTransferVO): string {
  return transfer.user?.userName || transfer.userId
}

function formatTime(value?: string): string {
  if (!value) return '—'
  return value.slice(0, 16).replace('T', ' ')
}

function buildQuery(): TransferQueryRequest {
  return {
    current: current.value,
    pageSize: PAGE_SIZE,
    pictureId: pictureQuery.value.trim() || undefined,
    sourceSpaceId: sourceSpaceQuery.value.trim() || undefined,
    targetSpaceId: targetSpaceQuery.value.trim() || undefined,
    userId: userQuery.value.trim() || undefined,
    reviewStatus:
      activeTab.value === 'all' && reviewFilter.value !== ''
        ? (Number(reviewFilter.value) as TransferReviewStatus)
        : undefined
  }
}

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const query = buildQuery()
    const page =
      activeTab.value === 'pending'
        ? await transferApi.pendingPage(query)
        : await transferApi.listPage(query)
    transfers.value = page.records
    total.value = page.total
    current.value = page.current
  } catch (cause) {
    error.value = toMessage(cause, '流转列表加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

function search(): void {
  current.value = 1
  successMessage.value = ''
  void load()
}

function clearFilters(): void {
  pictureQuery.value = ''
  sourceSpaceQuery.value = ''
  targetSpaceQuery.value = ''
  userQuery.value = ''
  reviewFilter.value = ''
  current.value = 1
  successMessage.value = ''
  void load()
}

function switchTab(tab: TransferTab): void {
  if (tab === activeTab.value) return
  void router.replace({ query: { ...route.query, tab } })
}

function goPage(page: number): void {
  if (page < 1 || page > pageCount.value || page === current.value) return
  current.value = page
  void load()
}

function openDetail(transfer: PictureTransferVO): void {
  detailTarget.value = transfer
}

function openReview(transfer: PictureTransferVO, status: 1 | 2): void {
  reviewingTransfer.value = transfer
  reviewStatus.value = status
  reviewMessage.value = ''
  reviewError.value = ''
  reviewOpen.value = true
}

function closeReview(): void {
  if (reviewSubmitting.value) return
  reviewOpen.value = false
}

async function submitReview(): Promise<void> {
  const target = reviewingTransfer.value
  if (!target || reviewSubmitting.value) return
  const message = reviewMessage.value.trim()
  if (reviewStatus.value === 2 && !message) {
    reviewError.value = '拒绝时必须填写审核意见'
    return
  }
  reviewSubmitting.value = true
  reviewError.value = ''
  try {
    await transferApi.review({
      transferId: target.id,
      reviewStatus: reviewStatus.value,
      reviewMessage: message || undefined
    })
    reviewOpen.value = false
    successMessage.value = reviewStatus.value === 1 ? '流转申请已通过' : '流转申请已拒绝'
    await load()
  } catch (cause) {
    // 后端失败（目标空间删除、额度不足、图片不存在）时保留原状态，仅提示原因。
    reviewError.value = toMessage(cause, '审核失败，请稍后重试')
  } finally {
    reviewSubmitting.value = false
  }
}

watch(
  () => route.query.tab,
  (value) => {
    const next: TransferTab = value === 'all' ? 'all' : 'pending'
    if (next === activeTab.value) return
    activeTab.value = next
    current.value = 1
    successMessage.value = ''
    void load()
  }
)

onMounted(() => {
  void load()
})
</script>

<template>
  <section
    class="admin-page"
    data-test="admin-transfers-page"
  >
    <header class="admin-head">
      <div>
        <p class="eyebrow">
          ADMIN / TRANSFERS
        </p>
        <h1 class="admin-title">
          流转审批
        </h1>
        <p class="admin-lead">
          审批图片流转申请，核对源空间、目标空间与发起人；失败时记录保持待审状态。
        </p>
      </div>
    </header>

    <div
      class="transfer-tabs"
      role="tablist"
      aria-label="流转审批视图"
    >
      <button
        type="button"
        role="tab"
        class="transfer-tab"
        :class="{ 'transfer-tab--active': activeTab === 'pending' }"
        :aria-selected="activeTab === 'pending'"
        data-test="transfer-tab-pending"
        @click="switchTab('pending')"
      >
        待审核
      </button>
      <button
        type="button"
        role="tab"
        class="transfer-tab"
        :class="{ 'transfer-tab--active': activeTab === 'all' }"
        :aria-selected="activeTab === 'all'"
        data-test="transfer-tab-all"
        @click="switchTab('all')"
      >
        全部记录
      </button>
    </div>

    <form
      class="admin-filter"
      data-test="transfer-filter-form"
      @submit.prevent="search"
    >
      <label class="admin-field">
        <span>图片 ID</span>
        <input
          v-model="pictureQuery"
          data-test="transfer-search-picture"
          type="search"
          placeholder="搜索图片 ID"
        >
      </label>
      <label class="admin-field">
        <span>源空间 ID</span>
        <input
          v-model="sourceSpaceQuery"
          data-test="transfer-search-source"
          type="search"
          placeholder="搜索源空间"
        >
      </label>
      <label class="admin-field">
        <span>目标空间 ID</span>
        <input
          v-model="targetSpaceQuery"
          data-test="transfer-search-target"
          type="search"
          placeholder="搜索目标空间"
        >
      </label>
      <label class="admin-field">
        <span>发起人 ID</span>
        <input
          v-model="userQuery"
          data-test="transfer-search-user"
          type="search"
          placeholder="搜索发起人"
        >
      </label>
      <label
        v-if="activeTab === 'all'"
        class="admin-field"
      >
        <span>审核状态</span>
        <select
          v-model="reviewFilter"
          data-test="transfer-review-filter"
        >
          <option value="">
            全部状态
          </option>
          <option value="0">
            待审核
          </option>
          <option value="1">
            已通过
          </option>
          <option value="2">
            已拒绝
          </option>
        </select>
      </label>
      <div class="transfer-filter__actions">
        <button
          type="submit"
          class="admin-btn admin-btn--primary"
          data-test="transfer-search-submit"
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

    <p
      v-if="successMessage"
      class="admin-success"
      role="status"
      data-test="transfer-success"
    >
      {{ successMessage }}
    </p>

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
      v-else-if="!transfers.length"
      data-test="transfers-empty"
    >
      <AppEmpty
        :title="activeTab === 'pending' ? '没有待审核的流转' : '没有匹配的流转记录'"
        :description="activeTab === 'pending' ? '新的流转申请会出现在这里。' : '换一个筛选条件再试试。'"
      />
    </div>

    <div
      v-else
      class="transfer-table-wrap"
    >
      <table class="admin-table">
        <thead>
          <tr>
            <th>图片</th>
            <th>源空间</th>
            <th>目标空间</th>
            <th>发起人</th>
            <th>状态</th>
            <th>时间</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="transfer in transfers"
            :key="transfer.id"
            :data-test="`transfer-row-${transfer.id}`"
          >
            <td>
              <div class="transfer-picture">
                <img
                  v-if="transfer.picture?.thumbnailUrl || transfer.picture?.url"
                  class="transfer-thumb"
                  :src="transfer.picture?.thumbnailUrl || transfer.picture?.url"
                  :alt="pictureName(transfer)"
                  loading="lazy"
                >
                <div>
                  <p class="transfer-picture__name">
                    {{ pictureName(transfer) }}
                  </p>
                  <p class="transfer-picture__id">
                    {{ transfer.pictureId }}
                  </p>
                </div>
              </div>
            </td>
            <td class="transfer-space">
              {{ spaceLabel(transfer.sourceSpaceId, transfer.sourceSpace) }}
            </td>
            <td class="transfer-space">
              {{ spaceLabel(transfer.targetSpaceId, transfer.targetSpace) }}
            </td>
            <td>
              <p>{{ userLabel(transfer) }}</p>
              <p class="transfer-user-id">
                {{ transfer.userId }}
              </p>
            </td>
            <td>
              <span
                class="transfer-status"
                :class="reviewClass(transfer.reviewStatus)"
                :data-test="`transfer-status-${transfer.id}`"
              >
                {{ reviewLabel(transfer.reviewStatus) }}
              </span>
            </td>
            <td class="transfer-time">
              {{ formatTime(transfer.createTime) }}
            </td>
            <td>
              <div class="transfer-actions">
                <button
                  type="button"
                  class="admin-btn transfer-action"
                  :data-test="`detail-transfer-${transfer.id}`"
                  @click="openDetail(transfer)"
                >
                  详情
                </button>
                <template v-if="transfer.reviewStatus === 0">
                  <button
                    type="button"
                    class="admin-btn transfer-action transfer-action--approve"
                    :data-test="`approve-transfer-${transfer.id}`"
                    @click="openReview(transfer, 1)"
                  >
                    通过
                  </button>
                  <button
                    type="button"
                    class="admin-btn transfer-action transfer-action--reject"
                    :data-test="`reject-transfer-${transfer.id}`"
                    @click="openReview(transfer, 2)"
                  >
                    拒绝
                  </button>
                </template>
              </div>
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
        class="transfer-drawer"
        data-test="transfer-drawer"
      >
        <div
          class="transfer-drawer__overlay"
          @click="detailTarget = null"
        />
        <aside
          class="transfer-drawer__panel"
          role="dialog"
          aria-modal="true"
          aria-label="流转详情"
        >
          <header class="transfer-drawer__head">
            <div>
              <p class="eyebrow">
                TRANSFER / {{ detailTarget.id }}
              </p>
              <h2 class="transfer-drawer__title">
                {{ pictureName(detailTarget) }}
              </h2>
            </div>
            <button
              type="button"
              class="transfer-dialog__close"
              data-test="transfer-drawer-close"
              aria-label="关闭详情"
              @click="detailTarget = null"
            >
              ×
            </button>
          </header>

          <img
            v-if="detailTarget.picture?.url"
            class="transfer-drawer__image"
            :src="detailTarget.picture?.url"
            :alt="pictureName(detailTarget)"
          >

          <dl class="transfer-facts">
            <div class="transfer-facts__row">
              <dt>图片</dt>
              <dd>{{ pictureName(detailTarget) }}</dd>
            </div>
            <div class="transfer-facts__row">
              <dt>图片 ID</dt>
              <dd>{{ detailTarget.pictureId }}</dd>
            </div>
            <div class="transfer-facts__row">
              <dt>源空间</dt>
              <dd>{{ spaceLabel(detailTarget.sourceSpaceId, detailTarget.sourceSpace) }}</dd>
            </div>
            <div class="transfer-facts__row">
              <dt>目标空间</dt>
              <dd>{{ spaceLabel(detailTarget.targetSpaceId, detailTarget.targetSpace) }}</dd>
            </div>
            <div class="transfer-facts__row">
              <dt>发起人</dt>
              <dd>{{ userLabel(detailTarget) }}（{{ detailTarget.userId }}）</dd>
            </div>
            <div class="transfer-facts__row">
              <dt>流转类型</dt>
              <dd>{{ detailTarget.transferType || '—' }}</dd>
            </div>
            <div class="transfer-facts__row">
              <dt>流转原因</dt>
              <dd>{{ detailTarget.reason || '—' }}</dd>
            </div>
            <div class="transfer-facts__row">
              <dt>审核状态</dt>
              <dd>{{ reviewLabel(detailTarget.reviewStatus) }}</dd>
            </div>
            <div class="transfer-facts__row">
              <dt>审核意见</dt>
              <dd>{{ detailTarget.reviewMessage || '—' }}</dd>
            </div>
            <div class="transfer-facts__row">
              <dt>执行状态</dt>
              <dd>{{ executionLabel(detailTarget.status) }}</dd>
            </div>
            <div class="transfer-facts__row">
              <dt>发起时间</dt>
              <dd>{{ formatTime(detailTarget.createTime) }}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="reviewOpen"
        class="transfer-dialog"
        data-test="transfer-review-dialog"
      >
        <div
          class="transfer-dialog__overlay"
          @click="closeReview"
        />
        <form
          class="transfer-dialog__panel"
          data-test="transfer-review-form"
          role="dialog"
          aria-modal="true"
          aria-label="审核流转"
          @submit.prevent="submitReview"
        >
          <header class="transfer-dialog__head">
            <div>
              <p class="eyebrow">
                REVIEW / {{ reviewingTransfer?.id }}
              </p>
              <h2 class="transfer-dialog__title">
                {{ reviewStatus === 1 ? '通过流转申请' : '拒绝流转申请' }}
              </h2>
            </div>
            <button
              type="button"
              class="transfer-dialog__close"
              aria-label="关闭审核"
              :disabled="reviewSubmitting"
              @click="closeReview"
            >
              ×
            </button>
          </header>

          <p class="transfer-dialog__hint">
            {{ pictureName(reviewingTransfer) }}：
            {{ spaceLabel(reviewingTransfer?.sourceSpaceId, reviewingTransfer?.sourceSpace) }}
            →
            {{ spaceLabel(reviewingTransfer?.targetSpaceId, reviewingTransfer?.targetSpace) }}
          </p>

          <label class="admin-field">
            <span>审核结果</span>
            <select
              v-model.number="reviewStatus"
              data-test="transfer-review-status"
              :disabled="reviewSubmitting"
            >
              <option :value="1">
                通过
              </option>
              <option :value="2">
                拒绝
              </option>
            </select>
          </label>
          <label class="admin-field">
            <span>审核意见{{ reviewStatus === 2 ? '（必填）' : '（可选）' }}</span>
            <textarea
              v-model="reviewMessage"
              data-test="transfer-review-message"
              rows="3"
              :disabled="reviewSubmitting"
            />
          </label>

          <p
            v-if="reviewError"
            class="transfer-dialog__error"
            role="alert"
            data-test="transfer-review-error"
          >
            {{ reviewError }}
          </p>

          <footer class="transfer-dialog__actions">
            <button
              type="button"
              class="admin-btn"
              data-test="transfer-review-cancel"
              :disabled="reviewSubmitting"
              @click="closeReview"
            >
              取消
            </button>
            <button
              type="submit"
              class="admin-btn admin-btn--primary"
              data-test="transfer-review-submit"
              :disabled="reviewSubmitting"
            >
              {{ reviewSubmitting ? '提交中…' : '提交审核' }}
            </button>
          </footer>
        </form>
      </div>
    </Teleport>
  </section>
</template>

<style scoped lang="scss">
.transfer-tabs {
  display: inline-flex;
  gap: 6px;
  align-self: flex-start;
  padding: 4px;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.transfer-tab {
  padding: 8px 18px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--haze);
  background: transparent;
  border: 0;
  border-radius: var(--radius-pill);
}

.transfer-tab:hover {
  color: var(--bone);
}

.transfer-tab--active {
  color: var(--night);
  background: var(--volt);
}

.transfer-filter__actions {
  display: flex;
  gap: 8px;
}

.transfer-table-wrap {
  overflow-x: auto;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.transfer-picture {
  display: flex;
  align-items: center;
  gap: 10px;
}

.transfer-thumb {
  width: 56px;
  height: 40px;
  object-fit: cover;
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 6px;
}

.transfer-picture__name {
  font-size: 13px;
  color: var(--bone);
}

.transfer-picture__id,
.transfer-user-id {
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
  color: var(--dusk);
}

.transfer-space {
  max-width: 200px;
  font-size: 12px;
  color: var(--haze);
}

.transfer-time {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--haze);
  white-space: nowrap;
}

.transfer-status {
  display: inline-block;
  padding: 3px 8px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.08em;
  white-space: nowrap;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.transfer-status--pending {
  color: var(--haze);
}

.transfer-status--approved {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 45%, transparent);
}

.transfer-status--rejected {
  color: var(--rust);
  border-color: color-mix(in srgb, var(--rust) 45%, transparent);
}

.transfer-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.transfer-action {
  padding: 4px 10px;
  font-size: 10px;
}

.transfer-action--approve:hover:not(:disabled) {
  color: var(--volt);
  border-color: var(--volt);
}

.transfer-action--reject:hover:not(:disabled) {
  color: var(--rust);
  border-color: var(--rust);
}

.transfer-drawer {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  justify-content: flex-end;
}

.transfer-drawer__overlay {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--night) 72%, transparent);
}

.transfer-drawer__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: min(460px, 100%);
  height: 100%;
  padding: 26px;
  overflow-y: auto;
  background: var(--charcoal);
  border-left: 1px solid var(--ash);
  box-shadow: -24px 0 64px color-mix(in srgb, var(--night) 60%, transparent);
}

.transfer-drawer__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.transfer-drawer__title {
  margin-top: 6px;
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 700;
  line-height: 1.1;
  color: var(--bone);
}

.transfer-drawer__image {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.transfer-facts {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.transfer-facts__row {
  display: grid;
  grid-template-columns: 88px 1fr;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid color-mix(in srgb, var(--ash) 60%, transparent);
}

.transfer-facts__row dt {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--dusk);
}

.transfer-facts__row dd {
  font-size: 13px;
  line-height: 1.6;
  color: var(--bone);
  overflow-wrap: anywhere;
}

.transfer-dialog {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  padding: 24px;
}

.transfer-dialog__overlay {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--night) 72%, transparent);
}

.transfer-dialog__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: min(520px, 100%);
  max-height: min(760px, 92vh);
  padding: 28px;
  overflow-y: auto;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
  box-shadow: 0 24px 64px color-mix(in srgb, var(--night) 80%, transparent);
}

.transfer-dialog__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.transfer-dialog__title {
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 700;
  color: var(--bone);
}

.transfer-dialog__close {
  width: 32px;
  height: 32px;
  font-size: 22px;
  line-height: 1;
  color: var(--haze);
  background: transparent;
  border: 0;
}

.transfer-dialog__hint {
  font-size: 13px;
  line-height: 1.6;
  color: var(--haze);
  overflow-wrap: anywhere;
}

.transfer-dialog__error {
  padding: 10px 12px;
  font-size: 13px;
  color: var(--bone);
  background: color-mix(in srgb, var(--rust) 22%, transparent);
  border: 1px solid color-mix(in srgb, var(--rust) 55%, transparent);
  border-radius: 6px;
}

.transfer-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 6px;
}

.transfer-dialog__panel textarea {
  width: 100%;
  padding: 10px 12px;
  font-family: var(--font-body);
  font-size: 13px;
  color: var(--bone);
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 6px;
  resize: vertical;
}

.transfer-dialog__panel textarea:focus-visible {
  border-color: var(--volt);
  outline: none;
}

@media (max-width: 760px) {
  .transfer-drawer__panel {
    width: 100%;
  }

  .transfer-facts__row {
    grid-template-columns: 72px 1fr;
  }
}
</style>
