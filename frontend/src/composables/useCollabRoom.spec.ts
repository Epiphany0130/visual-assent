import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EditAction } from '@/api/types'
import { type CollabSocketLike } from '@/collab/socket'
import { useCollabRoom } from './useCollabRoom'

class FakeSocket implements CollabSocketLike {
  static instances: FakeSocket[] = []

  sent: string[] = []
  closed = false
  onopen: ((event: Event) => void) | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null
  onerror: ((event: Event) => void) | null = null

  constructor(public pictureId: string) {
    FakeSocket.instances.push(this)
  }

  send(data: string): void {
    this.sent.push(data)
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.onclose?.({} as CloseEvent)
  }

  open(): void {
    this.onopen?.({} as Event)
  }

  receive(message: unknown): void {
    this.onmessage?.({ data: JSON.stringify(message) } as MessageEvent)
  }

  messagesOfType(type: string): unknown[] {
    return this.sent
      .map((raw) => JSON.parse(raw) as { type: string })
      .filter((message) => message.type === type)
  }
}

const USER = {
  id: 'u01',
  userAccount: 'demo',
  userName: 'Demo 创作者',
  userRole: 'user' as const
}

const OTHER_USER = {
  id: 'u02',
  userAccount: 'team',
  userName: 'Team 管理员',
  userRole: 'user' as const
}

function setup(lockTimeoutMs = 3000) {
  const factory = vi.fn((pictureId: string) => new FakeSocket(pictureId))
  const room = useCollabRoom({
    pictureId: 'p01',
    socketFactory: factory,
    lockTimeoutMs,
    currentUserId: USER.id
  })
  return { room, factory }
}

function connect(lockTimeoutMs = 3000) {
  const state = setup(lockTimeoutMs)
  const socket = FakeSocket.instances[0]
  socket.open()
  return { ...state, socket }
}

function enterAsEditor(lockTimeoutMs = 3000) {
  const state = connect(lockTimeoutMs)
  state.room.enterEdit()
  state.socket.receive({ type: 'ENTER_EDIT', user: USER })
  return state
}

