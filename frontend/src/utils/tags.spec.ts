import { describe, expect, it } from 'vitest'
import { parseTags } from './tags'

describe('parseTags', () => {
  it('trims, drops empty values and removes duplicates', () => {
    expect(parseTags(' 暖橙, 建筑 ,, 暖橙, 夜景 ')).toEqual(['暖橙', '建筑', '夜景'])
  })

  it('returns an empty list for blank input', () => {
    expect(parseTags('   ')).toEqual([])
  })
})
