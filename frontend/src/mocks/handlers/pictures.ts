import { http, HttpResponse } from 'msw'
import type {
  LoginUserVO,
  Page,
  PictureAdminUpdateRequest,
  PictureBatchFetchRequest,
  PictureEditRequest,
  PictureQueryRequest,
  PictureReviewBatchRequest,
  PictureReviewRequest,
  PictureVO,
  SpaceVO
} from '@/api/types'
import { mockPictures } from '../data/pictures'
import { mockSpaces } from '../data/spaces'
import { mockTags } from '../data/tags'
import { resolvePicturePermissions } from '../permissions'
import { getMockSession } from '../session'

interface PictureListBody extends PictureQueryRequest {
  sortField?: string
  sortOrder?: string
}

const MAX_PAGE_SIZE = 20
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
const SIMILAR_PICTURE_IDS = ['p02', 'p05', 'p08', 'p11', 'p14']

/** 与后端 CIEDE2000 阈值 22 大致等价的 RGB 距离阈值，仅用于 mock。 */
const COLOR_DISTANCE_THRESHOLD = 100

function normalizeHex(raw?: string): string | null {
  if (!raw) return null
  let value = raw.trim()
  if (value.startsWith('#')) value = value.substring(1)
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return null
  return `#${value.toUpperCase()}`
}

function rgbOf(hex: string): { r: number; g: number; b: number } {
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16)
  }
}

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, data, message: 'ok' })
}

function fail(code: number, message: string) {
  return HttpResponse.json({ code, data: null, message })
}

/** 图片审核与批量抓取属于管理端能力，仅管理员可调用。 */
function adminSession(): LoginUserVO | null {
  const session = getMockSession()
  return session?.userRole === 'admin' ? session : null
}

function matchesText(picture: PictureVO, searchText: string, publicGallery: boolean): boolean {
  const haystack = [
    picture.name,
    picture.introduction,
    ...(publicGallery ? [] : [picture.ocrResult, picture.dominantColor]),
    ...(picture.tags ?? [])
  ]
    .filter((value): value is string => typeof value === 'string')
    .join(' ')
    .toLowerCase()
  return haystack.includes(searchText.toLowerCase())
}

/** 删除/上传后按空间内图片重新汇总用量。 */
function recalcSpaceUsage(spaceId?: string): void {
  if (!spaceId) return
  const space = mockSpaces.find((item) => item.id === spaceId)
  if (!space) return
  const pictures = mockPictures.filter((item) => item.spaceId === spaceId)
  space.totalCount = pictures.length
  space.totalSize = pictures.reduce((sum, item) => sum + (item.picSize ?? 0), 0)
}

function isFileLike(value: unknown): value is File {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as File).arrayBuffer === 'function' &&
    typeof (value as File).size === 'number'
  )
}

function stringField(value: FormDataEntryValue | null | undefined): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function findSpace(spaceId?: string): SpaceVO | undefined {
  return spaceId ? mockSpaces.find((item) => item.id === spaceId) : undefined
}

/** 返回副本，避免把当前会话的权限写回共享 mock 数据。 */
function withPermissions(picture: PictureVO): PictureVO {
  return {
    ...picture,
    permissionList: resolvePicturePermissions(
      picture,
      getMockSession(),
      findSpace(picture.spaceId)
    )
  }
}

/** 与真实后端一致：条数或容量已达上限时禁止继续上传。 */
function spaceQuotaError(space: SpaceVO | undefined) {
  if (!space) return null
  if ((space.totalCount ?? 0) >= (space.maxCount ?? Infinity)) {
    return fail(40301, '空间额度已满')
  }
  if ((space.totalSize ?? 0) >= (space.maxSize ?? Infinity)) {
    return fail(40301, '空间额度已满')
  }
  return null
}

function nextPictureId(): string {
  const next =
    mockPictures.reduce((max, picture) => {
      const value = Number(picture.id.replace(/^p/, ''))
      return Number.isFinite(value) ? Math.max(max, value) : max
    }, 0) + 1
  return `p${String(next).padStart(2, '0')}`
}

interface UploadSource {
  name: string
  size: number
  url?: string
}

