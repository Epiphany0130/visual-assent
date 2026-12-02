import type { TransferExecutionStatus, TransferReviewStatus } from '@/api/types'

const TRANSFER_KEY_PREFIX = 'lumen-transfer:'

const REVIEW_LABELS: Record<number, string> = {
  0: '待审核',
  1: '已通过',
  2: '已拒绝'
}

function transferKey(pictureId: string): string {
  return `${TRANSFER_KEY_PREFIX}${pictureId}`
}

/** 记录用户在某张图片上最近一次发起的流转 ID，用于详情页回显状态。 */
export function saveTransferRecord(pictureId: string, transferId: string): void {
  if (!pictureId || !transferId) return
  localStorage.setItem(transferKey(pictureId), transferId)
}

/** 读取本地流转记录；没有记录或记录为空时返回 null。 */
export function readTransferRecord(pictureId: string): string | null {
  const value = localStorage.getItem(transferKey(pictureId))
  if (!value || !value.trim()) return null
  return value
}

export function clearTransferRecord(pictureId: string): void {
  localStorage.removeItem(transferKey(pictureId))
}

/** 审核状态文案；执行状态由 `transferExecutionText` 单独展示。 */
export function transferStatusText(reviewStatus?: TransferReviewStatus | number): string {
  return REVIEW_LABELS[reviewStatus ?? 0] ?? '待审核'
}

/** 执行状态文案：审核通过后才会真正移动图片。 */
export function transferExecutionText(status?: TransferExecutionStatus | number): string {
  return status === 1 ? '已执行' : '未执行'
}
