import { beforeAll, afterAll, afterEach, describe, it, expect } from 'vitest'
import { setupServer } from 'msw/node'
import { handlers } from './handlers'
import { clearMockSession } from './session'

const server = setupServer(...handlers)
beforeAll(() => server.listen())
afterAll(() => server.close())
afterEach(() => {
  server.resetHandlers()
  clearMockSession()
})

describe('mock api', () => {
  it('logs in the demo user', async () => {
    const res = await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: 'demo', userPassword: '12345678' })
    })
    const body = await res.json()
    expect(body.code).toBe(0)
    expect(body.data.userAccount).toBe('demo')
  })

  it('returns a paged picture list capped at 20', async () => {
    const res = await fetch('http://localhost/api/picture/list/page/vo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current: 1, pageSize: 50 })
    })
    const body = await res.json()
    expect(body.code).toBe(0)
    expect(body.data.pageSize).toBe(20)
    expect(body.data.records.length).toBe(20)
    expect(typeof body.data.records[0].id).toBe('string')
  })

  it('matches a detail id and returns 404 envelope otherwise', async () => {
    const ok = await fetch('http://localhost/api/picture/get/vo?id=p01')
    expect((await ok.json()).data.id).toBe('p01')
    const missing = await fetch('http://localhost/api/picture/get/vo?id=nope')
    expect((await missing.json()).code).not.toBe(0)
  })
})
