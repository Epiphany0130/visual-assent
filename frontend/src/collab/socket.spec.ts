import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCollabSocket } from './socket'

class MockWebSocket {
  static instances: MockWebSocket[] = []

  url: string

  constructor(url: string) {
    this.url = url
    MockWebSocket.instances.push(this)
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  MockWebSocket.instances = []
})

describe('createCollabSocket', () => {
  it('opens the ws endpoint for an http origin', () => {
    vi.stubGlobal('location', { origin: 'http://localhost:5173' })
    vi.stubGlobal('WebSocket', MockWebSocket)

    const socket = createCollabSocket('p01')

    expect(socket).toBe(MockWebSocket.instances[0])
    expect(MockWebSocket.instances[0]?.url).toBe(
      'ws://localhost:5173/api/ws/picture/edit?pictureId=p01'
    )
  })

  it('opens the wss endpoint for an https origin', () => {
    vi.stubGlobal('location', { origin: 'https://lumen.example.com' })
    vi.stubGlobal('WebSocket', MockWebSocket)

    createCollabSocket('p02')

    expect(MockWebSocket.instances[0]?.url).toBe(
      'wss://lumen.example.com/api/ws/picture/edit?pictureId=p02'
    )
  })

  it('uses the deployed API subpath so the WebSocket shares the login cookie path', () => {
    vi.stubGlobal('location', { origin: 'https://lumen.example.com' })
    vi.stubGlobal('WebSocket', MockWebSocket)
    vi.stubEnv('VITE_API_BASE', '/visual-assets/api')

    createCollabSocket('123')

    expect(MockWebSocket.instances[0]?.url).toBe(
      'wss://lumen.example.com/visual-assets/api/ws/picture/edit?pictureId=123'
    )
  })
})
