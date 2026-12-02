import { reactive, ref } from 'vue'
import type { Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { LocationQuery, LocationQueryRaw } from 'vue-router'

export type GallerySortOrder = 'ascend' | 'descend'

/** 图库筛选状态；`tags` 始终是规范化后的去重数组。 */
export interface GalleryFilters {
  searchText: string
  category?: string
  tags: string[]
  sortOrder: GallerySortOrder
}

export interface GalleryQuery {
  filters: GalleryFilters
  page: Ref<number>
  applyFilters: (next: Partial<GalleryFilters>) => Promise<void>
  setPage: (next: number) => Promise<void>
  syncFromRoute: () => void
}

export const DEFAULT_SORT_ORDER: GallerySortOrder = 'descend'

function readQueryValue(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === 'string') return item
    }
  }
  return ''
}

/** 逗号分隔的标签：去空、去重，同时接受数组形式的重复 query 参数。 */
export function normalizeTags(value: unknown): string[] {
  const values = Array.isArray(value) ? value : [value]
  const tags = new Set<string>()
  for (const value of values) {
    if (typeof value !== 'string') continue
    for (const piece of value.split(',')) {
      const tag = piece.trim()
      if (tag) tags.add(tag)
    }
  }
  return [...tags]
}

function normalizeSearchText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeCategory(value: unknown): string | undefined {
  const category = normalizeSearchText(value)
  return category || undefined
}

function normalizeSortOrder(value: unknown): GallerySortOrder {
  return value === 'ascend' || value === 'descend' ? value : DEFAULT_SORT_ORDER
}

function normalizePage(value: unknown): number {
  const page = Number(readQueryValue(value))
  return Number.isInteger(page) && page > 0 ? page : 1
}

function toQuery(filters: GalleryFilters, page: number): LocationQueryRaw {
  const query: LocationQueryRaw = {}
  if (filters.searchText) query.q = filters.searchText
  if (filters.category) query.category = filters.category
  if (filters.tags.length) query.tags = filters.tags.join(',')
  if (filters.sortOrder !== DEFAULT_SORT_ORDER) query.sort = filters.sortOrder
  if (page > 1) query.page = String(page)
  return query
}

function parseQuery(query: LocationQuery): { filters: GalleryFilters; page: number } {
  return {
    filters: {
      searchText: normalizeSearchText(readQueryValue(query.q)),
      category: normalizeCategory(readQueryValue(query.category)),
      tags: normalizeTags(query.tags),
      sortOrder: normalizeSortOrder(readQueryValue(query.sort))
    },
    page: normalizePage(query.page)
  }
}

/**
 * 图库的 URL 状态：`q` / `category` / `tags` / `sort` / `page`。
 *
 * 只负责解析、规范化和写回 URL；是否重新加载由 GalleryView 监听路由决定。
 * 筛选变更 push 历史记录（浏览器后退可回放上一条筛选），翻页 replace 以免刷屏。
 * 每次筛选变更都重置到第一页，URL 缺省值不写入 query。
 */
export function useGalleryQuery(): GalleryQuery {
  const route = useRoute()
  const router = useRouter()
  const filters = reactive<GalleryFilters>({
    searchText: '',
    category: undefined,
    tags: [],
    sortOrder: DEFAULT_SORT_ORDER
  })
  const page = ref(1)

  function syncFromRoute(): void {
    const parsed = parseQuery(route.query)
    filters.searchText = parsed.filters.searchText
    filters.category = parsed.filters.category
    filters.tags = parsed.filters.tags
    filters.sortOrder = parsed.filters.sortOrder
    page.value = parsed.page
  }

  async function writeQuery(mode: 'push' | 'replace'): Promise<void> {
    const location = { query: toQuery(filters, page.value) }
    if (mode === 'push') {
      await router.push(location)
      return
    }
    await router.replace(location)
  }

  async function applyFilters(next: Partial<GalleryFilters>): Promise<void> {
    filters.searchText =
      next.searchText === undefined ? filters.searchText : normalizeSearchText(next.searchText)
    filters.category =
      'category' in next ? normalizeCategory(next.category) : filters.category
    filters.tags = next.tags === undefined ? filters.tags : normalizeTags(next.tags)
    filters.sortOrder =
      next.sortOrder === undefined ? filters.sortOrder : normalizeSortOrder(next.sortOrder)
    page.value = 1
    await writeQuery('push')
  }

  async function setPage(next: number): Promise<void> {
    page.value = normalizePage(String(next))
    await writeQuery('replace')
  }

  return { filters, page, applyFilters, setPage, syncFromRoute }
}
