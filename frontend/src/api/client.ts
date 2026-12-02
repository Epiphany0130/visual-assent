import axios, {
  type AxiosError,
  type AxiosRequestConfig,
  type AxiosResponse
} from 'axios'
import type { ApiEnvelope } from './types'

/** `request` 的配置：在 axios 配置外增加 401 跳转开关。 */
export interface RequestConfig extends AxiosRequestConfig {
  /** 为 true 时不触发全局未授权处理器（例如会话恢复请求）。 */
  skipAuthRedirect?: boolean
}

/** 请求层统一抛出的错误，`code = -1` 表示网络或响应格式错误。 */
export class ApiError extends Error {
  readonly code: number
  readonly status?: number

  constructor(code: number, message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

const DEFAULT_PAGE_SIZE = 20

let unauthorizedHandler: () => void = () => {}

export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler
}

/** 公开列表的 pageSize 上限为 20；缺省时按 20 请求。 */
export function clampPageSize(pageSize?: number): number {
  if (pageSize === undefined) return DEFAULT_PAGE_SIZE
  return Math.min(pageSize, DEFAULT_PAGE_SIZE)
}

function isEnvelope(value: unknown): value is ApiEnvelope<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ApiEnvelope<unknown>).code === 'number'
  )
}

function skipsAuthRedirect(config: unknown): boolean {
  return (config as RequestConfig | undefined)?.skipAuthRedirect === true
}

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE ?? '/api',
  withCredentials: true
})

http.interceptors.response.use(
  (response: AxiosResponse) => {
    const envelope: unknown = response.data
    if (!isEnvelope(envelope)) {
      throw new ApiError(-1, '响应格式异常', response.status)
    }
    if (envelope.code === 0) {
      return envelope.data as unknown as AxiosResponse
    }
    if (envelope.code === 40100) {
      if (!skipsAuthRedirect(response.config)) unauthorizedHandler()
      throw new ApiError(envelope.code, envelope.message || '登录已过期', response.status)
    }
    throw new ApiError(envelope.code, envelope.message || '请求失败', response.status)
  },
  (error: AxiosError<ApiEnvelope<unknown>>) => {
    const status = error.response?.status
    const envelope: unknown = error.response?.data
    if (isEnvelope(envelope) && envelope.code !== 0) {
      if (envelope.code === 40100 && !skipsAuthRedirect(error.config)) {
        unauthorizedHandler()
      }
      throw new ApiError(envelope.code, envelope.message || '请求失败', status)
    }
    throw new ApiError(-1, error.message || '网络异常', status)
  }
)

/** 发起请求并解包 `{ code, data, message }`，成功时直接返回 `data`。 */
export function request<T>(config: RequestConfig): Promise<T> {
  // 响应拦截器已把信封解包为 data，这里的类型断言与之对应。
  return http.request<unknown, T>(config) as Promise<T>
}