function buildUploadedPicture(
  source: UploadSource,
  spaceId: string | undefined,
  name: string,
  session: LoginUserVO
): PictureVO {
  const now = new Date().toISOString()
  const extension = (source.name.split('.').pop() || 'jpg').toLowerCase()
  const id = nextPictureId()
  // 本地 mock 没有对象存储，用已有 mock 图作为上传后的预览占位。
  const placeholderIndex = (Number(id.replace(/^p/, '')) % 12) + 1
  const placeholderUrl = `/mock/pictures/p${String(placeholderIndex).padStart(2, '0')}.jpg`
  return {
    id,
    url: source.url ?? placeholderUrl,
    name,
    picSize: source.size,
    picFormat: extension === 'jpeg' ? 'jpg' : extension,
    userId: session.id,
    spaceId,
    reviewStatus: 1,
    createTime: now,
    editTime: now,
    updateTime: now,
    permissionList: []
  }
}

function saveUploadedPicture(
  source: UploadSource,
  spaceId: string | undefined,
  name: string,
  session: LoginUserVO
): PictureVO {
  const picture = buildUploadedPicture(source, spaceId, name, session)
  mockPictures.push(picture)
  recalcSpaceUsage(spaceId)
  return picture
}

function todayCountForUser(userId: string): number {
  const today = new Date().toISOString().slice(0, 10)
  return mockPictures.filter(
    (picture) => picture.userId === userId && picture.createTime?.slice(0, 10) === today
  ).length
}

function filterPictures(body: PictureListBody, includeAllSpaces = false): PictureVO[] {
  return mockPictures.filter((picture) => {
    if (body.spaceId) {
      if (picture.spaceId !== body.spaceId) return false
    } else if (!includeAllSpaces && picture.spaceId) {
      // 与真实接口一致：未传 spaceId 时只返回公共图库。
      return false
    }
    if (body.id && picture.id !== body.id) return false
    if (
      body.name?.trim() &&
      !picture.name.toLowerCase().includes(body.name.trim().toLowerCase())
    ) {
      return false
    }
    if (body.userId && picture.userId !== body.userId) return false
    if (body.reviewStatus !== undefined && picture.reviewStatus !== body.reviewStatus) return false
    if (body.aiFlagged) {
      if (picture.reviewStatus !== 0) return false
      if (!picture.reviewMessage?.startsWith('AI 审核标记')) return false
    }
    if (body.category && picture.category !== body.category) return false
    if (body.tags?.length && !body.tags.every((tag) => picture.tags?.includes(tag))) {
      return false
    }
    if (body.searchText?.trim() && !matchesText(picture, body.searchText.trim(), !includeAllSpaces && !body.spaceId)) return false
    return true
  })
}

function sortValue(picture: PictureVO, field: string): string | number {
  switch (field) {
    case 'name':
      return picture.name
    case 'picSize':
      return picture.picSize ?? 0
    case 'picWidth':
      return picture.picWidth ?? 0
    case 'picHeight':
      return picture.picHeight ?? 0
    case 'editTime':
      return picture.editTime ?? ''
    case 'updateTime':
      return picture.updateTime ?? ''
    default:
      return picture.createTime ?? ''
  }
}

function sortPictures(pictures: PictureVO[], body: PictureListBody): PictureVO[] {
  const field = body.sortField || 'createTime'
  const direction = body.sortOrder === 'ascend' ? 1 : -1
  return [...pictures].sort((left, right) => {
    const a = sortValue(left, field)
    const b = sortValue(right, field)
    if (typeof a === 'number' && typeof b === 'number') return (a - b) * direction
    return String(a).localeCompare(String(b)) * direction
  })
}

