<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import type {
  PictureBatchFetchRequest,
  PictureQueryRequest,
  PictureReviewStatus,
  PictureVO
} from '@/api/types'
import { pictureApi } from '@/api/pictures'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import AdminPager from '@/components/admin/AdminPager.vue'
import SpaceUploadTab from '@/components/workspace/SpaceUploadTab.vue'

const PAGE_SIZE = 10
const MAX_BATCH_COUNT = 20
const AI_FLAG_PREFIX = 'AI 审核标记'

const route = useRoute()

const REVIEW_LABELS: Record<number, string> = {
  0: '待审核',
  1: '已通过',
  2: '已拒绝'
}

const pictures = ref<PictureVO[]>([])
const total = ref(0)
const current = ref(1)
const loading = ref(false)
const error = ref<string | null>(null)
const successMessage = ref('')
const publicUploadOpen = ref(false)

const idQuery = ref('')
const nameQuery = ref('')
const categoryQuery = ref('')
const tagsQuery = ref('')
const reviewFilter = ref('')
const aiFlaggedFilter = ref(false)
const userQuery = ref('')
const spaceQuery = ref('')
const searchQuery = ref('')

const detailTarget = ref<PictureVO | null>(null)

const editOpen = ref(false)
const editingPicture = ref<PictureVO | null>(null)
const editName = ref('')
const editIntroduction = ref('')
const editCategory = ref('')
const editTags = ref('')
const editSubmitting = ref(false)
const editError = ref('')

const reviewOpen = ref(false)
const reviewingPicture = ref<PictureVO | null>(null)
const reviewStatus = ref<PictureReviewStatus>(1)
const reviewMessage = ref('')
const reviewSubmitting = ref(false)
const reviewError = ref('')

const selectedIds = ref<string[]>([])
const allSelected = computed(
  () => pictures.value.length > 0 && pictures.value.every((picture) => selectedIds.value.includes(picture.id))
)
const batchReviewOpen = ref(false)
const batchReviewStatus = ref<PictureReviewStatus>(1)
const batchReviewMessage = ref('')
const batchReviewSubmitting = ref(false)
const batchReviewError = ref('')

const batchOpen = ref(false)
const batchSearchText = ref('')
const batchCount = ref(5)
const batchNamePrefix = ref('')
const batchSpaceId = ref('')
const batchSubmitting = ref(false)
const batchError = ref('')

const deleteTarget = ref<PictureVO | null>(null)
const deleting = ref(false)

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function parseTags(value: string): string[] {
  return value
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)
}

function reviewLabel(status?: number): string {
  return REVIEW_LABELS[status ?? 0] ?? '待审核'
}

function isAiFlagged(picture: PictureVO): boolean {
  return picture.reviewMessage?.startsWith(AI_FLAG_PREFIX) ?? false
}

function reviewClass(status?: number): string {
  if (status === 1) return 'picture-status--approved'
  if (status === 2) return 'picture-status--rejected'
  return 'picture-status--pending'
}

function uploaderName(picture: PictureVO): string {
  return picture.user?.userName || picture.userId || '未知'
}

function spaceLabel(picture: PictureVO): string {
  return picture.spaceId || '公共图库'
}

