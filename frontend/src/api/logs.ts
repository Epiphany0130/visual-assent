import { clampPageSize, request } from './client'
import { normalizePage, type RawPage } from './page'
import type { LogAddRequest, LogQueryRequest, LogVO, Page } from './types'

export const logApi = {
  share(payload: LogAddRequest): Promise<boolean> {
    return request<boolean>({ url: '/log/add/share', method: 'post', data: payload })
  },

  download(payload: LogAddRequest): Promise<boolean> {
    return request<boolean>({ url: '/log/add/download', method: 'post', data: payload })
  },

  /** 管理员分页查询操作日志。 */
  async listPage(query: LogQueryRequest): Promise<Page<LogVO>> {
    const raw = await request<RawPage<LogVO>>({
      url: '/log/list/page/vo',
      method: 'post',
      data: { ...query, pageSize: clampPageSize(query.pageSize) }
    })
    return normalizePage(raw)
  },

  /** 管理员按 ID 查询单条日志详情。 */
  getVO(id: string): Promise<LogVO> {
    return request<LogVO>({ url: '/log/get/vo', method: 'get', params: { id } })
  }
}