export const pictureHandlers = [
  http.post('*/api/picture/list/page', async ({ request }) => {
    if (!adminSession()) return fail(40100, '无权限')
    const body = (await request.json()) as PictureListBody
    const current = Math.max(1, Number(body.current) || 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(body.pageSize) || MAX_PAGE_SIZE))
    const filtered = sortPictures(filterPictures(body, true), body)
    const page: Page<PictureVO> = {
      current,
      pageSize,
      total: filtered.length,
      records: filtered
        .slice((current - 1) * pageSize, current * pageSize)
        .map(withPermissions)
    }
    return ok(page)
  }),

  http.post('*/api/picture/list/page/vo', async ({ request }) => {
    const body = (await request.json()) as PictureListBody
    const current = Math.max(1, Number(body.current) || 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(body.pageSize) || MAX_PAGE_SIZE))
    const filtered = sortPictures(filterPictures(body), body)
    const page: Page<PictureVO> = {
      current,
      pageSize,
      total: filtered.length,
      records: filtered
        .slice((current - 1) * pageSize, current * pageSize)
        .map(withPermissions)
    }
    return ok(page)
  }),

  http.get('*/api/picture/get/vo', ({ request }) => {
    const id = new URL(request.url).searchParams.get('id')
    if (!id) return fail(40000, 'id 不能为空')
    const picture = mockPictures.find((item) => item.id === id)
    if (!picture) return fail(40400, '请求数据不存在')
    return ok(withPermissions(picture))
  }),

  http.get('*/api/picture/tag_category', () => ok(mockTags)),

  http.post('*/api/picture/update', async ({ request }) => {
    if (!adminSession()) return fail(40100, '无权限')
    const body = (await request.json()) as PictureAdminUpdateRequest
    if (!body.id) return fail(40000, 'id 不能为空')
    const picture = mockPictures.find((item) => item.id === body.id)
    if (!picture) return fail(40400, '图片不存在')
    if (body.name !== undefined) {
      const name = body.name.trim()
      if (!name) return fail(40000, '图片名称不能为空')
      picture.name = name
    }
    if (body.introduction !== undefined) picture.introduction = body.introduction
    if (body.category !== undefined) picture.category = body.category
    if (body.tags !== undefined) picture.tags = [...body.tags]
    picture.editTime = new Date().toISOString()
    picture.updateTime = picture.editTime
    return ok(true)
  }),

  http.post('*/api/picture/edit', async ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const body = (await request.json()) as PictureEditRequest
    if (!body.id) return fail(40000, 'id 不能为空')
    const picture = mockPictures.find((item) => item.id === body.id)
    if (!picture) return fail(40400, '图片不存在')
    const permissions = resolvePicturePermissions(picture, session, findSpace(picture.spaceId))
    if (!permissions.includes('picture:edit')) return fail(40100, '无权限')

    if (body.name !== undefined) {
      const name = body.name.trim()
      if (!name) return fail(40000, '图片名称不能为空')
      picture.name = name
    }
    if (body.introduction !== undefined) picture.introduction = body.introduction.trim()
    if (body.category !== undefined) picture.category = body.category.trim()
    if (body.tags !== undefined) {
      picture.tags = [...new Set(body.tags.map((tag) => tag.trim()).filter(Boolean))]
    }
    // 与真实后端一致：非管理员编辑后重新进入待审核。
    if (session.userRole !== 'admin') picture.reviewStatus = 0
    picture.editTime = new Date().toISOString()
    picture.updateTime = picture.editTime
    return ok(true)
  }),

  http.get('*/api/picture/review/stats', () => {
    if (!adminSession()) return fail(40100, '无权限')
    const pending = mockPictures.filter((picture) => picture.reviewStatus === 0)
    return ok({
      pendingCount: pending.length,
      aiFlaggedCount: pending.filter((picture) =>
        picture.reviewMessage?.startsWith('AI 审核标记')
      ).length
    })
  }),

  http.post('*/api/picture/review/batch', async ({ request }) => {
    if (!adminSession()) return fail(40100, '无权限')
    const body = (await request.json()) as PictureReviewBatchRequest
    if (!Array.isArray(body.ids) || body.ids.length === 0) {
      return fail(40000, '请选择要审核的图片')
    }
    if (body.reviewStatus !== 1 && body.reviewStatus !== 2) {
      return fail(40000, '审核状态不合法')
    }
    const message = body.reviewMessage?.trim()
    if (body.reviewStatus === 2 && !message) {
      return fail(40000, '批量拒绝时必须填写审核意见')
    }
    const targets = body.ids.map((id) => mockPictures.find((picture) => picture.id === id))
    if (targets.some((picture) => !picture)) return fail(40400, '部分图片不存在')
    const reviewMessage = message || '管理员审核通过'
    for (const picture of targets) {
      picture!.reviewStatus = body.reviewStatus
      picture!.reviewMessage = reviewMessage
      picture!.editTime = new Date().toISOString()
      picture!.updateTime = picture!.editTime
    }
    return ok(targets.length)
  }),

  http.post('*/api/picture/review', async ({ request }) => {
    if (!adminSession()) return fail(40100, '无权限')
    const body = (await request.json()) as PictureReviewRequest
    if (!body.id) return fail(40000, 'id 不能为空')
    if (body.reviewStatus !== 1 && body.reviewStatus !== 2) {
      return fail(40000, '审核状态不合法')
    }
    const picture = mockPictures.find((item) => item.id === body.id)
    if (!picture) return fail(40400, '图片不存在')
    const message = body.reviewMessage?.trim()
    if (body.reviewStatus === 2 && !message) return fail(40000, '拒绝时必须填写审核意见')
    picture.reviewStatus = body.reviewStatus
    picture.reviewMessage = message || undefined
    picture.editTime = new Date().toISOString()
    picture.updateTime = picture.editTime
    return ok(true)
  }),

  http.post('*/api/picture/upload/batch', async ({ request }) => {
    const session = adminSession()
    if (!session) return fail(40100, '无权限')
    const body = (await request.json()) as PictureBatchFetchRequest
    const searchText = body.searchText?.trim()
    if (!searchText) return fail(40000, '搜索关键词不能为空')
    const requested = Math.floor(Number(body.count))
    if (!Number.isFinite(requested) || requested < 1) {
      return fail(40000, '抓取数量需在 1-20 之间')
    }
    const count = Math.min(20, requested)
    const spaceId = body.spaceId ? String(body.spaceId) : undefined
    const space = findSpace(spaceId)
    if (spaceId && !space) return fail(40400, '空间不存在')
    const quota = spaceQuotaError(space)
    if (quota) return quota
    const prefix = body.namePrefix?.trim() || searchText
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const created = Array.from({ length: count }, (_, index) =>
      saveUploadedPicture(
        { name: `${prefix}-${index + 1}.jpg`, size: 0, url: `/mock/fetched/${stamp}-${index + 1}.jpg` },
        spaceId,
        `${prefix} ${String(index + 1).padStart(2, '0')}`,
        session
      )
    )
    return ok(created.length)
  }),

  http.post('*/api/picture/delete', async ({ request }) => {
    const body = (await request.json()) as { id?: string }
    if (!body.id) return fail(40000, 'id 不能为空')
    const index = mockPictures.findIndex((picture) => picture.id === body.id)
    if (index === -1) return fail(40400, '图片不存在')
    const [removed] = mockPictures.splice(index, 1)
    recalcSpaceUsage(removed?.spaceId)
    return ok(true)
  }),

  http.post('*/api/picture/upload/url', async ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const body = (await request.json()) as {
      fileUrl?: string
      picName?: string
      spaceId?: string | number
    }
    const fileUrl = body.fileUrl?.trim()
    if (!fileUrl) return fail(40000, '文件地址不能为空')
    const spaceId = body.spaceId === undefined ? undefined : String(body.spaceId)
    const space = findSpace(spaceId)
    if (spaceId && !space) return fail(40400, '空间不存在')
    const quota = spaceQuotaError(space)
    if (quota) return quota
    const fileName = fileUrl.split('/').pop()?.split('?')[0] || 'url-image.jpg'
    const picName = body.picName?.trim() || fileName
    return ok(
      saveUploadedPicture({ name: fileName, size: 0, url: fileUrl }, spaceId, picName, session)
    )
  }),

  http.post('*/api/picture/upload/batch/files', async ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const form = await request.formData()
    const spaceId = stringField(form.get('spaceId'))
    const space = findSpace(spaceId)
    if (spaceId && !space) return fail(40400, '空间不存在')
    const quota = spaceQuotaError(space)
    if (quota) return quota

    const files = form.getAll('files').filter(isFileLike)
    if (files.length === 0) return fail(40000, '上传文件不能为空')
    if (files.some((file) => file.size === 0)) return fail(40000, '上传文件不能为空')
    if (files.some((file) => file.size > MAX_UPLOAD_BYTES)) {
      return fail(40000, '文件超过 10 MB')
    }

    const projectName = stringField(form.get('projectName')) ?? '未命名项目'
    const dateStamp = new Date().toISOString().slice(0, 10)
    const baseSequence = todayCountForUser(session.id)
    const result = files.map((file, index) => {
      const picName = `${projectName}_${session.userName}_${dateStamp}_${baseSequence + index + 1}`
      return saveUploadedPicture(file, spaceId, picName, session)
    })
    return ok(result)
  }),

  http.post('*/api/picture/upload', async ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const form = await request.formData()
    const spaceId = stringField(form.get('spaceId'))
    const space = findSpace(spaceId)
    if (spaceId && !space) return fail(40400, '空间不存在')
    const quota = spaceQuotaError(space)
    if (quota) return quota

    const file = form.get('file')
    if (!isFileLike(file) || file.size === 0) return fail(40000, '上传文件不能为空')
    if (file.size > MAX_UPLOAD_BYTES) return fail(40000, '文件超过 10 MB')
    const picName = stringField(form.get('picName')) ?? '上传图片'
    return ok(saveUploadedPicture(file, spaceId, picName, session))
  }),

  http.post('*/api/picture/search/image', async ({ request }) => {
    // 与后端保持一致：以图搜图需要登录。
    if (!getMockSession()) return fail(40100, '未登录')
    let limit = 10
    try {
      const form = await request.formData()
      const value = form.get('limit')
      if (typeof value === 'string') limit = Number(value) || limit
    } catch {
      // 非 multipart 请求时使用默认 limit。
    }
    const safeLimit = Math.min(MAX_PAGE_SIZE, Math.max(1, limit))
    // 只返回公共图库、已审核的图片，模拟后端的隐私过滤。
    const similar = SIMILAR_PICTURE_IDS.flatMap((id) => {
      const picture = mockPictures.find((item) => item.id === id)
      return picture && !picture.spaceId && picture.reviewStatus === 1 ? [picture] : []
    })
    return ok(similar.slice(0, safeLimit))
  }),

  http.post('*/api/picture/search/color', async ({ request }) => {
    const body = (await request.json()) as { picColor?: string; spaceId?: string; limit?: number }
    const wanted = normalizeHex(body.picColor)
    if (!wanted) return fail(40000, '颜色格式错误，需为 #RRGGBB')
    const pool = mockPictures.filter((picture) =>
      body.spaceId
        ? picture.spaceId === body.spaceId
        : !picture.spaceId && picture.reviewStatus === 1
    )
    const target = rgbOf(wanted)
    const matches = pool
      .map((picture) => {
        const hex = normalizeHex(picture.dominantColorHex)
        if (!hex) return { picture, distance: Number.POSITIVE_INFINITY }
        const color = rgbOf(hex)
        return {
          picture,
          distance: Math.hypot(target.r - color.r, target.g - color.g, target.b - color.b)
        }
      })
      .filter((item) => item.distance <= COLOR_DISTANCE_THRESHOLD)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, Math.min(50, Math.max(1, body.limit ?? 24)))
      .map((item) => item.picture)
    return ok(matches)
  }),

  http.get('*/api/picture/color_palette', async ({ request }) => {
    const url = new URL(request.url)
    const limit = Math.min(20, Math.max(1, Number(url.searchParams.get('limit')) || 8))
    const counts = new Map<string, number>()
    for (const picture of mockPictures) {
      if (picture.spaceId || picture.reviewStatus !== 1) continue
      const hex = normalizeHex(picture.dominantColorHex)
      if (!hex) continue
      counts.set(hex, (counts.get(hex) ?? 0) + 1)
    }
    const palette = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([hex]) => hex)
    return ok(palette)
  })
]
