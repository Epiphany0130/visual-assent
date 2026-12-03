import { describe, expect, it } from 'vitest'
import {
  normalizePicture,
  normalizeSpace,
  normalizeTransfer,
  normalizeUsage
} from './normalize'
import type { PictureTransferVO, SpaceVO, UsageAnalysis } from './types'

describe('api normalizers', () => {
  it('converts stringified Long / count fields to numbers without changing ids', () => {
    const picture = normalizePicture({
      id: '2128155145675259905',
      url: 'https://example.com/a.jpg',
      name: '契约图',
      userId: '1',
      spaceId: '2128155145675259905',
      picSize: '234567' as unknown as number,
      picWidth: '600' as unknown as number,
      picHeight: '800' as unknown as number,
      picScale: '0.75' as unknown as number,
      reviewStatus: 0
    })

    expect(picture.id).toBe('2128155145675259905')
    expect(picture.userId).toBe('1')
    expect(picture.picSize).toBe(234567)
    expect(picture.picWidth).toBe(600)
    expect(picture.picHeight).toBe(800)
    expect(picture.picScale).toBe(0.75)
  })

  it('normalizes space quotas and nested transfer data', () => {
    const space = normalizeSpace({
      id: 's01',
      spaceName: '空间',
      maxSize: '10737418240' as unknown as number,
      maxCount: '2000' as unknown as number,
      totalSize: '0' as unknown as number,
      totalCount: '1' as unknown as number
    } satisfies SpaceVO)
    expect(space.maxSize).toBe(10737418240)
    expect(space.maxCount).toBe(2000)

    const transfer = normalizeTransfer({
      id: 't01',
      pictureId: 'p01',
      userId: '1',
      transferType: 'move',
      reviewStatus: '1' as unknown as 1,
      status: '1' as unknown as 1,
      picture: { id: 'p01', url: '/a.jpg', name: '图', picSize: '10' as unknown as number },
      sourceSpace: space
    } satisfies PictureTransferVO)
    expect(transfer.reviewStatus).toBe(1)
    expect(transfer.status).toBe(1)
    expect(transfer.picture?.picSize).toBe(10)
    expect(transfer.sourceSpace?.maxSize).toBe(10737418240)
  })

  it('keeps global usage limits undefined instead of coining them to zero', () => {
    const rawUsage = {
      usedSize: '358023',
      usedCount: '2',
      maxSize: null,
      maxCount: null,
      sizeUsageRatio: null,
      countUsageRatio: null
    } as unknown as UsageAnalysis
    const usage = normalizeUsage(rawUsage)

    expect(usage.usedSize).toBe(358023)
    expect(usage.usedCount).toBe(2)
    expect(usage.maxSize).toBeUndefined()
    expect(usage.maxCount).toBeUndefined()
    expect(usage.sizeUsageRatio).toBeUndefined()
  })
})
