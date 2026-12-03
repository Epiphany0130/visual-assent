<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { curationApi } from '@/api/curation'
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
const router = useRouter()
const { filters, page, applyFilters, setPage, syncFromRoute } = useGalleryQuery()

const mode = ref<PanelMode>('default')
const isAiSearch = computed(() => route.query.ai === '1' && Boolean(filters.searchText))
const aiNotes = ref<Record<string, string>>({})
const pictures = ref<PictureVO[]>([])
const total = ref(0)
const loading = ref(true)
const error = ref<string | null>(null)

const facetCategories = ref<string[]>([])
const facetTags = ref<string[]>([])

let requestId = 0
let lastLoadedKey = ''

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const pageNumbers = computed(() => {
  const total = pageCount.value
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1)
  const start = Math.max(1, Math.min(page.value - 3, total - 6))
  return Array.from({ length: 7 }, (_, index) => start + index)
})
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
  // 标签筛选只认受控词表（通用标签）。图片上的 AI 细分标签不进入筛选行，
  // 否则会出现「点了某个细标签只剩一张图」的情况；只有标签字典接口不可用时，
  // 才退化为使用当前页图片上的标签。
  const values = new Set(facetTags.value)
  for (const tag of filters.tags) values.add(tag)
  if (facetTags.value.length === 0) {
    for (const picture of pictures.value) {
      for (const tag of picture.tags ?? []) values.add(tag)
    }
  }
  return [...values]
})

function buildFilterKey(): string {
  return [isAiSearch.value ? 'ai' : 'keyword', filters.searchText, filters.category ?? '', filters.tags.join(','), filters.sortOrder].join(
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

/** 加载当前筛选下的指定页；页码/筛选变化都由路由 watcher 触发。 */
async function loadPage(targetPage: number): Promise<void> {
  const id = ++requestId
  lastLoadedKey = ''
  const requestedKey = buildFilterKey()
  let target = Math.max(1, targetPage)
  loading.value = true
  error.value = null
  pictures.value = []
  aiNotes.value = {}
  total.value = 0

  try {
    if (isAiSearch.value) {
      const board = await curationApi.search(filters.searchText)
      if (id !== requestId || requestedKey !== buildFilterKey()) return
      const matches = board.matches.filter(tile => tile.imageUrl)
      pictures.value = matches.map(tile => ({ id: tile.id, name: tile.name, url: tile.imageUrl ?? '' }))
      aiNotes.value = Object.fromEntries(matches.map(tile => [tile.id, tile.note]))
      total.value = matches.length
      lastLoadedKey = buildLoadKey(target)
      return
    }
    const result = await pictureApi.listPage(buildQuery(target))
    if (id !== requestId || requestedKey !== buildFilterKey()) return
    const maxPage = Math.max(1, Math.ceil(result.total / PAGE_SIZE))
    if (target > maxPage) {
      await setPage(maxPage)
      return
    }
    pictures.value = result.records
    total.value = result.total
    lastLoadedKey = buildLoadKey(target)
    if (page.value !== target) await setPage(target)
  } catch (cause) {
    if (id !== requestId) return
    error.value = toMessage(cause)
    total.value = 0
  } finally {
    if (id === requestId) loading.value = false
  }
}

function retry(): void {
  void loadPage(page.value)
}

function goPage(target: number): void {
  if (target < 1 || target > pageCount.value || target === page.value) return
  void setPage(target)
}

function handleSearch(text: string): void {
  closePanel()
  void applyFilters({ searchText: text })
}

function handleAiSearch(text: string): void {
  if (!text) return
  closePanel()
  if (isAiSearch.value && filters.searchText === text) {
    if (!loading.value) retry()
    return
  }
  void router.push({ query: { q: text, ai: '1' } })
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
    void loadPage(page.value)
  },
  { immediate: true }
)

onMounted(() => {
  void loadFacets()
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
        ai-enabled
        :ai-active="isAiSearch"
        @search="handleSearch"
        @ai-search="handleAiSearch"
        @clear="clearSearch"
      />
      <div v-if="!isAiSearch" class="gallery__sort">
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
      v-show="mode === 'default' && !isAiSearch"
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
        v-if="!loading && !error"
        class="gallery__count"
        data-test="gallery-count"
        role="status"
      >
        {{ isAiSearch ? 'AI 搜索找到' : '共' }} {{ total }} 张图片<span v-if="hasFilters && !isAiSearch"> · 已筛选</span>
      </p>

      <p
        v-if="loading && isAiSearch"
        class="gallery__count"
        role="status"
      >
        AI 正在查找符合描述的图片…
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
          :title="isAiSearch || hasFilters ? '没有找到符合条件的图片' : '公共图库还没有图片'"
          :description="isAiSearch || hasFilters ? '可以调整搜索词后再试。' : '等第一张公共素材入库后，这里就会出现内容。'"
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
            :match-note="aiNotes[picture.id]"
          />
        </div>
        <nav
          v-if="!isAiSearch && pageCount > 1"
          class="gallery__pager"
          data-test="gallery-pager"
          aria-label="图库分页"
        >
          <button
            type="button"
            class="gallery__pager-button"
            data-test="gallery-prev"
            :disabled="page <= 1"
            @click="goPage(page - 1)"
          >
            上一页
          </button>
          <div class="gallery__pager-pages">
            <button
              v-for="number in pageNumbers"
              :key="number"
              type="button"
              class="gallery__pager-number"
              :class="{ 'gallery__pager-number--active': number === page }"
              :aria-current="number === page ? 'page' : undefined"
              :data-test="`gallery-page-${number}`"
              @click="goPage(number)"
            >
              {{ number }}
            </button>
          </div>
          <button
            type="button"
            class="gallery__pager-button"
            data-test="gallery-next"
            :disabled="page >= pageCount"
            @click="goPage(page + 1)"
          >
            下一页
          </button>
          <span class="gallery__pager-status">第 {{ page }} / {{ pageCount }} 页</span>
        </nav>
      </template>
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

.gallery__pager {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: center;
  padding: 18px 0 6px;
}

.gallery__pager-button,
.gallery__pager-number {
  min-width: 36px;
  padding: 7px 12px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.gallery__pager-button:hover:not(:disabled),
.gallery__pager-number:hover {
  color: var(--bone);
  border-color: var(--haze);
}

.gallery__pager-button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.gallery__pager-number--active {
  color: var(--night);
  background: var(--volt);
  border-color: var(--volt);
}

.gallery__pager-pages {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: center;
}

.gallery__pager-status {
  width: 100%;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-align: center;
  text-transform: uppercase;
  color: var(--haze);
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
