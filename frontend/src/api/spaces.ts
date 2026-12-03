import { clampPageSize, request } from './client'
import { normalizePage, type RawPage } from './page'
import {
  normalizeLevel,
  normalizeSpace,
  normalizeSpaceUser
} from './normalize'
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
    const page = normalizePage(raw)
    return { ...page, records: page.records.map(normalizeSpace) }
  },

  /** 管理后台空间分页：支持按 id / owner / 名称 / 等级 / 类型筛选。 */
  async adminListPage(query: SpaceQueryRequest): Promise<Page<SpaceVO>> {
    const raw = await request<RawPage<SpaceVO>>({
      url: '/space/list/page',
      method: 'post',
      data: { ...query, pageSize: clampPageSize(query.pageSize) }
    })
    const page = normalizePage(raw)
    return { ...page, records: page.records.map(normalizeSpace) }
  },

  add(payload: SpaceAddRequest): Promise<string> {
    return request<string>({ url: '/space/add', method: 'post', data: payload })
  },

  /** 空间 owner/管理员编辑名称与描述；真实后端为 `/space/edit`。 */
  update(payload: SpaceUpdateRequest): Promise<boolean> {
    return request<boolean>({ url: '/space/edit', method: 'post', data: payload })
  },

  /** 管理员更新空间信息、等级与额度。 */
  adminUpdate(payload: SpaceAdminUpdateRequest): Promise<boolean> {
    return request<boolean>({ url: '/space/update', method: 'post', data: payload })
  },

  remove(id: string): Promise<boolean> {
    return request<boolean>({ url: '/space/delete', method: 'delete', data: { id } })
  },

  async getVO(id: string): Promise<SpaceVO> {
    const space = await request<SpaceVO>({ url: '/space/get/vo', method: 'get', params: { id } })
    return normalizeSpace(space)
  },

  async listLevel(): Promise<LevelInfo[]> {
    const levels = await request<LevelInfo[]>({ url: '/space/list/level', method: 'get' })
    return levels.map(normalizeLevel)
  }
}

export const spaceUserApi = {
  async listMy(): Promise<SpaceUserVO[]> {
    const rows = await request<SpaceUserVO[]>({ url: '/spaceUser/list/my', method: 'post' })
    return rows.map(normalizeSpaceUser)
  },

  async list(spaceId: string): Promise<SpaceUserVO[]> {
    const rows = await request<SpaceUserVO[]>({
      url: '/spaceUser/list',
      method: 'post',
      data: { spaceId }
    })
    return rows.map(normalizeSpaceUser)
  },

  /** 真实后端返回新成员记录 ID（Long → string）。 */
  add(payload: SpaceUserAddRequest): Promise<string> {
    return request<string>({ url: '/spaceUser/add', method: 'post', data: payload })
  },

  edit(payload: SpaceUserUpdateRequest): Promise<boolean> {
    return request<boolean>({ url: '/spaceUser/edit', method: 'post', data: payload })
  },

  remove(id: string): Promise<boolean> {
    return request<boolean>({ url: '/spaceUser/delete', method: 'post', data: { id } })
  }
}
