import { describe, expect, it } from 'vitest'
import { normalizePage, type RawPage } from './page'
import type { PictureVO } from './types'

const record: PictureVO = {
  id: '1850000000000000001',
  url: '/mock/pictures/p01.jpg',
  name: '黄昏天台'
}

describe('normalizePage', () => {
  it('maps the real MyBatis-Plus shape with string counts and size', () => {
    const raw: RawPage<PictureVO> = {
      current: '1',
      size: '20',
      total: '32',
      records: [record]
    }
    expect(normalizePage(raw)).toEqual({
      current: 1,
      pageSize: 20,
      total: 32,
      records: [record]
    })
  })

  it('accepts the mock pageSize shape with string counts', () => {
    const raw: RawPage<PictureVO> = {
      current: '2',
      pageSize: '20',
      total: '32',
      records: []
    }
    const page = normalizePage(raw)
    expect(page.current).toBe(2)
    expect(page.pageSize).toBe(20)
    expect(page.total).toBe(32)
  })

  it('keeps long record ids as strings', () => {
    const page = normalizePage({
      current: '1',
      size: '20',
      total: '1',
      records: [record]
    })
    expect(page.records[0]?.id).toBe('1850000000000000001')
    expect(typeof page.records[0]?.id).toBe('string')
  })

  it('falls back safely for missing fields', () => {
    expect(normalizePage(undefined)).toEqual({
      current: 1,
      pageSize: 20,
      total: 0,
      records: []
    })
    expect(normalizePage({ records: [record] })).toMatchObject({
      current: 1,
      pageSize: 20,
      total: 1
    })
  })
})
