import type { InjectionKey } from 'vue'
import { resolveCollabUrl } from '@/utils/collab'

/** 协作 socket 的最小接口；测试注入 FakeSocket，避免依赖 jsdom 的 WebSocket。 */
export interface CollabSocketLike {
  send(data: string): void
  close(): void
  onopen: ((event: Event) => void) | null
  onmessage: ((event: MessageEvent) => void) | null
  onclose: ((event: CloseEvent) => void) | null
  onerror: ((event: Event) => void) | null
}

export type CollabSocketFactory = (pictureId: string) => CollabSocketLike

/** 房间组件通过 provide 注入工厂，测试无需真实网络连接。 */
export const COLLAB_SOCKET_FACTORY_KEY: InjectionKey<CollabSocketFactory> = Symbol(
  'collab-socket-factory'
)

/** 创建指向 `/api/ws/picture/edit` 的 WebSocket，协议随页面 http/https 切换。 */
export function createCollabSocket(pictureId: string): CollabSocketLike {
  return new WebSocket(resolveCollabUrl(pictureId))
}
