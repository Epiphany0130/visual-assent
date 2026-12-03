import { clampPageSize, request } from './client'
import { normalizePage, type RawPage } from './page'
import { normalizeTransfer } from './normalize'
import type {
  Page,
  PictureTransferVO,
  TransferAddRequest,
  TransferQueryRequest,
  TransferReviewRequest
} from './types'

export const transferApi = {
  /** 用户发起流转，返回流转记录 ID。 */
  add(payload: TransferAddRequest): Promise<string> {
    return request<string>({ url: '/picture/transfer/add', method: 'post', data: payload })
  },

  /** 按 ID 查询流转详情（用户侧状态回显使用）。 */
  async getVO(id: string): Promise<PictureTransferVO> {
    const record = await request<PictureTransferVO>({
      url: '/picture/transfer/get/vo',
      method: 'get',
      params: { id }
    })
    return normalizeTransfer(record)
  },

  /** 管理员查看全部流转记录。 */
  async listPage(query: TransferQueryRequest): Promise<Page<PictureTransferVO>> {
    const raw = await request<RawPage<PictureTransferVO>>({
      url: '/picture/transfer/list/page/vo',
      method: 'post',
      data: { ...query, pageSize: clampPageSize(query.pageSize) }
    })
    const page = normalizePage(raw)
    return { ...page, records: page.records.map(normalizeTransfer) }
  },

  /** 管理员待审队列：只返回 `reviewStatus = 0` 的记录。 */
  async pendingPage(query: TransferQueryRequest): Promise<Page<PictureTransferVO>> {
    const raw = await request<RawPage<PictureTransferVO>>({
      url: '/picture/transfer/review/list/page/vo',
      method: 'post',
      data: { ...query, pageSize: clampPageSize(query.pageSize) }
    })
    const page = normalizePage(raw)
    return { ...page, records: page.records.map(normalizeTransfer) }
  },

  /** 管理员审核：`reviewStatus` 1 通过、2 拒绝。 */
  review(payload: TransferReviewRequest): Promise<boolean> {
    return request<boolean>({ url: '/picture/transfer/review', method: 'post', data: payload })
  }
}
