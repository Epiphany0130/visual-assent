import type { AiHistoryItem } from '@/api/types'

const HISTORY_KEY = 'lumen-ai-history'
const HISTORY_LIMIT = 20

function isHistoryStatus(value: unknown): value is AiHistoryItem['status'] {
  return value === 0 || value === 1 || value === 2 || value === 3 || value === 4
}

function isHistoryItem(value: unknown): value is AiHistoryItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Partial<AiHistoryItem>
  return (
    typeof item.taskId === 'string' &&
    typeof item.prompt === 'string' &&
    typeof item.width === 'number' &&
    typeof item.height === 'number' &&
    isHistoryStatus(item.status) &&
    typeof item.createTime === 'string'
  )
}

/** 读取本地历史；存储损坏时按空列表处理，避免页面崩溃。 */
export function loadHistory(): AiHistoryItem[] {
  const raw = localStorage.getItem(HISTORY_KEY)
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isHistoryItem).slice(0, HISTORY_LIMIT)
  } catch {
    return []
  }
}

export function saveHistory(items: AiHistoryItem[]): void {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, HISTORY_LIMIT)))
}

/** 以 taskId 去重，新记录置顶，并限制最多 20 条。 */
export function upsertHistory(
  items: AiHistoryItem[],
  item: AiHistoryItem,
  limit = HISTORY_LIMIT
): AiHistoryItem[] {
  return [item, ...items.filter((entry) => entry.taskId !== item.taskId)].slice(0, limit)
}

export function clearHistory(): void {
  localStorage.removeItem(HISTORY_KEY)
}
