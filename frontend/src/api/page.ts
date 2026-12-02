import type { Page } from './types'

/**
 * 真实后端（MyBatis-Plus）分页响应的原始形状：
 * - 字段名是 `size`（mock 用 `pageSize`）；
 * - `current` / `size` / `total` 等 Long 或计数会序列化成字符串。
 * 记录内部的长整型 ID 保持字符串，不做数值化。
 */
export interface RawPage<T> {
  current?: number | string
  size?: number | string
  pageSize?: number | string
  total?: number | string
  records?: T[]
}

const DEFAULT_PAGE_SIZE = 20

function toNumber(value: number | string | undefined, fallback: number): number {
  if (value === undefined) return fallback
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/** 把真实/mock 两种分页形状统一成前端的数字型 `Page<T>`。 */
export function normalizePage<T>(raw: RawPage<T> | null | undefined): Page<T> {
  const page = raw ?? {}
  const records = Array.isArray(page.records) ? page.records : []
  return {
    current: toNumber(page.current, 1),
    pageSize: toNumber(page.pageSize ?? page.size, DEFAULT_PAGE_SIZE),
    total: toNumber(page.total, records.length),
    records
  }
}
