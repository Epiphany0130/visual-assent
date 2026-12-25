<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { pictureApi } from '@/api/pictures'
import type { PictureEditRequest, PictureQueryRequest, PictureTransferVO, PictureVO } from '@/api/types'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import FilterChips from '@/components/business/FilterChips.vue'
import PictureCard from '@/components/business/PictureCard.vue'
import PictureEditDialog from '@/components/business/PictureEditDialog.vue'
import SearchBar from '@/components/business/SearchBar.vue'
import TransferDialog from '@/components/business/TransferDialog.vue'
import { hasPermission } from '@/utils/permission'
import { saveTransferRecord } from '@/utils/transferStatus'

const PAGE_SIZE = 20

const props = defineProps<{ spaceId: string; permissions?: string[] }>()
const emit = defineEmits<{ changed: [] }>()

const pictures = ref<PictureVO[]>([])
const total = ref(0)
const current = ref(1)
const loading = ref(false)
const error = ref<string | null>(null)

const searchText = ref('')
const category = ref<string>()
const tags = ref<string[]>([])
const facetCategories = ref<string[]>([])
const facetTags = ref<string[]>([])

const confirmTarget = ref<PictureVO | null>(null)
const deleting = ref(false)
const actionError = ref<string | null>(null)
const successMessage = ref('')

const editTarget = ref<PictureVO | null>(null)

const transferTarget = ref<PictureVO | null>(null)

let requestId = 0

const canEdit = computed(() => hasPermission(props.permissions, 'picture:edit'))
const canDelete = computed(() => hasPermission(props.permissions, 'picture:delete'))
const canTransfer = computed(() => hasPermission(props.permissions, 'picture:transfer'))
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const hasFilters = computed(
  () => Boolean(searchText.value) || Boolean(category.value) || tags.value.length > 0
)
const categories = computed(() => {
  const values = new Set(facetCategories.value)
  if (category.value) values.add(category.value)
  for (const picture of pictures.value) {
    if (picture.category) values.add(picture.category)
  }
  return [...values]
})
const tagsOptions = computed(() => {
  const values = new Set(facetTags.value)
  for (const tag of tags.value) values.add(tag)
  for (const picture of pictures.value) {
    for (const tag of picture.tags ?? []) values.add(tag)
  }
  return [...values]
})
const confirmContent = computed(() =>
  confirmTarget.value ? `确定删除「${confirmTarget.value.name}」吗？删除后不可恢复。` : ''
)

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function buildQuery(targetPage: number): PictureQueryRequest {
  const query: PictureQueryRequest = {
    spaceId: props.spaceId,
    current: targetPage,
    pageSize: PAGE_SIZE
  }
  if (searchText.value) query.searchText = searchText.value
  if (category.value) query.category = category.value
  if (tags.value.length) query.tags = [...tags.value]
  return query
}

async function load(targetPage = current.value): Promise<void> {
  if (!props.spaceId) return
  const id = ++requestId
  loading.value = true
  error.value = null
  try {
    const page = await pictureApi.listPage(buildQuery(targetPage))
    if (id !== requestId) return
    pictures.value = page.records
    total.value = page.total
    current.value = page.current
  } catch (cause) {
    if (id !== requestId) return
    error.value = toMessage(cause, '空间图片加载失败，请稍后重试')
  } finally {
    if (id === requestId) loading.value = false
  }
}

async function loadFacets(): Promise<void> {
  try {
    const facets = await pictureApi.tagCategory()
    facetCategories.value = facets.categoryList
    facetTags.value = facets.tagList
  } catch {
    // 分类/标签接口不可用时，退化为使用当前图片里的分类与标签。
  }
}

function resetToFirstPage(): void {
  current.value = 1
  void load(1)
}

function handleSearch(text: string): void {
  searchText.value = text
  resetToFirstPage()
}

function clearSearch(): void {
  searchText.value = ''
  resetToFirstPage()
}

function handleCategory(next?: string): void {
  category.value = next
  resetToFirstPage()
}

