import { http, HttpResponse } from 'msw'
import type { Page, PictureQueryRequest, PictureVO } from '@/api/types'
import { mockPictures } from '../data/pictures'
import { mockTags } from '../data/tags'

interface PictureListBody extends PictureQueryRequest {
  sortField?: string
  sortOrder?: string
}

const MAX_PAGE_SIZE = 20
const SIMILAR_PICTURE_IDS = ['p02', 'p05', 'p08', 'p11', 'p14']

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, data, message: 'ok' })
}

function fail(code: number, message: string) {
  return HttpResponse.json({ code, data: null, message })
}

function matchesText(picture: PictureVO, searchText: string): boolean {
  const haystack = [
    picture.name,
    picture.introduction,
    picture.ocrResult,
    picture.dominantColor,
    ...(picture.tags ?? [])
  ]
    .filter((value): value is string => typeof value === 'string')
    .join(' ')
    .toLowerCase()
  return haystack.includes(searchText.toLowerCase())
}

function filterPictures(body: PictureListBody): PictureVO[] {
  return mockPictures.filter((picture) => {
    if (body.spaceId) {
      if (picture.spaceId !== body.spaceId) return false
    } else if (picture.spaceId) {
      // 与真实接口一致：未传 spaceId 时只返回公共图库。
      return false
    }
    if (body.category && picture.category !== body.category) return false
    if (body.tags?.length && !body.tags.every((tag) => picture.tags?.includes(tag))) {
      return false
    }
    if (body.searchText?.trim() && !matchesText(picture, body.searchText.trim())) return false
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
  http.post('*/api/picture/list/page/vo', async ({ request }) => {
    const body = (await request.json()) as PictureListBody
    const current = Math.max(1, Number(body.current) || 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(body.pageSize) || MAX_PAGE_SIZE))
    const filtered = sortPictures(filterPictures(body), body)
    const page: Page<PictureVO> = {
      current,
      pageSize,
      total: filtered.length,
      records: filtered.slice((current - 1) * pageSize, current * pageSize)
    }
    return ok(page)
  }),

  http.get('*/api/picture/get/vo', ({ request }) => {
    const id = new URL(request.url).searchParams.get('id')
    if (!id) return fail(40000, 'id 不能为空')
    const picture = mockPictures.find((item) => item.id === id)
    if (!picture) return fail(40400, '请求数据不存在')
    return ok(picture)
  }),

  http.get('*/api/picture/tag_category', () => ok(mockTags)),

  http.post('*/api/picture/search/image', async ({ request }) => {
    let limit = 10
    try {
      const form = await request.formData()
      const value = form.get('limit')
      if (typeof value === 'string') limit = Number(value) || limit
    } catch {
      // 非 multipart 请求时使用默认 limit。
    }
    const safeLimit = Math.min(MAX_PAGE_SIZE, Math.max(1, limit))
    const similar = SIMILAR_PICTURE_IDS.flatMap((id) => {
      const picture = mockPictures.find((item) => item.id === id)
      return picture ? [picture] : []
    })
    return ok(similar.slice(0, safeLimit))
  }),

  http.post('*/api/picture/search/color', async ({ request }) => {
    const body = (await request.json()) as { picColor?: string; spaceId?: string }
    const wanted = body.picColor?.trim()
    if (!wanted) return fail(40000, '颜色不能为空')
    const pool = mockPictures.filter((picture) =>
      body.spaceId ? picture.spaceId === body.spaceId : !picture.spaceId
    )
    const matches = pool.filter(
      (picture) =>
        picture.dominantColorHex?.toLowerCase() === wanted.toLowerCase() ||
        picture.dominantColor === wanted
    )
    return ok(matches)
  })
]
