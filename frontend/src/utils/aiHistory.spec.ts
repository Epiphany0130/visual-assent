import { beforeEach, describe, expect, it } from 'vitest'
import type { AiHistoryItem } from '@/api/types'
import { clearHistory, loadHistory, saveHistory, upsertHistory } from './aiHistory'

const HISTORY_KEY = 'lumen-ai-history'

function item(taskId: string, overrides: Partial<AiHistoryItem> = {}): AiHistoryItem {
  return {
    taskId,
    prompt: `描述 ${taskId}`,
    width: 1024,
    height: 1024,
    status: 2,
    createTime: '2026-12-02T00:00:00.000Z',
    ...overrides
  }
}

beforeEach(() => localStorage.clear())

describe('aiHistory', () => {
  it('saves and loads items from localStorage', () => {
    saveHistory([item('t1'), item('t2')])

    expect(JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')).toHaveLength(2)
    expect(loadHistory().map((entry) => entry.taskId)).toEqual(['t1', 't2'])
  })

  it('returns an empty list for missing or corrupt storage', () => {
    expect(loadHistory()).toEqual([])

    localStorage.setItem(HISTORY_KEY, '{not json')
    expect(loadHistory()).toEqual([])

    localStorage.setItem(HISTORY_KEY, JSON.stringify({ taskId: 't1' }))
    expect(loadHistory()).toEqual([])
  })

  it('upserts by taskId and keeps the newest entry first', () => {
    const items = [item('t1'), item('t2')]
    const updated = upsertHistory(items, item('t1', { status: 3, errorMsg: '模型超时' }))

    expect(updated.map((entry) => entry.taskId)).toEqual(['t1', 't2'])
    expect(updated[0].status).toBe(3)
    expect(updated[0].errorMsg).toBe('模型超时')
    expect(items).toHaveLength(2)
  })

  it('truncates history at 20 items by default', () => {
    const items = Array.from({ length: 20 }, (_, index) => item(`t${index}`))
    const next = upsertHistory(items, item('t-new'))

    expect(next).toHaveLength(20)
    expect(next[0].taskId).toBe('t-new')
    expect(next.some((entry) => entry.taskId === 't19')).toBe(false)
  })

  it('accepts a discarded task status in stored history', () => {
    saveHistory([item('t1', { status: 4 })])

    expect(loadHistory()[0]?.status).toBe(4)
  })

  it('clears the stored history', () => {
    saveHistory([item('t1')])

    clearHistory()

    expect(localStorage.getItem(HISTORY_KEY)).toBeNull()
    expect(loadHistory()).toEqual([])
  })
})
