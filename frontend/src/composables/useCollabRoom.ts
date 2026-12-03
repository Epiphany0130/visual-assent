import {
  getCurrentScope,
  onScopeDispose,
  ref,
  toValue,
  type MaybeRefOrGetter,
  type Ref
} from 'vue'
import type { CollabServerMessage, EditAction } from '@/api/types'
import { useUserStore } from '@/stores/user'
import { createCollabSocket, type CollabSocketFactory, type CollabSocketLike } from '@/collab/socket'

export type CollabStatus = 'loading' | 'forbidden' | 'not-found' | 'ready' | 'unavailable'
export type CollabConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected'

export interface CollabView {
  scale: number
  rotation: number
}

export interface UseCollabRoomOptions {
  pictureId: MaybeRefOrGetter<string>
  socketFactory?: CollabSocketFactory
  lockTimeoutMs?: number
  /** 视图先校验图片与空间可用性，再手动调用 `reconnect()` 建立连接。 */
  autoConnect?: boolean
  /** 未提供时从用户 store 读取，便于测试注入固定用户。 */
  currentUserId?: string
}

export interface UseCollabRoomReturn {
  status: Ref<CollabStatus>
  connectionState: Ref<CollabConnectionState>
  canEdit: Ref<boolean>
  editorName: Ref<string | null>
  lockExpired: Ref<boolean>
  messages: Ref<CollabServerMessage[]>
  view: Ref<CollabView>
  enterEdit: () => void
  exitEdit: () => void
  sendAction: (action: EditAction) => void
  reconnect: () => void
  disconnect: () => void
}

const MIN_SCALE = 0.25
const MAX_SCALE = 3
const ZOOM_STEP = 1.25
const MAX_MESSAGES = 100

function round(value: number): number {
  return Math.round(value * 100) / 100
}

function resolveCurrentUserId(explicit?: string): string | null {
  if (explicit) return explicit
  try {
    return useUserStore().user?.id ?? null
  } catch {
    return null
  }
}

function parseServerMessage(data: unknown): CollabServerMessage | null {
  if (typeof data !== 'string') return null
  try {
    const parsed = JSON.parse(data) as CollabServerMessage
    if (!parsed || typeof parsed.type !== 'string') return null
    return parsed
  } catch {
    return null
  }
}

function isMissingPictureMessage(message: CollabServerMessage): boolean {
  if (message.type !== 'ERROR') return false
  return /不存在|not found|404/i.test(message.message ?? '')
}

