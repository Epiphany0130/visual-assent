import { clampPageSize, request } from './client'
import { normalizePage, type RawPage } from './page'
import type {
  LevelInfo,
  Page,
  SpaceAddRequest,
  SpaceAdminUpdateRequest,
  SpaceQueryRequest,
  SpaceUpdateRequest,
  SpaceUserAddRequest,
  SpaceUserUpdateRequest,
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

  /** 管理后台空间分页：支持按 id / owner / 名称 / 等级 / 类型筛选。 */
  async adminListPage(query: SpaceQueryRequest): Promise<Page<SpaceVO>> {
    const raw = await request<RawPage<SpaceVO>>({
      url: '/space/list/page',
      method: 'post',
      data: { ...query, pageSize: clampPageSize(query.pageSize) }
    })
    return normalizePage(raw)
  },

  add(payload: SpaceAddRequest): Promise<string> {
    return request<string>({ url: '/space/add', method: 'post', data: payload })
  },

  update(payload: SpaceUpdateRequest): Promise<boolean> {
    return request<boolean>({ url: '/space/update', method: 'post', data: payload })
  },

  /** 管理员更新空间信息、等级与额度。 */
  adminUpdate(payload: SpaceAdminUpdateRequest): Promise<boolean> {
    return request<boolean>({ url: '/space/update', method: 'post', data: payload })
  },

  remove(id: string): Promise<boolean> {
    return request<boolean>({ url: '/space/delete', method: 'delete', data: { id } })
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
  },

  list(spaceId: string): Promise<SpaceUserVO[]> {
    return request<SpaceUserVO[]>({ url: '/spaceUser/list', method: 'post', data: { spaceId } })
  },

  add(payload: SpaceUserAddRequest): Promise<boolean> {
    return request<boolean>({ url: '/spaceUser/add', method: 'post', data: payload })
  },

  edit(payload: SpaceUserUpdateRequest): Promise<boolean> {
    return request<boolean>({ url: '/spaceUser/edit', method: 'post', data: payload })
  },

  remove(id: string): Promise<boolean> {
    return request<boolean>({ url: '/spaceUser/delete', method: 'post', data: { id } })
  }
}
