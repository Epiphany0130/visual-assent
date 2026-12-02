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

it('returns a space detail with permissions for its owner', async () => {
  await fetch('http://localhost/api/user/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userAccount: 'demo', userPassword: '12345678' })
  })
  const res = await fetch('http://localhost/api/space/get/vo?id=s01')
  const body = await res.json()
  expect(body.code).toBe(0)
  expect(body.data.spaceName).toBe('Demo 私人空间')
  expect(body.data.permissionList).toContain('picture:view')
})

it('forbids a private space the user cannot access', async () => {
  await fetch('http://localhost/api/user/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userAccount: 'demo', userPassword: '12345678' })
  })
  const res = await fetch('http://localhost/api/space/get/vo?id=s05')
  const body = await res.json()
  expect(body.code).not.toBe(0)
})

it('lets an admin list and update users', async () => {
  await fetch('http://localhost/api/user/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userAccount: 'admin', userPassword: '12345678' })
  })
  const list = await fetch('http://localhost/api/user/list/page/vo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ current: 1, pageSize: 10 })
  })
  const listBody = await list.json()
  expect(listBody.code).toBe(0)
  expect(listBody.data.total).toBeGreaterThanOrEqual(4)

  const update = await fetch('http://localhost/api/user/update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'u04', userName: '已封禁用户（改名）' })
  })
  expect((await update.json()).code).toBe(0)

  const after = await fetch('http://localhost/api/user/list/page/vo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ current: 1, pageSize: 10, userRole: 'ban' })
  })
  const afterBody = await after.json()
  expect(afterBody.data.records[0].userName).toContain('改名')
})