export function useCollabRoom(options: UseCollabRoomOptions): UseCollabRoomReturn {
  const socketFactory = options.socketFactory ?? createCollabSocket
  const lockTimeoutMs = options.lockTimeoutMs ?? 3000
  const currentUserId = resolveCurrentUserId(options.currentUserId)

  const status = ref<CollabStatus>('loading')
  const connectionState = ref<CollabConnectionState>(
    options.autoConnect === false ? 'disconnected' : 'connecting'
  )
  const canEdit = ref(false)
  const editorName = ref<string | null>(null)
  const lockExpired = ref(false)
  const messages = ref<CollabServerMessage[]>([])
  const view = ref<CollabView>({ scale: 1, rotation: 0 })

  let socket: CollabSocketLike | null = null
  let lockTimer: ReturnType<typeof setTimeout> | null = null
  let manualClose = false

  function clearLockTimer(): void {
    if (lockTimer === null) return
    clearTimeout(lockTimer)
    lockTimer = null
  }

  function pushMessage(message: CollabServerMessage): void {
    messages.value = [...messages.value, message].slice(-MAX_MESSAGES)
  }

  function applyAction(action: EditAction | undefined): void {
    const current = view.value
    switch (action) {
      case 'ZOOM_IN':
        view.value = { ...current, scale: round(Math.min(MAX_SCALE, current.scale * ZOOM_STEP)) }
        break
      case 'ZOOM_OUT':
        view.value = { ...current, scale: round(Math.max(MIN_SCALE, current.scale / ZOOM_STEP)) }
        break
      case 'ROTATE_RIGHT':
        view.value = { ...current, rotation: (current.rotation + 90) % 360 }
        break
      case 'ROTATE_LEFT':
        view.value = { ...current, rotation: (current.rotation - 90) % 360 }
        break
      default:
        break
    }
  }

  function stopForNotFound(): void {
    status.value = 'not-found'
    connectionState.value = 'disconnected'
    canEdit.value = false
    editorName.value = null
    clearLockTimer()
    if (socket) {
      manualClose = true
      socket.close()
      socket = null
    }
  }

  function handleMessage(event: MessageEvent): void {
    const message = parseServerMessage(event.data)
    if (!message) return
    pushMessage(message)

    switch (message.type) {
      case 'INFO':
        break
      case 'ERROR':
        if (isMissingPictureMessage(message)) stopForNotFound()
        break
      case 'ENTER_EDIT': {
        clearLockTimer()
        if (message.user?.id && message.user.id === currentUserId) {
          canEdit.value = true
          editorName.value = null
          lockExpired.value = false
        } else {
          canEdit.value = false
          editorName.value = message.user?.userName ?? '其他用户'
        }
        break
      }
      case 'EXIT_EDIT':
        clearLockTimer()
        canEdit.value = false
        editorName.value = null
        lockExpired.value = false
        break
      case 'EDIT_ACTION':
        applyAction(message.editAction)
        if (message.user?.id && message.user.id !== currentUserId) {
          // 收到其他编辑者的动作，说明当前用户处于只读状态。
          canEdit.value = false
          editorName.value = message.user.userName ?? '其他用户'
        }
        break
      default:
        break
    }
  }

  function attach(socketInstance: CollabSocketLike): void {
    let opened = false
    socketInstance.onopen = () => {
      if (socket !== socketInstance) return
      opened = true
      connectionState.value = 'connected'
      status.value = 'ready'
    }
    socketInstance.onmessage = (event) => {
      if (socket !== socketInstance) return
      handleMessage(event)
    }
    socketInstance.onclose = () => {
      if (socket !== socketInstance) return
      socket = null
      if (manualClose || status.value === 'not-found') {
        connectionState.value = 'disconnected'
        return
      }
      // 握手被拒绝（未登录/无权限/图片不存在）时不会触发 open，重连也不会成功，
      // 直接进入 unavailable，避免前端无限重连。
      if (!opened) {
        connectionState.value = 'disconnected'
        status.value = 'unavailable'
        return
      }
      connectionState.value = 'reconnecting'
    }
    socketInstance.onerror = () => {
      if (socket !== socketInstance) return
      if (connectionState.value === 'connecting') connectionState.value = 'reconnecting'
    }
  }

  function startSocket(): void {
    clearLockTimer()
    connectionState.value = 'connecting'
    try {
      socket = socketFactory(toValue(options.pictureId))
    } catch {
      socket = null
      status.value = 'unavailable'
      connectionState.value = 'disconnected'
      return
    }
    attach(socket)
  }

  function reconnect(): void {
    // 图片不存在是终态，重连也不会成功。
    if (status.value === 'not-found') return
    if (socket) {
      manualClose = true
      socket.close()
      socket = null
    }
    manualClose = false
    canEdit.value = false
    editorName.value = null
    lockExpired.value = false
    status.value = 'loading'
    startSocket()
  }

  function disconnect(): void {
    manualClose = true
    clearLockTimer()
    if (socket) {
      socket.close()
      socket = null
    }
    connectionState.value = 'disconnected'
    canEdit.value = false
    editorName.value = null
    lockExpired.value = false
  }

  function enterEdit(): void {
    if (connectionState.value !== 'connected' || canEdit.value) return
    socket?.send(JSON.stringify({ type: 'ENTER_EDIT' }))
    lockExpired.value = false
    clearLockTimer()
    // 服务端无确认时不能继续写，超时后进入只读，等待后续动作揭示编辑者。
    lockTimer = setTimeout(() => {
      lockTimer = null
      canEdit.value = false
      editorName.value = null
      lockExpired.value = true
    }, lockTimeoutMs)
  }

  function exitEdit(): void {
    if (!canEdit.value) return
    clearLockTimer()
    canEdit.value = false
    editorName.value = null
    lockExpired.value = false
    socket?.send(JSON.stringify({ type: 'EXIT_EDIT' }))
  }

  function sendAction(action: EditAction): void {
    if (!canEdit.value || connectionState.value !== 'connected') return
    // 本地先乐观更新，再发给服务端广播给其他客户端。
    applyAction(action)
    socket?.send(JSON.stringify({ type: 'EDIT_ACTION', editAction: action }))
  }

  if (options.autoConnect !== false) startSocket()

  if (getCurrentScope()) {
    onScopeDispose(() => disconnect())
  }

  return {
    status,
    connectionState,
    canEdit,
    editorName,
    lockExpired,
    messages,
    view,
    enterEdit,
    exitEdit,
    sendAction,
    reconnect,
    disconnect
  }
}