beforeEach(() => {
  FakeSocket.instances = []
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useCollabRoom', () => {
  it('connects on creation and exposes the connected state', () => {
    const { room, factory } = setup()

    expect(factory).toHaveBeenCalledWith('p01')
    expect(room.status.value).toBe('loading')
    expect(room.connectionState.value).toBe('connecting')

    FakeSocket.instances[0]?.open()

    expect(room.status.value).toBe('ready')
    expect(room.connectionState.value).toBe('connected')
    expect(room.view.value).toEqual({ scale: 1, rotation: 0 })
  })

  it('only becomes editable after the server confirms ENTER_EDIT for the current user', () => {
    const { room, socket } = connect()

    room.enterEdit()

    expect(socket.messagesOfType('ENTER_EDIT')).toHaveLength(1)
    expect(room.canEdit.value).toBe(false)

    socket.receive({ type: 'ENTER_EDIT', user: USER })

    expect(room.canEdit.value).toBe(true)
    expect(room.editorName.value).toBeNull()
  })

  it('falls back to read-only when the editor lock times out without confirmation', () => {
    vi.useFakeTimers()
    const { room, socket } = connect(1000)

    room.enterEdit()
    vi.advanceTimersByTime(1000)

    expect(room.canEdit.value).toBe(false)
    expect(room.editorName.value).toBeNull()
    expect(room.lockExpired.value).toBe(true)
    expect(socket.closed).toBe(false)

    socket.receive({ type: 'EDIT_ACTION', editAction: 'ZOOM_IN', user: OTHER_USER })

    expect(room.editorName.value).toBe('Team 管理员')
  })

  it('applies remote EDIT_ACTION messages to the preview view', () => {
    const { room, socket } = connect()

    socket.receive({ type: 'EDIT_ACTION', editAction: 'ZOOM_IN' })
    expect(room.view.value.scale).toBe(1.25)

    socket.receive({ type: 'EDIT_ACTION', editAction: 'ROTATE_RIGHT' })
    expect(room.view.value.rotation).toBe(90)

    socket.receive({ type: 'EDIT_ACTION', editAction: 'ROTATE_LEFT' })
    expect(room.view.value.rotation).toBe(0)
  })

  it('sends actions only for the editor after applying them optimistically', () => {
    const { room, socket } = enterAsEditor()
    socket.sent.length = 0

    room.sendAction('ZOOM_IN')

    expect(room.view.value.scale).toBe(1.25)
    expect(socket.messagesOfType('EDIT_ACTION')).toEqual([
      { type: 'EDIT_ACTION', editAction: 'ZOOM_IN' }
    ])
  })

  it('does not send actions while read-only', () => {
    const { room, socket } = connect()
    socket.sent.length = 0

    const actions: EditAction[] = ['ZOOM_IN', 'ZOOM_OUT', 'ROTATE_LEFT', 'ROTATE_RIGHT']
    for (const action of actions) room.sendAction(action)

    expect(socket.sent).toEqual([])
    expect(room.view.value).toEqual({ scale: 1, rotation: 0 })
  })

  it('marks the connection as reconnecting after a close and reconnects on demand', () => {
    const { room, factory, socket } = connect()

    socket.onclose?.({} as CloseEvent)
    expect(room.connectionState.value).toBe('reconnecting')

    room.reconnect()

    expect(factory).toHaveBeenCalledTimes(2)
    expect(room.connectionState.value).toBe('connecting')

    FakeSocket.instances[1]?.open()
    expect(room.connectionState.value).toBe('connected')
    expect(room.status.value).toBe('ready')
  })

  it('stops reconnecting after the server reports a missing picture', () => {
    const { room, factory, socket } = connect()

    socket.receive({ type: 'ERROR', message: '图片不存在，无法进入协作房间' })

    expect(room.status.value).toBe('not-found')
    expect(room.connectionState.value).toBe('disconnected')
    expect(socket.closed).toBe(true)

    room.reconnect()
    expect(factory).toHaveBeenCalledTimes(1)
  })

  it('disconnects the socket and clears the pending lock timer', () => {
    vi.useFakeTimers()
    const { room, socket } = connect(1000)

    room.enterEdit()
    room.disconnect()

    expect(socket.closed).toBe(true)
    expect(room.connectionState.value).toBe('disconnected')

    vi.advanceTimersByTime(5000)
    expect(room.canEdit.value).toBe(false)
    expect(room.connectionState.value).toBe('disconnected')
  })

  it('records activity messages and clears the editor on EXIT_EDIT', () => {
    const { room, socket } = connect()

    socket.receive({ type: 'INFO', message: 'Demo 进入了协作房间', user: USER })
    socket.receive({ type: 'ENTER_EDIT', user: OTHER_USER })
    expect(room.editorName.value).toBe('Team 管理员')
    expect(room.canEdit.value).toBe(false)

    socket.receive({ type: 'EXIT_EDIT', user: OTHER_USER })

    expect(room.editorName.value).toBeNull()
    expect(room.messages.value.some((message) => message.type === 'INFO')).toBe(true)
  })

  it('does not connect when autoConnect is disabled until reconnect is called', () => {
    const factory = vi.fn((pictureId: string) => new FakeSocket(pictureId))
    const room = useCollabRoom({
      pictureId: 'p01',
      socketFactory: factory,
      autoConnect: false,
      currentUserId: USER.id
    })

    expect(factory).not.toHaveBeenCalled()
    expect(room.connectionState.value).toBe('disconnected')

    room.reconnect()
    expect(factory).toHaveBeenCalledTimes(1)
  })

  it('does not loop reconnecting when the handshake closes before open', () => {
    const { room } = setup()
    const socket = FakeSocket.instances[0]

    // 握手被后端拒绝时只会触发 close，不会触发 open。
    socket.onclose?.({} as CloseEvent)

    expect(room.connectionState.value).toBe('disconnected')
    expect(room.status.value).toBe('unavailable')
  })

  it('exposes unavailable when the socket factory throws', () => {
    const room = useCollabRoom({
      pictureId: 'p01',
      socketFactory: () => {
        throw new Error('WebSocket unavailable')
      },
      currentUserId: USER.id
    })

    expect(room.status.value).toBe('unavailable')
    expect(room.connectionState.value).toBe('disconnected')
  })
})
