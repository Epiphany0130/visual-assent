import { describe, expect, it } from 'vitest'
import { formatOperationDetail } from './logs'

describe('formatOperationDetail', () => {
  it('pretty prints valid JSON with two-space indentation', () => {
    const raw = '{"before":{"name":"old"},"after":{"name":"new"}}'

    expect(formatOperationDetail(raw)).toBe(
      '{\n  "before": {\n    "name": "old"\n  },\n  "after": {\n    "name": "new"\n  }\n}'
    )
  })

  it('pretty prints JSON arrays and keeps JSON primitive values', () => {
    expect(formatOperationDetail('[1,2]')).toBe('[\n  1,\n  2\n]')
    expect(formatOperationDetail('"done"')).toBe('"done"')
  })

  it('returns invalid JSON unchanged', () => {
    expect(formatOperationDetail('upload failed: timeout')).toBe('upload failed: timeout')
    expect(formatOperationDetail('{"broken":')).toBe('{"broken":')
  })

  it('falls back to 无详情 for missing, empty or whitespace-only detail', () => {
    expect(formatOperationDetail()).toBe('无详情')
    expect(formatOperationDetail('')).toBe('无详情')
    expect(formatOperationDetail('   ')).toBe('无详情')
  })
})
