<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { pictureApi } from '@/api/pictures'
import type { PictureQueryRequest, PictureVO } from '@/api/types'
import { DEFAULT_SORT_ORDER, useGalleryQuery } from '@/composables/useGalleryQuery'
import type { GallerySortOrder } from '@/composables/useGalleryQuery'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import ColorSearchPanel from '@/components/business/ColorSearchPanel.vue'
import FilterChips from '@/components/business/FilterChips.vue'
import ImageSearchPanel from '@/components/business/ImageSearchPanel.vue'
import PictureCard from '@/components/business/PictureCard.vue'
import SearchBar from '@/components/business/SearchBar.vue'

/** 公共列表固定每页 20 条；排序字段与后端 `PageRequest` 对齐。 */
const PAGE_SIZE = 20
const SORT_FIELD = 'createTime'

interface GalleryListQuery extends PictureQueryRequest {
  sortField: typeof SORT_FIELD
  sortOrder: GallerySortOrder
}

type PanelMode = 'default' | 'color' | 'image'

const route = useRoute()
const { filters, page, applyFilters, setPage, syncFromRoute } = useGalleryQuery()

const mode = ref<PanelMode>('default')
const pictures = ref<PictureVO[]>([])
const total = ref(0)
const loading = ref(true)
const loadingMore = ref(false)
const error = ref<string | null>(null)
const sentinel = ref<HTMLElement | null>(null)

const facetCategories = ref<string[]>([])
const facetTags = ref<string[]>([])

let requestId = 0
let lastLoadedKey = ''
let observer: IntersectionObserver | null = null

const hasMore = computed(() => pictures.value.length < total.value)
const hasFilters = computed(
  () =>
    Boolean(filters.searchText) ||
    Boolean(filters.category) ||
    filters.tags.length > 0 ||
    filters.sortOrder !== DEFAULT_SORT_ORDER
)

const categories = computed(() => {
  const values = new Set(facetCategories.value)
  if (filters.category) values.add(filters.category)
  for (const picture of pictures.value) {
    if (picture.category) values.add(picture.category)
  }
  return [...values]
})

const tags = computed(() => {
  const values = new Set(facetTags.value)
  for (const tag of filters.tags) values.add(tag)
  for (const picture of pictures.value) {
    for (const tag of picture.tags ?? []) values.add(tag)
  }
  return [...values]
})

function buildFilterKey(): string {
  return [filters.searchText, filters.category ?? '', filters.tags.join(','), filters.sortOrder].join(
    '\u0000'
  )
}

function buildLoadKey(targetPage: number): string {
  return `${buildFilterKey()}\u0000${targetPage}`
}

function buildQuery(targetPage: number): GalleryListQuery {
  const query: GalleryListQuery = {
    current: targetPage,
    pageSize: PAGE_SIZE,
    sortField: SORT_FIELD,
    sortOrder: filters.sortOrder
  }
  if (filters.searchText) query.searchText = filters.searchText
  if (filters.category) query.category = filters.category
  if (filters.tags.length) query.tags = [...filters.tags]
  return query
}

function toMessage(value: unknown): string {
  return value instanceof Error && value.message ? value.message : '加载失败，请稍后重试'
}

/**
 * 加载筛选后的第 1 页；URL 带 page 时补加载到该页，保证刷新/复制链接后列表可回放。
 * 每次加载持有 requestId 与筛选快照，过期响应直接丢弃，不追加到当前列表。
 */
async function loadUpTo(targetPage: number): Promise<void> {
  const id = ++requestId
  const requestedKey = buildFilterKey()
  let target = Math.max(1, targetPage)
  loading.value = true
  loadingMore.value = false
  error.value = null
  pictures.value = []
  total.value = 0

  const collected: PictureVO[] = []
  let fetchedTotal = 0
  let resolvedPage = 1

  try {
    for (let current = 1; current <= target; current++) {
      const result = await pictureApi.listPage(buildQuery(current))
      if (id !== requestId || requestedKey !== buildFilterKey()) return
      collected.push(...result.records)
      fetchedTotal = result.total
      resolvedPage = current
      const maxPage = Math.max(1, Math.ceil(result.total / PAGE_SIZE))
      if (target > maxPage) target = maxPage
      if (result.records.length === 0) {
        resolvedPage = Math.max(1, current - 1)
        break
      }
      if (current >= maxPage) break
    }
    if (id !== requestId || requestedKey !== buildFilterKey()) return

    pictures.value = collected
    total.value = fetchedTotal
    lastLoadedKey = buildLoadKey(resolvedPage)
    if (page.value !== resolvedPage) await setPage(resolvedPage)
  } catch (cause) {
    if (id !== requestId) return
    error.value = toMessage(cause)
    total.value = 0
  } finally {
    if (id === requestId) {
      loading.value = false
      refreshSentinel()
    }
  }
}