function formatSize(bytes?: number): string {
  if (!bytes) return '—'
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`
  return `${(bytes / 1024).toFixed(1)} KB`
}

function formatDimensions(picture: PictureVO): string {
  if (!picture.picWidth || !picture.picHeight) return '—'
  return `${picture.picWidth} × ${picture.picHeight}`
}

async function load(): Promise<void> {
  selectedIds.value = []
  loading.value = true
  error.value = null
  try {
    const query: PictureQueryRequest = {
      current: current.value,
      pageSize: PAGE_SIZE,
      id: idQuery.value.trim() || undefined,
      name: nameQuery.value.trim() || undefined,
      category: categoryQuery.value.trim() || undefined,
      tags: parseTags(tagsQuery.value).length ? parseTags(tagsQuery.value) : undefined,
      reviewStatus: reviewFilter.value === '' ? undefined : Number(reviewFilter.value),
      aiFlagged: aiFlaggedFilter.value || undefined,
      userId: userQuery.value.trim() || undefined,
      spaceId: spaceQuery.value.trim() || undefined,
      searchText: searchQuery.value.trim() || undefined
    }
    const page = await pictureApi.adminListPage(query)
    pictures.value = page.records
    total.value = page.total
    current.value = page.current
  } catch (cause) {
    error.value = toMessage(cause, '图片列表加载失败，请稍后重试')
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
  idQuery.value = ''
  nameQuery.value = ''
  categoryQuery.value = ''
  tagsQuery.value = ''
  reviewFilter.value = ''
  aiFlaggedFilter.value = false
  userQuery.value = ''
  spaceQuery.value = ''
  searchQuery.value = ''
  current.value = 1
  successMessage.value = ''
  void load()
}

function goPage(page: number): void {
  if (page < 1 || page > pageCount.value || page === current.value) return
  current.value = page
  void load()
}

function openDetail(picture: PictureVO): void {
  detailTarget.value = picture
}

function openEdit(picture: PictureVO): void {
  editingPicture.value = picture
  editName.value = picture.name
  editIntroduction.value = picture.introduction ?? ''
  editCategory.value = picture.category ?? ''
  editTags.value = (picture.tags ?? []).join(', ')
  editError.value = ''
  editOpen.value = true
}

async function submitEdit(): Promise<void> {
  const target = editingPicture.value
  if (!target || editSubmitting.value) return
  const name = editName.value.trim()
  if (!name) {
    editError.value = '图片名称不能为空'
    return
  }
  editSubmitting.value = true
  editError.value = ''
  try {
    const introduction = editIntroduction.value.trim()
    const category = editCategory.value.trim()
    const tags = parseTags(editTags.value)
    await pictureApi.update({ id: target.id, name, introduction, category, tags })
    target.name = name
    target.introduction = introduction
    target.category = category
    target.tags = tags
    successMessage.value = '图片信息已更新'
    editOpen.value = false
  } catch (cause) {
    editError.value = toMessage(cause, '保存失败，请稍后重试')
  } finally {
    editSubmitting.value = false
  }
}

function openReview(picture: PictureVO): void {
  reviewingPicture.value = picture
  reviewStatus.value = 1
  reviewMessage.value = ''
  reviewError.value = ''
  reviewOpen.value = true
}

async function submitReview(): Promise<void> {
  const target = reviewingPicture.value
  if (!target || reviewSubmitting.value) return
  const message = reviewMessage.value.trim()
  if (reviewStatus.value === 2 && !message) {
    reviewError.value = '拒绝时必须填写审核意见'
    return
  }
  reviewSubmitting.value = true
  reviewError.value = ''
  try {
    await pictureApi.review({
      id: target.id,
      reviewStatus: reviewStatus.value,
      reviewMessage: message || undefined
    })
    target.reviewStatus = reviewStatus.value
    target.reviewMessage = message || undefined
    successMessage.value = reviewStatus.value === 1 ? '图片已通过审核' : '图片已拒绝'
    reviewOpen.value = false
  } catch (cause) {
    reviewError.value = toMessage(cause, '审核失败，请稍后重试')
  } finally {
    reviewSubmitting.value = false
  }
}

function toggleSelectAll(): void {
  selectedIds.value = allSelected.value ? [] : pictures.value.map((picture) => picture.id)
}

function openBatchReview(status: PictureReviewStatus): void {
  if (!selectedIds.value.length) return
  batchReviewStatus.value = status
  batchReviewMessage.value = ''
  batchReviewError.value = ''
  batchReviewOpen.value = true
}

async function submitBatchReview(): Promise<void> {
  const ids = [...selectedIds.value]
  if (!ids.length || batchReviewSubmitting.value) return
  const message = batchReviewMessage.value.trim()
  if (batchReviewStatus.value === 2 && !message) {
    batchReviewError.value = '批量拒绝时必须填写审核意见'
    return
  }
  batchReviewSubmitting.value = true
  batchReviewError.value = ''
  try {
    const count = await pictureApi.batchReview({
      ids,
      reviewStatus: batchReviewStatus.value,
      reviewMessage: message || undefined
    })
    successMessage.value = `已批量${batchReviewStatus.value === 1 ? '通过' : '拒绝'} ${count} 张图片`
    batchReviewOpen.value = false
    selectedIds.value = []
    await load()
  } catch (cause) {
    batchReviewError.value = toMessage(cause, '批量审核失败，请稍后重试')
  } finally {
    batchReviewSubmitting.value = false
  }
}

function openBatchFetch(): void {
  batchSearchText.value = ''
  batchCount.value = 5
  batchNamePrefix.value = ''
  batchSpaceId.value = ''
  batchError.value = ''
  batchOpen.value = true
}

async function submitBatchFetch(): Promise<void> {
  if (batchSubmitting.value) return
  const searchText = batchSearchText.value.trim()
  if (!searchText) {
    batchError.value = '搜索关键词不能为空'
    return
  }
  const count = Math.floor(Number(batchCount.value))
  if (!Number.isFinite(count) || count < 1) {
    batchError.value = '抓取数量需为 1-20'
    return
  }
  batchSubmitting.value = true
  batchError.value = ''
  try {
    const payload: PictureBatchFetchRequest = {
      searchText,
      count: Math.min(MAX_BATCH_COUNT, count),
      namePrefix: batchNamePrefix.value.trim() || undefined,
      spaceId: batchSpaceId.value.trim() || undefined
    }
    const fetched = await pictureApi.batchFetch(payload)
    successMessage.value = `本次抓取 ${fetched} 张`
    batchOpen.value = false
    await load()
  } catch (cause) {
    batchError.value = toMessage(cause, '批量抓取失败，请稍后重试')
  } finally {
    batchSubmitting.value = false
  }
}

function requestDelete(picture: PictureVO): void {
  deleteTarget.value = picture
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value
  if (!target || deleting.value) return
  deleting.value = true
  try {
    await pictureApi.remove(target.id)
    deleteTarget.value = null
    if (detailTarget.value?.id === target.id) detailTarget.value = null
    successMessage.value = '图片已删除'
    await load()
  } catch (cause) {
    error.value = toMessage(cause, '删除图片失败，请稍后重试')
    deleteTarget.value = null
  } finally {
    deleting.value = false
  }
}

function applyQueryFilters(): void {
  const reviewStatus = route.query.reviewStatus
  reviewFilter.value =
    typeof reviewStatus === 'string' && ['0', '1', '2'].includes(reviewStatus)
      ? reviewStatus
      : ''
  aiFlaggedFilter.value = route.query.aiFlagged === '1'
}

onMounted(() => {
  applyQueryFilters()
  void load()
})

// 已在图片管理页时点击顶部提醒，只改 query 不会重新挂载，需要重新应用筛选。
watch(
  () => [route.query.reviewStatus, route.query.aiFlagged],
  () => {
    applyQueryFilters()
    current.value = 1
    void load()
  }
)
</script>

<template>
  <section
    class="admin-page"
    data-test="admin-pictures-page"
  >
    <header class="admin-head">
      <div>
        <p class="eyebrow">
          ADMIN / PICTURES
        </p>
        <h1 class="admin-title">
          图片管理
        </h1>
        <p class="admin-lead">
          浏览全站图片，维护名称、分类与标签，审核待处理内容并按关键词批量抓取素材。
        </p>
      </div>
      <div class="picture-head-actions">
        <button
          type="button"
          class="admin-btn admin-btn--primary"
          data-test="open-public-upload"
          aria-controls="public-picture-upload"
          :aria-expanded="publicUploadOpen"
          @click="publicUploadOpen = !publicUploadOpen"
        >
          上传到公共图库
        </button>
        <button
          type="button"
          class="admin-btn"
          data-test="open-batch-fetch"
          @click="openBatchFetch"
        >
          批量抓取
        </button>
      </div>
    </header>

    <div
      v-show="publicUploadOpen"
      id="public-picture-upload"
    >
      <SpaceUploadTab @uploaded="load" />
    </div>

    <form
      class="admin-filter picture-filter"
      data-test="picture-filter-form"
      @submit.prevent="search"
    >
      <label class="admin-field">
        <span>图片 ID</span>
        <input
          v-model="idQuery"
          data-test="picture-search-id"
          type="search"
          placeholder="搜索 ID"
        >
      </label>
      <label class="admin-field">
        <span>名称</span>
        <input
          v-model="nameQuery"
          data-test="picture-search-name"
          type="search"
          placeholder="搜索名称"
        >
      </label>
      <label class="admin-field">
        <span>分类</span>
        <input
          v-model="categoryQuery"
          data-test="picture-search-category"
          type="search"
          placeholder="搜索分类"
        >
      </label>
      <label class="admin-field">
        <span>标签</span>
        <input
          v-model="tagsQuery"
          data-test="picture-search-tags"
          type="search"
          placeholder="用逗号分隔"
        >
      </label>
      <label class="admin-field">
        <span>审核状态</span>
        <select
          v-model="reviewFilter"
          data-test="picture-review-filter"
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
      <label class="admin-field admin-field--checkbox">
        <input
          v-model="aiFlaggedFilter"
          data-test="picture-ai-filter"
          type="checkbox"
        >
        <span>只看 AI 标记待复核</span>
      </label>
      <label class="admin-field">
        <span>上传者 ID</span>
        <input
          v-model="userQuery"
          data-test="picture-search-user"
          type="search"
          placeholder="搜索上传者"
        >
      </label>
      <label class="admin-field">
        <span>空间 ID</span>
        <input
          v-model="spaceQuery"
          data-test="picture-search-space"
          type="search"
          placeholder="留空查看公共图库"
        >
      </label>
      <label class="admin-field">
        <span>全文</span>
        <input
          v-model="searchQuery"
          data-test="picture-search-text"
          type="search"
          placeholder="搜索名称、简介、OCR"
        >
      </label>
      <div class="picture-filter__actions">
        <button
          type="submit"
          class="admin-btn admin-btn--primary"
          data-test="picture-search-submit"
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
      data-test="picture-success"
    >
      {{ successMessage }}
    </p>

    <div
      v-if="selectedIds.length"
      class="picture-batch-bar"
      data-test="picture-batch-bar"
    >
      <span class="picture-batch-bar__count">已选 {{ selectedIds.length }} 张</span>
      <div class="picture-batch-bar__actions">
        <button
          type="button"
          class="admin-btn admin-btn--primary"
          data-test="batch-approve"
          @click="openBatchReview(1)"
        >
          批量通过
        </button>
        <button
          type="button"
          class="admin-btn admin-btn--danger"
          data-test="batch-reject"
          @click="openBatchReview(2)"
        >
          批量拒绝
        </button>
        <button
          type="button"
          class="admin-btn"
          data-test="batch-clear"
          @click="selectedIds = []"
        >
          取消选择
        </button>
      </div>
    </div>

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
      v-else-if="!pictures.length"
      data-test="pictures-empty"
    >
      <AppEmpty
        title="没有匹配的图片"
        description="换一个筛选条件，或者用批量抓取补充素材。"
      />
    </div>

    <div
      v-else
      class="picture-table-wrap"
    >
      <table class="admin-table">
        <thead>
          <tr>
            <th class="picture-select-cell">
              <input
                type="checkbox"
                data-test="picture-select-all"
                aria-label="全选本页图片"
                :checked="allSelected"
                :disabled="!pictures.length"
                @change="toggleSelectAll"
              >
            </th>
            <th>预览</th>
            <th>名称</th>
            <th>分类</th>
            <th>审核状态</th>
            <th>上传者</th>
            <th>空间</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="picture in pictures"
            :key="picture.id"
            :data-test="`picture-row-${picture.id}`"
          >
            <td class="picture-select-cell">
              <input
                v-model="selectedIds"
                type="checkbox"
                :value="picture.id"
                :data-test="`picture-select-${picture.id}`"
                :aria-label="`选择图片：${picture.name}`"
              >
            </td>
            <td>
              <img
                class="picture-thumb"
                :src="picture.thumbnailUrl || picture.url"
                :alt="picture.name"
                loading="lazy"
              >
            </td>
            <td>
              <p class="picture-name">
                {{ picture.name }}
              </p>
              <p class="picture-introduction">
                {{ picture.introduction || '—' }}
              </p>
            </td>
            <td>{{ picture.category || '—' }}</td>
            <td>
              <span
                class="picture-status"
                :class="reviewClass(picture.reviewStatus)"
                :data-test="`picture-status-${picture.id}`"
              >
                {{ reviewLabel(picture.reviewStatus) }}
              </span>
              <span
                v-if="isAiFlagged(picture)"
                class="picture-ai-flag"
                :title="picture.reviewMessage"
                :data-test="`picture-ai-flag-${picture.id}`"
              >
                AI 标记
              </span>
              <p
                v-if="picture.reviewStatus === 0 && picture.reviewMessage"
                class="picture-review-message"
              >
                {{ picture.reviewMessage }}
              </p>
            </td>
            <td>{{ uploaderName(picture) }}</td>
            <td>{{ spaceLabel(picture) }}</td>
            <td>
              <div class="picture-actions">
                <button
                  type="button"
                  class="admin-btn picture-action"
                  :data-test="`detail-picture-${picture.id}`"
                  @click="openDetail(picture)"
                >
                  详情
                </button>
                <button
                  type="button"
                  class="admin-btn picture-action"
                  :data-test="`edit-picture-${picture.id}`"
                  @click="openEdit(picture)"
                >
                  编辑
                </button>
                <button
                  type="button"
                  class="admin-btn picture-action"
                  :data-test="`review-picture-${picture.id}`"
                  @click="openReview(picture)"
                >
                  审核
                </button>
                <button
                  type="button"
                  class="admin-btn admin-btn--danger picture-action"
                  :data-test="`delete-picture-${picture.id}`"
                  @click="requestDelete(picture)"
                >
                  删除
                </button>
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
        class="picture-drawer"
        data-test="picture-drawer"
      >
        <div
          class="picture-drawer__overlay"
          @click="detailTarget = null"
        />
        <aside
          class="picture-drawer__panel"
          role="dialog"
          aria-modal="true"
          aria-label="图片详情"
        >
          <header class="picture-drawer__head">
            <div>
              <p class="eyebrow">
                PICTURE / {{ detailTarget.id }}
              </p>
              <h2 class="picture-drawer__title">
                {{ detailTarget.name }}
              </h2>
            </div>
            <button
              type="button"
              class="picture-dialog__close"
              data-test="picture-drawer-close"
              aria-label="关闭详情"
              @click="detailTarget = null"
            >
              ×
            </button>
          </header>

          <img
            class="picture-drawer__image"
            :src="detailTarget.url"
            :alt="detailTarget.name"
          >

          <dl class="picture-facts">
            <div class="picture-facts__row">
              <dt>简介</dt>
              <dd>{{ detailTarget.introduction || '—' }}</dd>
            </div>
            <div class="picture-facts__row">
              <dt>分类</dt>
              <dd>{{ detailTarget.category || '—' }}</dd>
            </div>
            <div class="picture-facts__row">
              <dt>标签</dt>
              <dd>{{ detailTarget.tags?.length ? detailTarget.tags.join('、') : '—' }}</dd>
            </div>
            <div class="picture-facts__row">
              <dt>尺寸</dt>
              <dd>{{ formatDimensions(detailTarget) }}</dd>
            </div>
            <div class="picture-facts__row">
              <dt>大小</dt>
              <dd>{{ formatSize(detailTarget.picSize) }}</dd>
            </div>
            <div class="picture-facts__row">
              <dt>主色</dt>
              <dd>
                <span
                  v-if="detailTarget.dominantColorHex"
                  class="picture-color"
                  :style="{ background: detailTarget.dominantColorHex }"
                />
                {{ detailTarget.dominantColor || '—' }}
              </dd>
            </div>
            <div class="picture-facts__row">
              <dt>上传者</dt>
              <dd>{{ uploaderName(detailTarget) }}</dd>
            </div>
            <div class="picture-facts__row">
              <dt>空间</dt>
              <dd>{{ spaceLabel(detailTarget) }}</dd>
            </div>
            <div class="picture-facts__row">
              <dt>审核状态</dt>
              <dd>{{ reviewLabel(detailTarget.reviewStatus) }}</dd>
            </div>
            <div class="picture-facts__row">
              <dt>审核意见</dt>
              <dd>{{ detailTarget.reviewMessage || '—' }}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="editOpen"
        class="picture-dialog"
        data-test="picture-edit-dialog"
      >
        <div
          class="picture-dialog__overlay"
          @click="editOpen = false"
        />
        <form
          class="picture-dialog__panel"
          data-test="picture-edit-form"
          role="dialog"
          aria-modal="true"
          aria-label="编辑图片"
          @submit.prevent="submitEdit"
        >
          <header class="picture-dialog__head">
            <h2 class="picture-dialog__title">
              编辑图片
            </h2>
            <button
              type="button"
              class="picture-dialog__close"
              aria-label="关闭编辑"
              :disabled="editSubmitting"
              @click="editOpen = false"
            >
              ×
            </button>
          </header>

          <label class="admin-field">
            <span>名称</span>
            <input
              v-model="editName"
              data-test="picture-edit-name"
              type="text"
              :disabled="editSubmitting"
            >
          </label>
          <label class="admin-field">
            <span>简介</span>
            <textarea
              v-model="editIntroduction"
              data-test="picture-edit-introduction"
              rows="3"
              :disabled="editSubmitting"
            />
          </label>
          <label class="admin-field">
            <span>分类</span>
            <input
              v-model="editCategory"
              data-test="picture-edit-category"
              type="text"
              :disabled="editSubmitting"
            >
          </label>
          <label class="admin-field">
            <span>标签（逗号分隔）</span>
            <input
              v-model="editTags"
              data-test="picture-edit-tags"
              type="text"
              :disabled="editSubmitting"
            >
          </label>

          <p
            v-if="editError"
            class="picture-dialog__error"
            role="alert"
            data-test="picture-edit-error"
          >
            {{ editError }}
          </p>

          <footer class="picture-dialog__actions">
            <button
              type="button"
              class="admin-btn"
              data-test="picture-edit-cancel"
              :disabled="editSubmitting"
              @click="editOpen = false"
            >
              取消
            </button>
            <button
              type="submit"
              class="admin-btn admin-btn--primary"
              data-test="picture-edit-submit"
              :disabled="editSubmitting"
            >
              {{ editSubmitting ? '保存中…' : '保存' }}
            </button>
          </footer>
        </form>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="reviewOpen"
        class="picture-dialog"
        data-test="picture-review-dialog"
      >
        <div
          class="picture-dialog__overlay"
          @click="reviewOpen = false"
        />
        <form
          class="picture-dialog__panel"
          data-test="picture-review-form"
          role="dialog"
          aria-modal="true"
          aria-label="审核图片"
          @submit.prevent="submitReview"
        >
          <header class="picture-dialog__head">
            <div>
              <p class="eyebrow">
                REVIEW / {{ reviewingPicture?.id }}
              </p>
              <h2 class="picture-dialog__title">
                审核图片
              </h2>
            </div>
            <button
              type="button"
              class="picture-dialog__close"
              aria-label="关闭审核"
              :disabled="reviewSubmitting"
              @click="reviewOpen = false"
            >
              ×
            </button>
          </header>

          <p class="picture-dialog__hint">
            {{ reviewingPicture?.name }}
          </p>

          <label class="admin-field">
            <span>审核结果</span>
            <select
              v-model="reviewStatus"
              data-test="picture-review-status"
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
              data-test="picture-review-message"
              rows="3"
              :disabled="reviewSubmitting"
            />
          </label>

          <p
            v-if="reviewError"
            class="picture-dialog__error"
            role="alert"
            data-test="picture-review-error"
          >
            {{ reviewError }}
          </p>

          <footer class="picture-dialog__actions">
            <button
              type="button"
              class="admin-btn"
              :disabled="reviewSubmitting"
              @click="reviewOpen = false"
            >
              取消
            </button>
            <button
              type="submit"
              class="admin-btn admin-btn--primary"
              data-test="picture-review-submit"
              :disabled="reviewSubmitting"
            >
              {{ reviewSubmitting ? '提交中…' : '提交审核' }}
            </button>
          </footer>
        </form>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="batchReviewOpen"
        class="picture-dialog"
        data-test="batch-review-dialog"
      >
        <div
          class="picture-dialog__overlay"
          @click="batchReviewOpen = false"
        />
        <form
          class="picture-dialog__panel"
          data-test="batch-review-form"
          role="dialog"
          aria-modal="true"
          :aria-label="`批量${batchReviewStatus === 1 ? '通过' : '拒绝'}图片`"
          @submit.prevent="submitBatchReview"
        >
          <header class="picture-dialog__head">
            <div>
              <p class="eyebrow">
                BATCH REVIEW
              </p>
              <h2 class="picture-dialog__title">
                批量{{ batchReviewStatus === 1 ? '通过' : '拒绝' }}图片
              </h2>
            </div>
            <button
              type="button"
              class="picture-dialog__close"
              aria-label="关闭批量审核"
              :disabled="batchReviewSubmitting"
              @click="batchReviewOpen = false"
            >
              ×
            </button>
          </header>

          <p class="picture-dialog__hint">
            已选 {{ selectedIds.length }} 张图片<span v-if="batchReviewStatus === 2">，拒绝意见会应用到所有选中图片。</span>
          </p>

          <label class="admin-field">
            <span>审核意见{{ batchReviewStatus === 2 ? '（必填）' : '（可选）' }}</span>
            <textarea
              v-model="batchReviewMessage"
              data-test="batch-review-message"
              rows="3"
              :disabled="batchReviewSubmitting"
            />
          </label>

          <p
            v-if="batchReviewError"
            class="picture-dialog__error"
            role="alert"
            data-test="batch-review-error"
          >
            {{ batchReviewError }}
          </p>

          <footer class="picture-dialog__actions">
            <button
              type="button"
              class="admin-btn"
              :disabled="batchReviewSubmitting"
              @click="batchReviewOpen = false"
            >
              取消
            </button>
            <button
              type="submit"
              class="admin-btn admin-btn--primary"
              data-test="batch-review-submit"
              :disabled="batchReviewSubmitting"
            >
              {{ batchReviewSubmitting ? '提交中…' : '提交审核' }}
            </button>
          </footer>
        </form>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="batchOpen"
        class="picture-dialog"
        data-test="batch-fetch-dialog"
      >
        <div
          class="picture-dialog__overlay"
          @click="batchOpen = false"
        />
        <form
          class="picture-dialog__panel"
          data-test="batch-fetch-form"
          role="dialog"
          aria-modal="true"
          aria-label="批量抓取"
          @submit.prevent="submitBatchFetch"
        >
          <header class="picture-dialog__head">
            <div>
              <p class="eyebrow">
                FETCH / PICTURES
              </p>
              <h2 class="picture-dialog__title">
                批量抓取
              </h2>
            </div>
            <button
              type="button"
              class="picture-dialog__close"
              aria-label="关闭批量抓取"
              :disabled="batchSubmitting"
              @click="batchOpen = false"
            >
              ×
            </button>
          </header>

          <label class="admin-field">
            <span>搜索关键词</span>
            <input
              v-model="batchSearchText"
              data-test="batch-search-text"
              type="text"
              placeholder="例如：城市夜景"
              :disabled="batchSubmitting"
            >
          </label>
          <label class="admin-field">
            <span>抓取数量（上限 20）</span>
            <input
              v-model.number="batchCount"
              data-test="batch-count"
              type="number"
              min="1"
              max="20"
              :disabled="batchSubmitting"
            >
          </label>
          <label class="admin-field">
            <span>名称前缀</span>
            <input
              v-model="batchNamePrefix"
              data-test="batch-name-prefix"
              type="text"
              placeholder="留空则使用搜索关键词"
              :disabled="batchSubmitting"
            >
          </label>
          <label class="admin-field">
            <span>目标空间 ID</span>
            <input
              v-model="batchSpaceId"
              data-test="batch-space-id"
              type="text"
              placeholder="留空写入公共图库"
              :disabled="batchSubmitting"
            >
          </label>

          <p
            v-if="batchError"
            class="picture-dialog__error"
            role="alert"
            data-test="batch-fetch-error"
          >
            {{ batchError }}
          </p>

          <footer class="picture-dialog__actions">
            <button
              type="button"
              class="admin-btn"
              :disabled="batchSubmitting"
              @click="batchOpen = false"
            >
              取消
            </button>
            <button
              type="submit"
              class="admin-btn admin-btn--primary"
              data-test="batch-fetch-submit"
              :disabled="batchSubmitting"
            >
              {{ batchSubmitting ? '抓取中…' : '开始抓取' }}
            </button>
          </footer>
        </form>
      </div>
    </Teleport>

    <ConfirmDialog
      :open="!!deleteTarget"
      title="删除图片"
      :content="deleteTarget ? `确定删除「${deleteTarget.name}」？此操作不可撤销。` : ''"
      confirm-text="删除"
      @confirm="confirmDelete"
      @cancel="deleteTarget = null"
    />
  </section>
</template>

<style scoped lang="scss">
.picture-head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}


.picture-filter__actions {
  display: flex;
  gap: 8px;
}

.picture-table-wrap {
  overflow-x: auto;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.picture-thumb {
  width: 64px;
  height: 44px;
  object-fit: cover;
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 6px;
}

.picture-name {
  font-size: 13px;
  color: var(--bone);
}

.picture-introduction {
  max-width: 280px;
  margin-top: 2px;
  overflow: hidden;
  font-size: 12px;
  color: var(--haze);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.picture-status {
  display: inline-block;
  padding: 3px 8px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.08em;
  white-space: nowrap;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.picture-status--pending {
  color: var(--haze);
}

.picture-status--approved {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 45%, transparent);
}

.picture-status--rejected {
  color: var(--rust);
  border-color: color-mix(in srgb, var(--rust) 45%, transparent);
}

.picture-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.picture-action {
  padding: 4px 9px;
  font-size: 10px;
}

.picture-drawer {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  justify-content: flex-end;
}

.picture-drawer__overlay {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--night) 72%, transparent);
}

.picture-drawer__panel {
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

.picture-drawer__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.picture-drawer__title {
  margin-top: 6px;
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 700;
  line-height: 1.1;
  color: var(--bone);
}

.picture-drawer__image {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.picture-facts {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.picture-facts__row {
  display: grid;
  grid-template-columns: 88px 1fr;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid color-mix(in srgb, var(--ash) 60%, transparent);
}

.picture-facts__row dt {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--dusk);
}

.picture-facts__row dd {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--bone);
  overflow-wrap: anywhere;
}

.picture-color {
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 1px solid var(--ash);
  border-radius: 50%;
}

.picture-dialog {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  padding: 24px;
}

.picture-dialog__overlay {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--night) 72%, transparent);
}

.picture-dialog__panel {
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

.picture-dialog__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.picture-dialog__title {
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 700;
  color: var(--bone);
}

.picture-dialog__close {
  width: 32px;
  height: 32px;
  font-size: 22px;
  line-height: 1;
  color: var(--haze);
  background: transparent;
  border: 0;
}

.picture-dialog__hint {
  font-size: 13px;
  color: var(--haze);
}

.picture-dialog__error {
  padding: 10px 12px;
  font-size: 13px;
  color: var(--bone);
  background: color-mix(in srgb, var(--rust) 22%, transparent);
  border: 1px solid color-mix(in srgb, var(--rust) 55%, transparent);
  border-radius: 6px;
}

.picture-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 6px;
}

.picture-dialog__panel textarea {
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

.picture-dialog__panel textarea:focus-visible {
  border-color: var(--volt);
  outline: none;
}

@media (max-width: 760px) {
  .picture-drawer__panel {
    width: 100%;
  }

  .picture-facts__row {
    grid-template-columns: 72px 1fr;
  }
}
</style>

<style scoped lang="scss">
.admin-field--checkbox {
  flex-direction: row;
  gap: 8px;
  align-items: center;
  align-self: end;
  padding-bottom: 10px;
  text-transform: none;
}

.admin-field--checkbox input {
  width: 16px;
  height: 16px;
  accent-color: var(--volt);
}

.picture-ai-flag {
  display: inline-block;
  margin-left: 6px;
  padding: 2px 8px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.08em;
  color: var(--night);
  background: var(--ember);
  border-radius: var(--radius-pill);
}

.picture-review-message {
  max-width: 260px;
  margin-top: 6px;
  overflow: hidden;
  font-size: 11px;
  line-height: 1.5;
  color: var(--haze);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.picture-batch-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 18px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  padding: 12px 16px;
  background: color-mix(in srgb, var(--volt) 8%, var(--charcoal));
  border: 1px solid color-mix(in srgb, var(--volt) 40%, transparent);
  border-radius: var(--radius-card);
}

.picture-batch-bar__count {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--volt);
}

.picture-batch-bar__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.picture-select-cell {
  width: 36px;
  text-align: center;
}

.picture-select-cell input {
  width: 16px;
  height: 16px;
  accent-color: var(--volt);
}
</style>
