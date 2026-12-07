/**
 * 协作房间可用性判断与 WebSocket 地址解析。
 *
 * 后端握手只接受公共图片或团队空间图片；私有空间即使有编辑权限也不提供
 * 协作入口，因此详情页和房间页共用同一套判断。
 */
export type CollabAvailability = 'available' | 'need-login' | 'no-permission' | 'private-space'

export interface CollabAvailabilityInput {
  loggedIn: boolean
  canEdit: boolean
  /** 未提供表示公共图库图片；`1` 为团队空间，`0` 为私有空间。 */
  spaceType?: number
}

export function collabAvailability(input: CollabAvailabilityInput): CollabAvailability {
  if (!input.loggedIn) return 'need-login'
  if (!input.canEdit) return 'no-permission'
  if (input.spaceType !== undefined && input.spaceType !== 1) return 'private-space'
  return 'available'
}

function currentOrigin(): string {
  if (typeof location !== 'undefined' && location.origin) return location.origin
  return 'http://localhost'
}

/**
 * 把 HTTP API 基址解析成协作 WebSocket 地址：
 * `/api` → `ws://host/api/ws/picture/edit?pictureId=...`，`https` → `wss`。
 */
export function resolveCollabUrl(pictureId: string, apiBase = import.meta.env.VITE_API_BASE ?? '/api'): string {
  const base = new URL(apiBase, currentOrigin())
  const protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
  const path = `${base.pathname.replace(/\/+$/, '')}/ws/picture/edit`
  const search = new URLSearchParams({ pictureId })
  return `${protocol}//${base.host}${path}?${search.toString()}`
}
