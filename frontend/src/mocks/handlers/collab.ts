import { ws } from 'msw'
import type { CollabClientMessage, CollabServerMessage, EditAction } from '@/api/types'
import { mockPictures } from '../data/pictures'
import { mockSpaces } from '../data/spaces'
import { getMockSession } from '../session'

const EDIT_ACTIONS: EditAction[] = ['ZOOM_IN', 'ZOOM_OUT', 'ROTATE_LEFT', 'ROTATE_RIGHT']

/** 协作房间的 mock WebSocket：按 D13 的消息格式回执与广播。 */
export const collabLink = ws.link('*/api/ws/picture/edit')

function send(client: { send: (data: string) => void }, message: CollabServerMessage): void {
  client.send(JSON.stringify(message))
}

/** 先让 ERROR 出队再关闭连接，否则客户端可能只看到 close 而拿不到原因。 */
function reject(
  client: { send: (data: string) => void; close: (code?: number, reason?: string) => void },
  message: CollabServerMessage,
  code: number,
  reason: string
): void {
  send(client, message)
  setTimeout(() => client.close(code, reason), 10)
}

function parseClientMessage(raw: unknown): CollabClientMessage | null {
  if (typeof raw !== 'string') return null
  try {
    const parsed = JSON.parse(raw) as CollabClientMessage
    if (!parsed || typeof parsed.type !== 'string') return null
    return parsed
  } catch {
    return null
  }
}

const collabHandler = collabLink.addEventListener('connection', ({ client }) => {  const pictureId = new URL(client.url).searchParams.get('pictureId') ?? ''
  const session = getMockSession()

  if (!session) {
    reject(client, { type: 'ERROR', message: '未登录，无法进入协作房间', pictureId }, 4001, '未登录')
    return
  }

  const picture = mockPictures.find((item) => item.id === pictureId)
  if (!picture) {
    reject(client, { type: 'ERROR', message: '图片不存在，无法进入协作房间', pictureId }, 4004, '图片不存在')
    return
  }

  if (picture.spaceId) {
    const space = mockSpaces.find((item) => item.id === picture.spaceId)
    if (space && space.spaceType !== 1) {
      reject(client, { type: 'ERROR', message: '私有空间不提供协作编辑', pictureId }, 4003, '私有空间')
      return
    }
  }

  send(client, {
    type: 'INFO',
    message: `${session.userName} 进入了协作房间`,
    user: session,
    pictureId
  })

  client.addEventListener('message', (event) => {
    const message = parseClientMessage(event.data)
    if (!message) return

    if (message.type === 'ENTER_EDIT') {
      collabLink.broadcast(
        JSON.stringify({
          type: 'ENTER_EDIT',
          message: `${session.userName} 开始编辑`,
          user: session,
          pictureId
        } satisfies CollabServerMessage)
      )
      return
    }

    if (message.type === 'EXIT_EDIT') {
      collabLink.broadcast(
        JSON.stringify({
          type: 'EXIT_EDIT',
          message: `${session.userName} 退出了编辑`,
          user: session,
          pictureId
        } satisfies CollabServerMessage)
      )
      return
    }

    if (message.type === 'EDIT_ACTION') {
      if (!message.editAction || !EDIT_ACTIONS.includes(message.editAction)) {
        send(client, { type: 'ERROR', message: '不支持的编辑动作', pictureId })
        return
      }
      // 只广播给其他客户端，本地由操作者做乐观更新。
      collabLink.broadcastExcept(
        client,
        JSON.stringify({
          type: 'EDIT_ACTION',
          editAction: message.editAction,
          user: session,
          pictureId
        } satisfies CollabServerMessage)
      )
    }
  })
})

export const collabHandlers = [collabHandler]