async function loadMore(): Promise<void> {
  if (loading.value || loadingMore.value || !hasMore.value || mode.value !== 'default') return
  const id = ++requestId
  const requestedKey = buildFilterKey()
  const nextPage = page.value + 1
  loadingMore.value = true
  error.value = null

  try {
    const result = await pictureApi.listPage(buildQuery(nextPage))
    if (id !== requestId || requestedKey !== buildFilterKey()) return
    pictures.value = [...pictures.value, ...result.records]
    total.value = result.total
    lastLoadedKey = buildLoadKey(nextPage)
    await setPage(nextPage)
  } catch (cause) {
    if (id !== requestId || requestedKey !== buildFilterKey()) return
    error.value = toMessage(cause)
  } finally {
    if (id === requestId) {
      loadingMore.value = false
      if (!error.value) refreshSentinel()
    }
  }
}

function retry(): void {
  if (pictures.value.length > 0) {
    void loadMore()
    return
  }
  void loadUpTo(page.value)
}

/**
 * 列表高度变化后重新观察 sentinel：超高视口下首屏 sentinel 已可见时，
 * 需要一次新的交叉通知才会继续加载下一页。
 * 请求失败时不重新观察，避免 sentinel 持续可见时反复自动重试。
 */
function refreshSentinel(): void {
  if (!observer || !sentinel.value || !hasMore.value || error.value) return
  observer.unobserve(sentinel.value)
  observer.observe(sentinel.value)
}

function handleSearch(text: string): void {
  void applyFilters({ searchText: text })
}

function clearSearch(): void {
  void applyFilters({ searchText: '' })
}

function handleSort(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  if (value === 'ascend' || value === 'descend') {
    void applyFilters({ sortOrder: value })
  }
}

function handleCategory(category?: string): void {
  void applyFilters({ category })
}

function handleTag(tag: string): void {
  const nextTags = filters.tags.includes(tag)
    ? filters.tags.filter((active) => active !== tag)
    : [...filters.tags, tag]
  void applyFilters({ tags: nextTags })
}

function clearAll(): void {
  void applyFilters({
    searchText: '',
    category: undefined,
    tags: [],
    sortOrder: DEFAULT_SORT_ORDER
  })
}

function toggleMode(next: Exclude<PanelMode, 'default'>): void {
  mode.value = mode.value === next ? 'default' : next
}

function closePanel(): void {
  mode.value = 'default'
}

async function loadFacets(): Promise<void> {
  try {
    const facets = await pictureApi.tagCategory()
    facetCategories.value = facets.categoryList
    facetTags.value = facets.tagList
  } catch {
    // 分类/标签接口不可用时，FilterChips 退化为使用已加载图片里的分类与标签。
  }
}

watch(
  () => route.query,
  () => {
    syncFromRoute()
    const key = buildLoadKey(page.value)
    if (key === lastLoadedKey) return
    void loadUpTo(page.value)
  },
  { immediate: true }
)

onMounted(() => {
  void loadFacets()
  if (typeof IntersectionObserver !== 'function' || !sentinel.value) return
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void loadMore()
    },
    { rootMargin: '240px 0px' }
  )
  observer.observe(sentinel.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})
</script>