function handleTag(tag: string): void {
  tags.value = tags.value.includes(tag)
    ? tags.value.filter((active) => active !== tag)
    : [...tags.value, tag]
  resetToFirstPage()
}

function clearFilters(): void {
  searchText.value = ''
  category.value = undefined
  tags.value = []
  resetToFirstPage()
}

function goPage(page: number): void {
  if (page < 1 || page > pageCount.value || page === current.value) return
  void load(page)
}

function askDelete(picture: PictureVO): void {
  actionError.value = null
  successMessage.value = ''
  confirmTarget.value = picture
}

function askEdit(picture: PictureVO): void {
  actionError.value = null
  successMessage.value = ''
  editTarget.value = picture
}

/** 保存成功后直接合并到当前列表，避免整页刷新导致翻页/筛选丢失。 */
function handleAssetSaved(): void {
  editTarget.value = null
  void load(1)
  void loadFacets()
}

function handleEditSaved(payload: PictureEditRequest): void {
  const target = editTarget.value
  if (target) {
    target.name = payload.name ?? target.name
    target.introduction = payload.introduction ?? target.introduction
    target.category = payload.category ?? target.category
    target.tags = payload.tags ?? target.tags
  }
  editTarget.value = null
  successMessage.value = '图片信息已更新'
}

function askTransfer(picture: PictureVO): void {
  actionError.value = null
  successMessage.value = ''
  transferTarget.value = picture
}

function handleTransferSubmitted(transferId: string, record?: PictureTransferVO): void {
  const target = transferTarget.value
  if (!target) return
  saveTransferRecord(target.id, transferId)
  if (!record || record.status === 1) {
    emit('changed')
    const lastOnPage = record?.status === 1 && pictures.value.length === 1 && current.value > 1
    void load(lastOnPage ? current.value - 1 : current.value)
  }
}

async function confirmDelete(): Promise<void> {
  const target = confirmTarget.value
  if (!target) return
  deleting.value = true
  actionError.value = null
  try {
    await pictureApi.remove(target.id)
    confirmTarget.value = null
    emit('changed')
    // 删除当页最后一张后，当前页可能已越界；回退一页，避免空页遮住仍存在的图片。
    const targetPage =
      pictures.value.length === 1 && current.value > 1 ? current.value - 1 : current.value
    await load(targetPage)
  } catch (cause) {
    actionError.value = toMessage(cause, '删除图片失败，请稍后重试')
  } finally {
    deleting.value = false
  }
}

watch(
  () => props.spaceId,
  () => {
    searchText.value = ''
    category.value = undefined
    tags.value = []
    current.value = 1
    void loadFacets()
    void load(1)
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  requestId += 1
})
</script>

