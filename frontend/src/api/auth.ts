import { request } from './client'
import type { LoginRequest, LoginUserVO, RegisterRequest } from './types'

export const authApi = {
  login(payload: LoginRequest): Promise<LoginUserVO> {
    return request<LoginUserVO>({ url: '/user/login', method: 'post', data: payload })
  },

  register(payload: RegisterRequest): Promise<string> {
    return request<string>({ url: '/user/register', method: 'post', data: payload })
  },

  /** 会话恢复：未登录时不触发全局 401 跳转。 */
  getLoginUser(): Promise<LoginUserVO> {
    return request<LoginUserVO>({
      url: '/user/get/login',
      method: 'get',
      skipAuthRedirect: true
    })
  },

  updateDisplayName(userName: string): Promise<LoginUserVO> {
    return request<LoginUserVO>({ url: '/user/me/display-name', method: 'post', data: { userName } })
  },

  logout(): Promise<boolean> {
    return request<boolean>({ url: '/user/logout', method: 'post' })
  }
}
