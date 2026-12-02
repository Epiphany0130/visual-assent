import { clampPageSize, request } from './client'
import { normalizePage, type RawPage } from './page'
import type {
  Page,
  PictureAdminUpdateRequest,
  PictureBatchFetchRequest,
  PictureBatchUploadRequest,
  PictureQueryRequest,
  PictureReviewRequest,
  PictureUploadUrlRequest,
  PictureVO,
  TagCategory
} from './types'

export const pictureApi = {
  async listPage(query: PictureQueryRequest): Promise<Page<PictureVO>> {
    const raw = await request<RawPage<PictureVO>>({
      url: '/picture/list/page/vo',
      method: 'post',
      data: { ...query, pageSize: clampPageSize(query.pageSize) }
    })
    return normalizePage(raw)
  },

  getVO(id: string): Promise<PictureVO> {
    return request<PictureVO>({ url: '/picture/get/vo', method: 'get', params: { id } })
  },

  remove(id: string): Promise<boolean> {
    return request<boolean>({ url: '/picture/delete', method: 'post', data: { id } })
  },

  /** 管理员修改名称、简介、分类与标签。 */
  update(payload: PictureAdminUpdateRequest): Promise<boolean> {
    return request<boolean>({ url: '/picture/update', method: 'post', data: payload })
  },

  /** 管理员审核：`reviewStatus` 1 通过、2 拒绝。 */
  review(payload: PictureReviewRequest): Promise<boolean> {
    return request<boolean>({ url: '/picture/review', method: 'post', data: payload })
  },

  /** 按搜索词批量抓取图片，返回本次抓取数量。 */
  batchFetch(payload: PictureBatchFetchRequest): Promise<number> {
    return request<number>({ url: '/picture/upload/batch', method: 'post', data: payload })
  },

  tagCategory(): Promise<TagCategory> {
    return request<TagCategory>({ url: '/picture/tag_category', method: 'get' })
  },

  uploadByUrl(payload: PictureUploadUrlRequest): Promise<PictureVO> {
    return request<PictureVO>({ url: '/picture/upload/url', method: 'post', data: payload })
  },

  uploadBatch(files: File[], payload: PictureBatchUploadRequest): Promise<PictureVO[]> {
    const form = new FormData()
    for (const file of files) form.append('files', file)
    form.append('spaceId', payload.spaceId)
    if (payload.projectName) form.append('projectName', payload.projectName)
    return request<PictureVO[]>({
      url: '/picture/upload/batch/files',
      method: 'post',
      data: form
    })
  },

  searchImage(file: File, limit?: number, threshold?: number): Promise<PictureVO[]> {
    const form = new FormData()
    form.append('file', file)
    if (limit !== undefined) form.append('limit', String(limit))
    if (threshold !== undefined) form.append('threshold', String(threshold))
    return request<PictureVO[]>({ url: '/picture/search/image', method: 'post', data: form })
  },

  searchColor(picColor: string, spaceId?: string): Promise<PictureVO[]> {
    return request<PictureVO[]>({
      url: '/picture/search/color',
      method: 'post',
      data: { picColor, spaceId }
    })
  }
}