<template>
  <section class="gallery">
    <header class="gallery__head">
      <p class="eyebrow">
        PUBLIC ARCHIVE / 01
      </p>
      <h1 class="gallery__title display">
        公共图库
      </h1>
      <p class="gallery__lead">
        浏览 LUMEN 公共素材库。用文字、分类、标签、主色或一张图片，找到下一帧灵感。
      </p>
    </header>

    <div class="gallery__toolbar">
      <SearchBar
        :model-value="filters.searchText"
        @search="handleSearch"
        @clear="clearSearch"
      />
      <div class="gallery__sort">
        <label
          class="gallery__sort-label"
          for="gallery-sort"
        >排序</label>
        <select
          id="gallery-sort"
          data-test="sort"
          :value="filters.sortOrder"
          @change="handleSort"
        >
          <option value="descend">
            最新优先
          </option>
          <option value="ascend">
            最早优先
          </option>
        </select>
      </div>
    </div>

    <div class="gallery__modes">
      <button
        type="button"
        class="gallery__mode"
        :class="{ 'gallery__mode--active': mode === 'color' }"
        :aria-pressed="mode === 'color'"
        data-test="color-mode"
        @click="toggleMode('color')"
      >
        按色搜图
      </button>
      <button
        type="button"
        class="gallery__mode"
        :class="{ 'gallery__mode--active': mode === 'image' }"
        :aria-pressed="mode === 'image'"
        data-test="image-mode"
        @click="toggleMode('image')"
      >
        以图搜图
      </button>
    </div>

    <FilterChips
      v-show="mode === 'default'"
      :categories="categories"
      :tags="tags"
      :active-category="filters.category"
      :active-tags="filters.tags"
      :has-filters="hasFilters"
      @select-category="handleCategory"
      @toggle-tag="handleTag"
      @clear="clearAll"
    />

    <ColorSearchPanel
      v-if="mode === 'color'"
      @close="closePanel"
    />
    <ImageSearchPanel
      v-else-if="mode === 'image'"
      @close="closePanel"
    />

    <div
      v-show="mode === 'default'"
      class="gallery__results"
    >
      <p
        v-if="!loading"
        class="gallery__count"
        data-test="gallery-count"
        role="status"
      >
        共 {{ total }} 张图片<span v-if="hasFilters"> · 已筛选</span>
      </p>

      <AppSkeleton v-if="loading && !pictures.length" />
      <AppError
        v-else-if="error && !pictures.length"
        :message="error"
        @retry="retry"
      />
      <div
        v-else-if="!pictures.length"
        data-test="gallery-empty"
      >
        <AppEmpty
          title="公共图库还没有图片"
          description="等第一张公共素材入库后，这里就会出现内容。"
        />
      </div>
      <template v-else>
        <div
          class="gallery__grid"
          data-test="gallery-grid"
        >
          <PictureCard
            v-for="picture in pictures"
            :key="picture.id"
            :picture="picture"
          />
        </div>
        <AppSkeleton v-if="loadingMore" />
        <AppError
          v-if="error"
          :message="error"
          @retry="retry"
        />
        <p
          v-if="!hasMore"
          class="gallery__end"
          data-test="end-of-list"
        >
          已加载全部 {{ total }} 张图片
        </p>
      </template>

      <div
        ref="sentinel"
        class="gallery__sentinel"
        data-test="sentinel"
        aria-hidden="true"
      />
    </div>
  </section>
</template>

<style scoped lang="scss">
.gallery {
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
}

.gallery__head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 760px;
}

.gallery__title {
  font-size: clamp(42px, 7vw, 84px);
}

.gallery__lead {
  max-width: 60ch;
  font-size: 14px;
  line-height: 1.7;
  color: var(--haze);
}

.gallery__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--ash);
}

.gallery__sort {
  display: flex;
  gap: 8px;
  align-items: center;
}

.gallery__sort-label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--haze);
}

.gallery__sort select {
  padding: 10px 16px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--bone);
  cursor: pointer;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.gallery__sort select:focus-visible {
  border-color: var(--volt);
  outline: none;
}

.gallery__modes {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.gallery__mode {
  padding: 8px 16px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.gallery__mode:hover {
  color: var(--bone);
  border-color: var(--haze);
}

.gallery__mode--active {
  color: var(--night);
  background: var(--volt);
  border-color: var(--volt);
}

.gallery__results {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.gallery__count {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--haze);
}

.gallery__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
  gap: 20px;
}

.gallery__end {
  padding: 18px 0 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-align: center;
  text-transform: uppercase;
  color: var(--haze);
}

.gallery__sentinel {
  width: 100%;
  height: 1px;
}

@media (max-width: 560px) {
  .gallery__toolbar {
    align-items: stretch;
  }

  .gallery__sort {
    justify-content: space-between;
  }
}
</style>
