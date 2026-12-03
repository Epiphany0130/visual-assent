// @vitest-environment node
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { setupServer } from 'msw/node'
import { collabHandlers } from './collab'
import { setMockSession, clearMockSession } from '../session'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => store.set(key, value),
  removeItem: (key: string) => store.delete(key),
  clear: () => store.clear()
})

const server = setupServer(...collabHandlers)

beforeAll(() => server.listen())
afterAll(() => server.close())

function openSocket(url: string): Promise<{ socket: WebSocket; incoming: any[] }> {
  const incoming: any[] = []
  const socket = new WebSocket(url)
  socket.addEventListener('message', (event) => {
    incoming.push(JSON.parse(String(event.data)))
  })
  return new Promise((resolve, reject) => {
    socket.addEventListener('open', () => resolve({ socket, incoming }), { once: true })
    socket.addEventListener('error', () => reject(new Error('socket error')), { once: true })
  })
}

async function nextMessage(
  incoming: any[],
  predicate?: (message: any) => boolean
): Promise<any> {
  const deadline = Date.now() + 1500
  while (Date.now() < deadline) {
    const found = incoming.find((message) => !predicate || predicate(message))
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('timeout')
}

it('sends an INFO join message and confirms ENTER_EDIT', async () => {
  clearMockSession()
  setMockSession({
    id: 'u01',
    userAccount: 'demo',
    userName: 'Demo 创作者',
    userRole: 'user'
  })

  const { socket, incoming } = await openSocket('ws://localhost/api/ws/picture/edit?pictureId=p01')
  const info = await nextMessage(incoming, (message) => message.type === 'INFO')
  expect(info.user.id).toBe('u01')

  socket.send(JSON.stringify({ type: 'ENTER_EDIT' }))
  const confirmed = await nextMessage(incoming, (message) => message.type === 'ENTER_EDIT')
  expect(confirmed.user.id).toBe('u01')

  socket.close()
})

it('reports missing pictures and closes the socket', async () => {
  clearMockSession()
  setMockSession({
    id: 'u01',
    userAccount: 'demo',
    userName: 'Demo 创作者',
    userRole: 'user'
  })

  const incoming: any[] = []
  const closed = new Promise<void>((resolve) => {
    const socket = new WebSocket('ws://localhost/api/ws/picture/edit?pictureId=missing')
    socket.addEventListener('message', (event) => {
      incoming.push(JSON.parse(String(event.data)))
    })
    socket.addEventListener('close', () => resolve(), { once: true })
    socket.addEventListener('error', () => resolve(), { once: true })
  })
  await closed
  const error = await nextMessage(incoming, (message) => message.type === 'ERROR')
  expect(error.message).toContain('图片不存在')
})
