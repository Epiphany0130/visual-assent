import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearTransferRecord,
  readTransferRecord,
  saveTransferRecord,
  transferExecutionText,
  transferStatusText
} from './transferStatus'

const RECORD_KEY = 'lumen-transfer:p01'

beforeEach(() => localStorage.clear())

describe('transferStatus', () => {
  it('saves a transfer record per picture and reads it back', () => {
    saveTransferRecord('p01', 't99')

    expect(localStorage.getItem(RECORD_KEY)).toBe('t99')
    expect(readTransferRecord('p01')).toBe('t99')
  })

  it('returns null for a missing, empty or corrupt record', () => {
    expect(readTransferRecord('p01')).toBeNull()

    localStorage.setItem(RECORD_KEY, '')
    expect(readTransferRecord('p01')).toBeNull()

    localStorage.setItem(RECORD_KEY, '   ')
    expect(readTransferRecord('p01')).toBeNull()
  })

  it('clears the stored record', () => {
    saveTransferRecord('p01', 't99')

    clearTransferRecord('p01')

    expect(localStorage.getItem(RECORD_KEY)).toBeNull()
    expect(readTransferRecord('p01')).toBeNull()
  })

  it('maps review status to text', () => {
    expect(transferStatusText(0)).toBe('待审核')
    expect(transferStatusText(1)).toBe('已通过')
    expect(transferStatusText(2)).toBe('已拒绝')
  })

  it('maps execution status separately', () => {
    expect(transferExecutionText(0)).toBe('未执行')
    expect(transferExecutionText(1)).toBe('已执行')
    expect(transferExecutionText(undefined)).toBe('未执行')
  })
})
