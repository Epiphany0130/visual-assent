import { clampPageSize, request } from './client'
import { normalizePage, type RawPage } from './page'
import type {
  Page,
  UserAddRequest,
  UserQueryRequest,
  UserUpdateRequest,
  UserVO
} from './types'

export const userApi = {
  async listPage(query: UserQueryRequest): Promise<Page<UserVO>> {
    const raw = await request<RawPage<UserVO>>({
      url: '/user/list/page/vo',
      method: 'post',
      data: { ...query, pageSize: clampPageSize(query.pageSize) }
    })
    return normalizePage(raw)
  },

  add(payload: UserAddRequest): Promise<string> {
    return request<string>({ url: '/user/add', method: 'post', data: payload })
  },

  update(payload: UserUpdateRequest): Promise<boolean> {
    return request<boolean>({ url: '/user/update', method: 'post', data: payload })
  },

  remove(id: string): Promise<boolean> {
    return request<boolean>({ url: '/user/delete', method: 'post', data: { id } })
  }
}
