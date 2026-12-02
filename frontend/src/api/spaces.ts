import { clampPageSize, request } from './client'
import { normalizePage, type RawPage } from './page'
import type {
  LevelInfo,
  Page,
  SpaceAddRequest,
  SpaceQueryRequest,
  SpaceUserVO,
  SpaceVO
} from './types'

export const spaceApi = {
  async listPage(query: SpaceQueryRequest): Promise<Page<SpaceVO>> {
    const raw = await request<RawPage<SpaceVO>>({
      url: '/space/list/page/vo',
      method: 'post',
      data: { ...query, pageSize: clampPageSize(query.pageSize) }
    })
    return normalizePage(raw)
  },

  add(payload: SpaceAddRequest): Promise<string> {
    return request<string>({ url: '/space/add', method: 'post', data: payload })
  },

  getVO(id: string): Promise<SpaceVO> {
    return request<SpaceVO>({ url: '/space/get/vo', method: 'get', params: { id } })
  },

  listLevel(): Promise<LevelInfo[]> {
    return request<LevelInfo[]>({ url: '/space/list/level', method: 'get' })
  }
}

export const spaceUserApi = {
  listMy(): Promise<SpaceUserVO[]> {
    return request<SpaceUserVO[]>({ url: '/spaceUser/list/my', method: 'post' })
  }
}