<template>
  <section class="space-pictures">
    <div class="space-pictures__toolbar">
      <SearchBar
        :model-value="searchText"
        @search="handleSearch"
        @clear="clearSearch"
      />
      <span
        class="space-pictures__count"
        data-test="space-pictures-count"
      >{{ total }} 张</span>
    </div>

    <FilterChips
      :categories="categories"
      :tags="tagsOptions"
      :active-category="category"
      :active-tags="tags"
      :has-filters="hasFilters"
      @select-category="handleCategory"
      @toggle-tag="handleTag"
      @clear="clearFilters"
    />

    <p
      v-if="actionError"
      class="space-pictures__action-error"
      role="alert"
    >
      {{ actionError }}
    </p>

    <p
      v-if="successMessage"
      class="space-pictures__success"
      data-test="space-pictures-success"
      role="status"
    >
      {{ successMessage }}
    </p>

    <AppSkeleton
      v-if="loading"
      variant="grid"
      :rows="2"
    />
    <AppError
      v-else-if="error"
      :message="error"
      @retry="load(current)"
    />
    <div
      v-else-if="!pictures.length"
      data-test="space-pictures-empty"
    >
      <AppEmpty
        title="还没有图片"
        description="这个空间还没有入库素材，可以到上传 tab 添加。"
      />
    </div>
    <div
      v-else
      class="space-pictures__grid"
    >
      <div
        v-for="picture in pictures"
        :key="picture.id"
        class="space-pictures__item"
        data-test="space-detail-picture"
      >
        <PictureCard :picture="picture" />
        <button
          v-if="canTransfer"
          type="button"
          class="space-pictures__transfer"
          data-test="picture-transfer"
          :aria-label="`流转图片：${picture.name}`"
          @click="askTransfer(picture)"
        >
          流转
        </button>
        <div
          v-if="canEdit || canDelete"
          class="space-pictures__actions"
        >
          <button
            v-if="canEdit"
            type="button"
            class="space-pictures__edit"
            data-test="picture-edit"
            :aria-label="`编辑图片：${picture.name}`"
            @click="askEdit(picture)"
          >
            编辑
          </button>
          <button
            v-if="canDelete"
            type="button"
            class="space-pictures__delete"
            data-test="picture-delete"
            :aria-label="`删除图片：${picture.name}`"
            @click="askDelete(picture)"
          >
            删除
          </button>
        </div>
      </div>
    </div>

    <nav
      v-if="pageCount > 1 && !loading && !error"
      class="space-pictures__pager"
      aria-label="空间图片分页"
    >
      <button
        type="button"
        data-test="space-pictures-prev"
        :disabled="current <= 1"
        @click="goPage(current - 1)"
      >
        上一页
      </button>
      <span>第 {{ current }} / {{ pageCount }} 页</span>
      <button
        type="button"
        data-test="space-pictures-next"
        :disabled="current >= pageCount"
        @click="goPage(current + 1)"
      >
        下一页
      </button>
    </nav>

    <ConfirmDialog
      :open="Boolean(confirmTarget)"
      title="删除图片"
      :content="confirmContent"
      confirm-text="删除"
      @confirm="confirmDelete"
      @cancel="confirmTarget = null"
    />

    <TransferDialog
      v-if="transferTarget"
      :open="Boolean(transferTarget)"
      :picture="transferTarget"
      @close="transferTarget = null"
      @submitted="handleTransferSubmitted"
    />

    <PictureEditDialog
      v-if="editTarget"
      :open="Boolean(editTarget)"
      :picture="editTarget"
      :space-id="spaceId"
      :allow-ai="hasPermission(permissions, 'picture:upload')"
      @asset-saved="handleAssetSaved"
      @close="editTarget = null"
      @saved="handleEditSaved"
    />
  </section>
</template>

<style scoped lang="scss">
.space-pictures {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 100%;
}

.space-pictures__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.space-pictures__count {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--haze);
}

.space-pictures__action-error {
  padding: 12px 16px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--ember);
  background: color-mix(in srgb, var(--ember) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--ember) 35%, transparent);
  border-radius: 8px;
}

.space-pictures__success {
  padding: 12px 16px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--volt);
  background: color-mix(in srgb, var(--volt) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--volt) 35%, transparent);
  border-radius: 8px;
}

.space-pictures__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
  gap: 18px;
}

.space-pictures__item {
  position: relative;
}

.space-pictures__transfer {
  position: absolute;
  top: 10px;
  left: 10px;
  padding: 6px 12px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--bone);
  background: color-mix(in srgb, var(--night) 78%, transparent);
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    border-color 0.2s ease;
}

.space-pictures__transfer:hover {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 55%, transparent);
}

.space-pictures__actions {
  position: absolute;
  top: 10px;
  right: 10px;
  display: flex;
  gap: 8px;
}

.space-pictures__edit,
.space-pictures__delete {
  padding: 6px 12px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--bone);
  background: color-mix(in srgb, var(--night) 78%, transparent);
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    border-color 0.2s ease;
}

.space-pictures__edit:hover {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 55%, transparent);
}

.space-pictures__delete:hover {
  color: var(--ember);
  border-color: color-mix(in srgb, var(--ember) 55%, transparent);
}

.space-pictures__pager {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: center;
  padding-top: 8px;
}

.space-pictures__pager button {
  padding: 8px 16px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.space-pictures__pager button:hover:not(:disabled) {
  color: var(--bone);
  border-color: var(--haze);
}

.space-pictures__pager button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.space-pictures__pager span {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--haze);
}
</style>
