import { request } from './client'
import type { LogAddRequest } from './types'

export const logApi = {
  share(payload: LogAddRequest): Promise<boolean> {
    return request<boolean>({ url: '/log/add/share', method: 'post', data: payload })
  },

  download(payload: LogAddRequest): Promise<boolean> {
    return request<boolean>({ url: '/log/add/download', method: 'post', data: payload })
  }
}
