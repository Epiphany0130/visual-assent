import type { PictureTransferVO } from '@/api/types'

interface TransferSeed {
  id: string
  pictureId: string
  sourceSpaceId?: string
  targetSpaceId?: string
  userId: string
  transferType: string
  reason?: string
  reviewStatus: 0 | 1 | 2
  reviewMessage?: string
  status: 0 | 1
  createTime: string
}

/**
 * 6 条确定性流转记录：3 条待审、2 条通过、1 条拒绝。
 * - t01 公共 → 团队空间，可通过；
 * - t02 团队 → 品牌库，可拒绝；
 * - t03 目标空间 `missing`，用于演示审核失败；
 * - t04 / t06 已通过，图片已在目标空间；
 * - t05 已拒绝，图片仍留在源空间。
 *
 * 这里只存 ID；handler 返回时再补齐 picture / sourceSpace / targetSpace / user，
 * 避免 mock 数据与图片、空间对象之间产生循环引用。
 */
const TRANSFER_SEEDS: TransferSeed[] = [
  {
    id: 't01',
    pictureId: 'p01',
    targetSpaceId: 's02',
    userId: 'u01',
    transferType: 'MOVE',
    reason: '项目素材归档到团队空间',
    reviewStatus: 0,
    status: 0,
    createTime: '2026-01-12T09:00:00.000Z'
  },
  {
    id: 't02',
    pictureId: 'p34',
    sourceSpaceId: 's02',
    targetSpaceId: 's03',
    userId: 'u02',
    transferType: 'MOVE',
    reason: '品牌素材统一沉淀到品牌库',
    reviewStatus: 0,
    status: 0,
    createTime: '2026-01-13T10:30:00.000Z'
  },
  {
    id: 't03',
    pictureId: 'p35',
    sourceSpaceId: 's03',
    targetSpaceId: 'missing',
    userId: 'u01',
    transferType: 'COPY',
    reason: '尝试转入一个已删除的空间',
    reviewStatus: 0,
    status: 0,
    createTime: '2026-01-14T14:10:00.000Z'
  },
  {
    id: 't04',
    pictureId: 'p36',
    sourceSpaceId: 's03',
    targetSpaceId: 's04',
    userId: 'u03',
    transferType: 'MOVE',
    reason: '官方发布素材移交给官方库',
    reviewStatus: 1,
    reviewMessage: '已通过，移交完成',
    status: 1,
    createTime: '2026-01-10T08:20:00.000Z'
  },
  {
    id: 't05',
    pictureId: 'p37',
    sourceSpaceId: 's05',
    targetSpaceId: 's06',
    userId: 'u03',
    transferType: 'MOVE',
    reason: '尝试从私有空间转出',
    reviewStatus: 2,
    reviewMessage: '源空间无权转出',
    status: 0,
    createTime: '2026-01-11T16:45:00.000Z'
  },
  {
    id: 't06',
    pictureId: 'p38',
    sourceSpaceId: 's06',
    targetSpaceId: 's07',
    userId: 'u02',
    transferType: 'COPY',
    reason: '活动素材复制到活动库',
    reviewStatus: 1,
    reviewMessage: '已通过',
    status: 1,
    createTime: '2026-01-09T11:05:00.000Z'
  }
]

export const mockTransfers: PictureTransferVO[] = TRANSFER_SEEDS.map((seed) => ({ ...seed }))
