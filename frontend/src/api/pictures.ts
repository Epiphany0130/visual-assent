import { clampPageSize, request } from './client'
import { normalizePage, type RawPage } from './page'
import { normalizePicture } from './normalize'
import type {
  Page,
  PictureAdminUpdateRequest,
  PictureBatchFetchRequest,
  PictureBatchUploadRequest,
  PictureEditRequest,
  PictureQueryRequest,
  PictureReviewBatchRequest,
  PictureReviewRequest,
  PictureReviewStats,
  PictureUploadFileRequest,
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
    const page = normalizePage(raw)
    return { ...page, records: page.records.map(normalizePicture) }
  },

  /** 管理后台分页：可查看待审/拒绝与全部空间，按筛选条件原样查询。 */
  async adminListPage(query: PictureQueryRequest): Promise<Page<PictureVO>> {
    const raw = await request<RawPage<PictureVO>>({
      url: '/picture/list/page',
      method: 'post',
      data: { ...query, pageSize: clampPageSize(query.pageSize) }
    })
    const page = normalizePage(raw)
    return { ...page, records: page.records.map(normalizePicture) }
  },

  async getVO(id: string): Promise<PictureVO> {
    const picture = await request<PictureVO>({
      url: '/picture/get/vo',
      method: 'get',
      params: { id }
    })
    return normalizePicture(picture)
  },

  remove(id: string): Promise<boolean> {
    return request<boolean>({ url: '/picture/delete', method: 'post', data: { id } })
  },

  /** 管理员修改名称、简介、分类与标签。 */
  update(payload: PictureAdminUpdateRequest): Promise<boolean> {
    return request<boolean>({ url: '/picture/update', method: 'post', data: payload })
  },

  /** 有 `picture:edit` 权限的用户修改名称、简介、分类与标签。 */
  edit(payload: PictureEditRequest): Promise<boolean> {
    return request<boolean>({ url: '/picture/edit', method: 'post', data: payload })
  },

  /** 管理员审核：`reviewStatus` 1 通过、2 拒绝。 */
  review(payload: PictureReviewRequest): Promise<boolean> {
    return request<boolean>({ url: '/picture/review', method: 'post', data: payload })
  },

  /** 管理后台审核统计：待审核数、AI 标记数。 */
  reviewStats(): Promise<PictureReviewStats> {
    return request<PictureReviewStats>({ url: '/picture/review/stats', method: 'get' })
  },

  /** 管理员批量审核：`reviewStatus` 1 通过、2 拒绝。 */
  batchReview(payload: PictureReviewBatchRequest): Promise<number> {
    return request<number>({ url: '/picture/review/batch', method: 'post', data: payload })
  },

  /** 按搜索词批量抓取图片，返回本次抓取数量。 */
  batchFetch(payload: PictureBatchFetchRequest): Promise<number> {
    return request<number>({ url: '/picture/upload/batch', method: 'post', data: payload })
  },

  tagCategory(): Promise<TagCategory> {
    return request<TagCategory>({ url: '/picture/tag_category', method: 'get' })
  },

  async uploadByUrl(payload: PictureUploadUrlRequest): Promise<PictureVO> {
    const picture = await request<PictureVO>({
      url: '/picture/upload/url',
      method: 'post',
      data: payload
    })
    return normalizePicture(picture)
  },

  /** 上传单个本地文件，可在入库时携带默认名称。 */
  async upload(file: File, payload: PictureUploadFileRequest): Promise<PictureVO> {
    const form = new FormData()
    form.append('file', file)
    if (payload.spaceId !== undefined) form.append('spaceId', payload.spaceId)
    if (payload.picName) form.append('picName', payload.picName)
    const picture = await request<PictureVO>({
      url: '/picture/upload',
      method: 'post',
      data: form
    })
    return normalizePicture(picture)
  },

  async uploadBatch(files: File[], payload: PictureBatchUploadRequest): Promise<PictureVO[]> {
    const form = new FormData()
    for (const file of files) form.append('files', file)
    form.append('spaceId', payload.spaceId)
    if (payload.projectName) form.append('projectName', payload.projectName)
    const pictures = await request<PictureVO[]>({
      url: '/picture/upload/batch/files',
      method: 'post',
      data: form
    })
    return pictures.map(normalizePicture)
  },

  async searchImage(file: File, limit?: number, threshold?: number): Promise<PictureVO[]> {
    const form = new FormData()
    form.append('file', file)
    if (limit !== undefined) form.append('limit', String(limit))
    if (threshold !== undefined) form.append('threshold', String(threshold))
    const pictures = await request<PictureVO[]>({
      url: '/picture/search/image',
      method: 'post',
      data: form
    })
    return pictures.map(normalizePicture)
  },

  async searchColor(picColor: string, spaceId?: string): Promise<PictureVO[]> {
    const pictures = await request<PictureVO[]>({
      url: '/picture/search/color',
      method: 'post',
      data: { picColor, spaceId }
    })
    return pictures.map(normalizePicture)
  },

  /** 公共图库中出现频率最高的主色，用于颜色搜索色板。 */
  colorPalette(limit = 8): Promise<string[]> {
    return request<string[]>({
      url: '/picture/color_palette',
      method: 'get',
      params: { limit }
    })
  }
}
