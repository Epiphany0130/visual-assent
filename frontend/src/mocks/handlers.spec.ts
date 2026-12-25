import { beforeAll, afterAll, afterEach, describe, it, expect } from 'vitest'
import { setupServer } from 'msw/node'
import { handlers } from './handlers'
import { mockAiTasks } from './data/ai'
import { mockLogs } from './data/logs'
import { mockPictures } from './data/pictures'
import { mockSpaceMembers, mockSpaces } from './data/spaces'
import { mockTransfers } from './data/transfers'
import { clearMockSession } from './session'
import type { PictureTransferVO, PictureVO, SpaceUserVO, SpaceVO } from '@/api/types'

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

describe('mock picture upload api', () => {
  let basePictures: PictureVO[]
  let baseSpaces: SpaceVO[]

  beforeEach(() => {
    basePictures = [...mockPictures]
    baseSpaces = mockSpaces.map((space) => ({ ...space }))
  })

  afterEach(() => {
    mockPictures.splice(0, mockPictures.length, ...basePictures)
    mockSpaces.splice(0, mockSpaces.length, ...baseSpaces)
  })

  async function loginDemo(): Promise<void> {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: 'demo', userPassword: '12345678' })
    })
  }

  function uploadForm(name: string, bytes: number, spaceId = 's01'): FormData {
    const form = new FormData()
    form.append('file', new File([new Uint8Array(bytes)], name, { type: 'image/png' }), name)
    form.append('spaceId', spaceId)
    return form
  }

  it('creates a PictureVO for a single file upload and recalculates the space', async () => {
    await loginDemo()
    const before = mockSpaces.find((space) => space.id === 's01')?.totalCount ?? 0

    const form = uploadForm('poster.png', 16)
    form.append('picName', '海报上传')
    const res = await fetch('http://localhost/api/picture/upload', { method: 'POST', body: form })
    const body = await res.json()

    expect(body.code).toBe(0)
    expect(body.data).toMatchObject({
      id: expect.any(String),
      name: '海报上传',
      spaceId: 's01',
      picSize: 16,
      userId: 'u01'
    })
    expect(mockSpaces.find((space) => space.id === 's01')?.totalCount).toBe(before + 1)
  })

  it('uploads a URL payload as a PictureVO scoped to the space', async () => {
    await loginDemo()

    const res = await fetch('http://localhost/api/picture/upload/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileUrl: 'https://cdn.example.com/cat.jpg',
        picName: '猫咪',
        spaceId: 's01'
      })
    })
    const body = await res.json()

    expect(body.code).toBe(0)
    expect(body.data).toMatchObject({
      name: '猫咪',
      spaceId: 's01',
      url: 'https://cdn.example.com/cat.jpg'
    })
  })

  it('names batch uploads as 项目_上传人_日期_序号', async () => {
    await loginDemo()
    const form = new FormData()
    form.append('files', new File([new Uint8Array(4)], 'a.png'), 'a.png')
    form.append('files', new File([new Uint8Array(6)], 'b.png'), 'b.png')
    form.append('spaceId', 's01')
    form.append('projectName', '品牌项目')

    const res = await fetch('http://localhost/api/picture/upload/batch/files', {
      method: 'POST',
      body: form
    })
    const body = await res.json()

    expect(body.code).toBe(0)
    expect(body.data).toHaveLength(2)
    for (const picture of body.data) {
      expect(picture.name).toMatch(/^品牌项目_Demo 创作者_\d{4}-\d{2}-\d{2}_\d+$/)
      expect(picture.spaceId).toBe('s01')
    }
    expect(body.data[0].name).not.toBe(body.data[1].name)
  })

  it('rejects an oversized file without creating a picture', async () => {
    await loginDemo()
    const before = mockPictures.length
    const form = uploadForm('giant.png', 20 * 1024 * 1024 + 1)

    const res = await fetch('http://localhost/api/picture/upload', { method: 'POST', body: form })
    const body = await res.json()

    expect(body.code).toBe(40000)
    expect(body.message).toContain('20 MB')
    expect(mockPictures).toHaveLength(before)
  })

  it('returns 40301 when the space quota is full', async () => {
    await loginDemo()
    const space = mockSpaces.find((item) => item.id === 's01')!
    space.maxCount = space.totalCount ?? 0
    const before = mockPictures.length
    const form = uploadForm('blocked.png', 8)

    const res = await fetch('http://localhost/api/picture/upload', { method: 'POST', body: form })
    const body = await res.json()

    expect(body.code).toBe(40301)
    expect(body.message).toContain('空间额度已满')
    expect(mockPictures).toHaveLength(before)
  })
})

describe('mock space member api', () => {
  let baseMembers: SpaceUserVO[]

  beforeEach(() => {
    baseMembers = mockSpaceMembers.map((member) => ({ ...member }))
  })

  afterEach(() => {
    mockSpaceMembers.splice(0, mockSpaceMembers.length, ...baseMembers)
  })

  async function login(account: string): Promise<void> {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: account, userPassword: '12345678' })
    })
  }

  async function post(
    path: string,
    body: unknown
  ): Promise<{ code: number; message: string; data: unknown }> {
    const res = await fetch(`http://localhost${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    return res.json()
  }

  it('lists the members of a space the caller can manage', async () => {
    await login('team')

    const body = await post('/api/spaceUser/list', { spaceId: 's02' })

    expect(body.code).toBe(0)
    const members = body.data as SpaceUserVO[]
    expect(members.length).toBeGreaterThan(0)
    expect(members.every((member) => member.spaceId === 's02')).toBe(true)
    expect(members[0].user?.userAccount).toBeTruthy()
    expect(members[0].user).not.toHaveProperty('userPassword')
  })

  it('forbids member management to a space editor', async () => {
    await login('demo')

    const body = await post('/api/spaceUser/list', { spaceId: 's02' })

    expect(body.code).toBe(40300)
  })

  it('adds a member and rejects duplicates', async () => {
    await login('team')

    const added = await post('/api/spaceUser/add', {
      spaceId: 's02',
      userId: 'u03',
      spaceRole: 'viewer'
    })
    expect(added.code).toBe(0)

    const duplicate = await post('/api/spaceUser/add', {
      spaceId: 's02',
      userId: 'u03',
      spaceRole: 'viewer'
    })
    expect(duplicate.code).toBe(40000)
    expect(duplicate.message).toContain('已在空间中')
  })

  it('protects the last admin from demotion and removal', async () => {
    await login('team')

    const demote = await post('/api/spaceUser/edit', { id: 'sm01', spaceRole: 'viewer' })
    expect(demote.code).toBe(40000)
    expect(demote.message).toContain('至少保留一位管理员')

    const remove = await post('/api/spaceUser/delete', { id: 'sm01' })
    expect(remove.code).toBe(40000)
    expect(remove.message).toContain('至少保留一位管理员')

    await post('/api/spaceUser/add', { spaceId: 's02', userId: 'u03', spaceRole: 'admin' })
    const allowed = await post('/api/spaceUser/edit', { id: 'sm01', spaceRole: 'viewer' })
    expect(allowed.code).toBe(0)
  })

  it('searches users by account and returns sanitized users', async () => {
    await login('team')

    const res = await fetch('http://localhost/api/user/search?account=tea')
    const body = await res.json()

    expect(body.code).toBe(0)
    expect(body.data).toHaveLength(1)
    expect(body.data[0].userAccount).toBe('team')
    expect(body.data[0]).not.toHaveProperty('userPassword')
  })
})

describe('mock space analysis api', () => {
  async function login(account = 'demo'): Promise<void> {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: account, userPassword: '12345678' })
    })
  }

  async function post(
    path: string,
    body: unknown
  ): Promise<{ code: number; message: string; data: unknown }> {
    const res = await fetch(`http://localhost${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    return res.json()
  }

  it('requires a login before returning analysis data', async () => {
    const body = await post('/api/space/analyze/usage', { spaceId: 's01' })

    expect(body.code).toBe(40100)
  })

  it('returns usage, category, tag and size aggregations for a space', async () => {
    await login()

    const usage = await post('/api/space/analyze/usage', { spaceId: 's01' })
    expect(usage.code).toBe(0)
    expect(usage.data).toMatchObject({
      usedCount: 1,
      maxCount: 100,
      usedSize: 860_864,
      maxSize: 104_857_600
    })

    const category = await post('/api/space/analyze/category', { spaceId: 's01' })
    expect(category.code).toBe(0)
    const categoryData = category.data as Array<{ category: string; count: number }>
    expect(categoryData).toEqual([{ category: '表情包', count: 1, totalSize: 860_864 }])

    const tag = await post('/api/space/analyze/tag', { spaceId: 's01' })
    expect(tag.code).toBe(0)
    const tagData = tag.data as Array<{ tag: string; count: number }>
    const expectedTags = [
      ...new Set(
        mockPictures
          .filter((picture) => picture.spaceId === 's01')
          .flatMap((picture) => picture.tags ?? [])
      )
    ].sort()
    expect(tagData.map((item) => item.tag).sort()).toEqual(expectedTags)
    expect(tagData.every((item) => item.count >= 1)).toBe(true)

    const size = await post('/api/space/analyze/size', { spaceId: 's01' })
    expect(size.code).toBe(0)
    expect(size.data).toEqual([{ sizeRange: '0-1MB', count: 1 }])
  })

  it('groups upload activity by day, week and month', async () => {
    await login()

    const day = await post('/api/space/analyze/user', {
      spaceId: 's01',
      timeDimension: 'day'
    })
    expect(day.code).toBe(0)
    expect(day.data).toEqual([{ period: '2026-01-01', count: 1 }])

    const week = await post('/api/space/analyze/user', {
      spaceId: 's01',
      timeDimension: 'week'
    })
    expect(week.code).toBe(0)
    const weekData = week.data as Array<{ period: string; count: number }>
    expect(weekData).toHaveLength(1)
    expect(weekData[0].period).toMatch(/^2026-W\d{2}$/)
    expect(weekData[0].count).toBe(1)

    const month = await post('/api/space/analyze/user', {
      spaceId: 's01',
      timeDimension: 'month'
    })
    expect(month.data).toEqual([{ period: '2026-01', count: 1 }])
  })

  it('forbids analysis of a private space the caller cannot access', async () => {
    await login()

    const body = await post('/api/space/analyze/usage', { spaceId: 's05' })

    expect(body.code).toBe(40300)
  })

  it('ranks spaces by totalSize descending and caps the result at topN', async () => {
    await login('admin')

    const body = await post('/api/space/analyze/rank', { topN: 3 })

    expect(body.code).toBe(0)
    const ranked = body.data as SpaceVO[]
    const expected = [...mockSpaces]
      .sort((a, b) => (b.totalSize ?? 0) - (a.totalSize ?? 0))
      .slice(0, 3)
      .map((space) => space.id)
    expect(ranked).toHaveLength(3)
    expect(ranked.map((space) => space.id)).toEqual(expected)
    for (let i = 1; i < ranked.length; i += 1) {
      expect(ranked[i - 1].totalSize ?? 0).toBeGreaterThanOrEqual(ranked[i].totalSize ?? 0)
    }
  })

  it('rejects the global rank for non-admin callers', async () => {
    await login()

    const body = await post('/api/space/analyze/rank', { topN: 5 })

    expect(body.code).toBe(40100)
  })
})

describe('mock space update and delete api', () => {
  let baseSpaces: SpaceVO[]
  let basePictures: PictureVO[]
  let baseMembers: SpaceUserVO[]

  beforeEach(() => {
    baseSpaces = mockSpaces.map((space) => ({ ...space }))
    basePictures = [...mockPictures]
    baseMembers = mockSpaceMembers.map((member) => ({ ...member }))
  })

  afterEach(() => {
    mockSpaces.splice(0, mockSpaces.length, ...baseSpaces)
    mockPictures.splice(0, mockPictures.length, ...basePictures)
    mockSpaceMembers.splice(0, mockSpaceMembers.length, ...baseMembers)
  })

  async function login(account: string): Promise<void> {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: account, userPassword: '12345678' })
    })
  }

  async function request(
    path: string,
    body: unknown,
    method = 'POST'
  ): Promise<{ code: number; message: string; data: unknown }> {
    const res = await fetch(`http://localhost${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    return res.json()
  }

  it('lets the owner update the space name and description', async () => {
    await login('demo')

    const body = await request('/api/space/edit', {
      id: 's01',
      spaceName: '改名后的空间',
      spaceDesc: '新的描述'
    })

    expect(body.code).toBe(0)
    const updated = mockSpaces.find((space) => space.id === 's01')
    expect(updated?.spaceName).toBe('改名后的空间')
    expect(updated?.spaceDesc).toBe('新的描述')
  })

  it('forbids updates and deletes from a member who cannot manage the space', async () => {
    await login('demo')

    const update = await request('/api/space/edit', { id: 's02', spaceName: '越权改名' })
    expect(update.code).toBe(40300)

    const remove = await request('/api/space/delete', { id: 's02' }, 'DELETE')
    expect(remove.code).toBe(40300)
    expect(mockSpaces.some((space) => space.id === 's02')).toBe(true)
  })

  it('cascades pictures and members when the owner deletes a space', async () => {
    await login('team')
    expect(mockPictures.some((picture) => picture.spaceId === 's02')).toBe(true)
    expect(mockSpaceMembers.some((member) => member.spaceId === 's02')).toBe(true)

    const body = await request('/api/space/delete', { id: 's02' }, 'DELETE')

    expect(body.code).toBe(0)
    expect(mockSpaces.some((space) => space.id === 's02')).toBe(false)
    expect(mockPictures.some((picture) => picture.spaceId === 's02')).toBe(false)
    expect(mockSpaceMembers.some((member) => member.spaceId === 's02')).toBe(false)
  })
})

describe('mock picture admin api', () => {
  let basePictures: PictureVO[]
  let baseSpaces: SpaceVO[]

  beforeEach(() => {
    basePictures = [...mockPictures]
    baseSpaces = mockSpaces.map((space) => ({ ...space }))
  })

  afterEach(() => {
    mockPictures.splice(0, mockPictures.length, ...basePictures)
    mockSpaces.splice(0, mockSpaces.length, ...baseSpaces)
  })

  async function login(account = 'admin'): Promise<void> {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: account, userPassword: '12345678' })
    })
  }

  async function post(
    path: string,
    body: unknown
  ): Promise<{ code: number; message: string; data: unknown }> {
    const res = await fetch(`http://localhost${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    return res.json()
  }

  async function list(
    body: Record<string, unknown>
  ): Promise<{ code: number; data: { records: PictureVO[]; total: number } }> {
    const res = await fetch('http://localhost/api/picture/list/page/vo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current: 1, pageSize: 20, ...body })
    })
    return res.json()
  }

  it('filters pictures by id, name, userId and reviewStatus', async () => {
    const byId = await list({ id: 'p01' })
    expect(byId.code).toBe(0)
    expect(byId.data.records.map((picture) => picture.id)).toEqual(['p01'])

    const byName = await list({ name: '黄昏天台' })
    expect(byName.data.records.length).toBeGreaterThan(0)
    expect(byName.data.records.every((picture) => picture.name.includes('黄昏天台'))).toBe(true)

    const byUser = await list({ userId: 'u01' })
    expect(byUser.data.records.length).toBeGreaterThan(0)
    expect(byUser.data.records.every((picture) => picture.userId === 'u01')).toBe(true)

    const pending = await list({ reviewStatus: 0 })
    expect(pending.data.records.length).toBeGreaterThan(0)
    expect(pending.data.records.every((picture) => picture.reviewStatus === 0)).toBe(true)
  })

  it('reviews a picture and reflects the new status on fetch', async () => {
    await login()
    const before = await fetch('http://localhost/api/picture/get/vo?id=p06')
    expect((await before.json()).data.reviewStatus).toBe(0)

    const reviewed = await post('/api/picture/review', {
      id: 'p06',
      reviewStatus: 1,
      reviewMessage: '内容合规'
    })
    expect(reviewed.code).toBe(0)

    const after = await fetch('http://localhost/api/picture/get/vo?id=p06')
    const afterBody = await after.json()
    expect(afterBody.data.reviewStatus).toBe(1)
    expect(afterBody.data.reviewMessage).toBe('内容合规')
  })

  it('updates picture name, introduction, category and tags', async () => {
    await login()

    const body = await post('/api/picture/update', {
      id: 'p01',
      name: '更新后的名称',
      introduction: '更新后的简介',
      category: '海报',
      tags: ['创意', '高清']
    })
    expect(body.code).toBe(0)

    const picture = mockPictures.find((item) => item.id === 'p01')
    expect(picture).toMatchObject({
      name: '更新后的名称',
      introduction: '更新后的简介',
      category: '海报',
      tags: ['创意', '高清']
    })
  })

  it('batch fetches up to 20 pictures and returns the count', async () => {
    await login()
    const before = mockPictures.length

    const body = await post('/api/picture/upload/batch', {
      searchText: '城市夜景',
      count: 25,
      namePrefix: '城市',
      spaceId: 's01'
    })

    expect(body.code).toBe(0)
    expect(body.data).toBe(20)
    expect(mockPictures).toHaveLength(before + 20)
    const created = mockPictures.slice(before)
    expect(created.every((picture) => picture.name.startsWith('城市'))).toBe(true)
    expect(created.every((picture) => picture.spaceId === 's01')).toBe(true)
    expect(created.every((picture) => picture.userId === 'u03')).toBe(true)
  })
})

describe('mock admin space api', () => {
  let baseSpaces: SpaceVO[]
  let basePictures: PictureVO[]
  let baseMembers: SpaceUserVO[]

  beforeEach(() => {
    baseSpaces = mockSpaces.map((space) => ({ ...space }))
    basePictures = [...mockPictures]
    baseMembers = mockSpaceMembers.map((member) => ({ ...member }))
  })

  afterEach(() => {
    mockSpaces.splice(0, mockSpaces.length, ...baseSpaces)
    mockPictures.splice(0, mockPictures.length, ...basePictures)
    mockSpaceMembers.splice(0, mockSpaceMembers.length, ...baseMembers)
  })

  async function loginAdmin(): Promise<void> {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: 'admin', userPassword: '12345678' })
    })
  }

  async function postAdminSpace(path: string, payload: unknown) {
    const res = await fetch(`http://localhost/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    return res.json()
  }

  async function listSpaces(query: Record<string, unknown>) {
    return postAdminSpace('/space/list/page', { current: 1, pageSize: 10, ...query })
  }

  it('filters admin spaces by owner, level, type, id and name', async () => {
    await loginAdmin()

    const byOwnerLevel = await listSpaces({ userId: 'u02', spaceLevel: 1, spaceType: 1 })
    expect(byOwnerLevel.code).toBe(0)
    expect(byOwnerLevel.data.records.map((space: SpaceVO) => space.id)).toEqual(['s02'])

    const byId = await listSpaces({ id: 's03' })
    expect(byId.data.records.map((space: SpaceVO) => space.id)).toEqual(['s03'])

    const byName = await listSpaces({ spaceName: '品牌' })
    expect(byName.data.records.map((space: SpaceVO) => space.id)).toEqual(['s03'])
  })

  it('persists admin quota and level updates', async () => {
    await loginAdmin()

    const updated = await postAdminSpace('/space/update', {
      id: 's02',
      spaceName: 'Team 协作空间（改）',
      spaceDesc: '更新后的描述',
      spaceLevel: 2,
      maxSize: 536_870_912,
      maxCount: 2000
    })
    expect(updated.code).toBe(0)

    const after = await listSpaces({ id: 's02' })
    expect(after.data.records[0]).toMatchObject({
      spaceName: 'Team 协作空间（改）',
      spaceDesc: '更新后的描述',
      spaceLevel: 2,
      maxSize: 536_870_912,
      maxCount: 2000
    })
  })

  it('cascades space deletion to its pictures and members', async () => {
    await loginAdmin()

    expect(mockPictures.some((picture) => picture.spaceId === 's02')).toBe(true)
    expect(mockSpaceMembers.some((member) => member.spaceId === 's02')).toBe(true)

    const res = await fetch('http://localhost/api/space/delete', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 's02' })
    })
    const body = await res.json()
    expect(body.code).toBe(0)

    expect(mockSpaces.some((space) => space.id === 's02')).toBe(false)
    expect(mockPictures.some((picture) => picture.spaceId === 's02')).toBe(false)
    expect(mockSpaceMembers.some((member) => member.spaceId === 's02')).toBe(false)
  })
})

describe('mock picture transfer api', () => {
  let baseTransfers: PictureTransferVO[]
  let basePictures: PictureVO[]
  let baseSpaces: SpaceVO[]

  beforeEach(() => {
    baseTransfers = mockTransfers.map((transfer) => ({ ...transfer }))
    basePictures = mockPictures.map(item => ({ ...item }))
    baseSpaces = mockSpaces.map((space) => ({ ...space }))
  })

  afterEach(() => {
    mockTransfers.splice(0, mockTransfers.length, ...baseTransfers)
    mockPictures.splice(0, mockPictures.length, ...basePictures)
    mockSpaces.splice(0, mockSpaces.length, ...baseSpaces)
  })

  async function loginAdmin(): Promise<void> {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: 'admin', userPassword: '12345678' })
    })
  }

  async function post(
    path: string,
    body: unknown
  ): Promise<{ code: number; message: string; data: unknown }> {
    const res = await fetch(`http://localhost${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    return res.json()
  }

  it('allows demo to copy public pictures and move personal ones into the editor team only', async () => {
    await post('/api/user/login', { userAccount: 'demo', userPassword: '12345678' })
    const copy = await post('/api/curation/collect/p02?spaceId=s02', {})
    expect(copy.code).toBe(0)
    expect(mockPictures.find(item => item.id === 'p02')?.spaceId).toBeUndefined()
    expect(mockPictures[0]).toMatchObject({ userId: 'u01', spaceId: 's02' })
    expect((await post('/api/curation/collect/p02?spaceId=s03', {})).code).not.toBe(0)
    const denied = await post('/api/picture/transfer/add', { pictureId: 'p33', targetSpaceId: 's03' })
    expect(denied.code).not.toBe(0)
    const move = await post('/api/picture/transfer/add', { pictureId: 'p33', targetSpaceId: 's02' })
    expect(move.code).toBe(0)
    expect(mockPictures.find(item => item.id === 'p33')?.spaceId).toBe('s02')
    expect(mockTransfers.find(item => item.id === move.data)).toMatchObject({ reviewStatus: 1, status: 1 })
    expect(mockSpaces.find(item => item.id === 's01')?.totalCount).toBe(0)
  })

  it('returns only pending records from the review queue', async () => {
    await loginAdmin()

    const body = await post('/api/picture/transfer/review/list/page/vo', {
      current: 1,
      pageSize: 20
    })

    expect(body.code).toBe(0)
    const records = (body.data as { records: PictureTransferVO[] }).records
    expect(records).toHaveLength(3)
    expect(records.every((record) => record.reviewStatus === 0)).toBe(true)
    expect(records[0].picture?.id).toBeTruthy()
    expect(records[0].user?.userAccount).toBeTruthy()
  })

  it('filters the all-records page by picture, spaces, user and review status', async () => {
    await loginAdmin()

    const all = await post('/api/picture/transfer/list/page/vo', { current: 1, pageSize: 20 })
    expect(all.code).toBe(0)
    expect((all.data as { total: number }).total).toBe(6)

    const rejected = await post('/api/picture/transfer/list/page/vo', {
      current: 1,
      pageSize: 20,
      reviewStatus: 2
    })
    const rejectedRecords = (rejected.data as { records: PictureTransferVO[] }).records
    expect(rejectedRecords).toHaveLength(1)
    expect(rejectedRecords[0].id).toBe('t05')

    const byPicture = await post('/api/picture/transfer/list/page/vo', {
      pictureId: 'p35'
    })
    expect(
      (byPicture.data as { records: PictureTransferVO[] }).records.map((record) => record.id)
    ).toEqual(['t03'])

    const byUser = await post('/api/picture/transfer/list/page/vo', {
      userId: 'u01'
    })
    expect(
      (byUser.data as { records: PictureTransferVO[] }).records.map((record) => record.id).sort()
    ).toEqual(['t01', 't03'])

    const bySpaces = await post('/api/picture/transfer/list/page/vo', {
      sourceSpaceId: 's03',
      targetSpaceId: 's04'
    })
    expect(
      (bySpaces.data as { records: PictureTransferVO[] }).records.map((record) => record.id)
    ).toEqual(['t04'])
  })

  it('approves a transfer, moves the picture and refreshes both space usages', async () => {
    await loginAdmin()
    const sourceCount = mockSpaces.find((space) => space.id === 's01')?.totalCount ?? 0
    const targetSpace = mockSpaces.find((space) => space.id === 's02')!
    const targetCount = targetSpace.totalCount ?? 0
    const targetSize = targetSpace.totalSize ?? 0
    const picture = mockPictures.find((item) => item.id === 'p01')!
    expect(picture.spaceId).toBeUndefined()

    const body = await post('/api/picture/transfer/review', {
      transferId: 't01',
      reviewStatus: 1,
      reviewMessage: '同意归档'
    })

    expect(body.code).toBe(0)
    expect(picture.spaceId).toBe('s02')
    expect(targetSpace.totalCount).toBe(targetCount + 1)
    expect(targetSpace.totalSize).toBe(targetSize + (picture.picSize ?? 0))
    expect(mockSpaces.find((space) => space.id === 's01')?.totalCount).toBe(sourceCount)
    expect(mockTransfers.find((transfer) => transfer.id === 't01')).toMatchObject({
      reviewStatus: 1,
      reviewMessage: '同意归档',
      status: 1
    })

    const pending = await post('/api/picture/transfer/review/list/page/vo', {
      current: 1,
      pageSize: 20
    })
    expect((pending.data as { total: number }).total).toBe(2)
  })

  it('keeps a pending transfer when the target space is missing', async () => {
    await loginAdmin()
    const picture = mockPictures.find((item) => item.id === 'p35')!

    const body = await post('/api/picture/transfer/review', {
      transferId: 't03',
      reviewStatus: 1
    })

    expect(body.code).toBe(40000)
    expect(body.message).toContain('目标空间不存在')
    expect(picture.spaceId).toBe('s03')
    expect(mockTransfers.find((transfer) => transfer.id === 't03')?.reviewStatus).toBe(0)
  })

  it('requires a review message when rejecting a transfer', async () => {
    await loginAdmin()

    const body = await post('/api/picture/transfer/review', {
      transferId: 't02',
      reviewStatus: 2
    })

    expect(body.code).toBe(40000)
    expect(body.message).toContain('拒绝时必须填写审核意见')
    expect(mockTransfers.find((transfer) => transfer.id === 't02')?.reviewStatus).toBe(0)
  })

  it('forbids non-admin callers from reading the review queue', async () => {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: 'demo', userPassword: '12345678' })
    })

    const body = await post('/api/picture/transfer/review/list/page/vo', { current: 1 })

    expect(body.code).toBe(40100)
  })
})

describe('mock search endpoints', () => {
  async function loginDemo() {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: 'demo', userPassword: '12345678' })
    })
  }

  it('requires login for image search', async () => {
    const res = await fetch('http://localhost/api/picture/search/image', { method: 'POST' })
    const body = await res.json()
    expect(body.code).toBe(40100)
  })

  it('returns only public approved pictures for image search', async () => {
    await loginDemo()
    const res = await fetch('http://localhost/api/picture/search/image', { method: 'POST' })
    const body = await res.json()
    expect(body.code).toBe(0)
    expect(body.data.length).toBeGreaterThan(0)
    for (const picture of body.data) {
      expect(picture.spaceId).toBeUndefined()
      expect(picture.reviewStatus).toBe(1)
    }
  })

  it('searches colors by distance and excludes unrelated colors', async () => {
    const res = await fetch('http://localhost/api/picture/search/color', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ picColor: '#C8FF2E' })
    })
    const body = await res.json()
    expect(body.code).toBe(0)
    expect(body.data.length).toBeGreaterThan(0)
    for (const picture of body.data) {
      expect(picture.dominantColorHex).toBe('#C8FF2E')
      expect(picture.spaceId).toBeUndefined()
      expect(picture.reviewStatus).toBe(1)
    }
  })

  it('returns a data-driven color palette', async () => {
    const res = await fetch('http://localhost/api/picture/color_palette?limit=3')
    const body = await res.json()
    expect(body.code).toBe(0)
    expect(body.data).toHaveLength(3)
    expect(body.data[0]).toMatch(/^#[0-9A-F]{6}$/)
  })
})

describe('mock picture edit api', () => {
  let basePictures: PictureVO[]

  beforeEach(() => {
    basePictures = mockPictures.map((picture) => ({
      ...picture,
      tags: picture.tags ? [...picture.tags] : undefined
    }))
  })

  afterEach(() => {
    mockPictures.splice(0, mockPictures.length, ...basePictures)
  })

  async function login(account: string): Promise<void> {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: account, userPassword: '12345678' })
    })
  }

  async function post(
    path: string,
    body: unknown
  ): Promise<{ code: number; message: string; data: unknown }> {
    const res = await fetch(`http://localhost${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    return res.json()
  }

  function spacePicture(): PictureVO {
    const picture = mockPictures.find((item) => item.spaceId === 's01')
    expect(picture).toBeTruthy()
    return picture!
  }

  it('updates name, introduction, category and tags for a permitted user', async () => {
    await login('demo')
    const target = spacePicture()

    const body = await post('/api/picture/edit', {
      id: target.id,
      name: '  雨后街角  ',
      introduction: '新的简介',
      category: '海报',
      tags: [' 暖橙 ', '夜景']
    })

    expect(body.code).toBe(0)
    const updated = mockPictures.find((picture) => picture.id === target.id)
    expect(updated).toMatchObject({
      name: '雨后街角',
      introduction: '新的简介',
      category: '海报',
      tags: ['暖橙', '夜景']
    })
    expect(updated?.editTime).toBeTruthy()
  })

  it('rejects an empty picture name', async () => {
    await login('demo')
    const target = spacePicture()

    const body = await post('/api/picture/edit', { id: target.id, name: '   ' })

    expect(body.code).toBe(40000)
    expect(body.message).toContain('图片名称不能为空')
    expect(mockPictures.find((picture) => picture.id === target.id)?.name).toBe(target.name)
  })

  it('forbids a user without picture:edit permission', async () => {
    await login('team')
    const target = spacePicture()

    const body = await post('/api/picture/edit', { id: target.id, name: '越权改名' })

    expect(body.code).toBe(40100)
    expect(mockPictures.find((picture) => picture.id === target.id)?.name).toBe(target.name)
  })

  it('requires login', async () => {
    const target = spacePicture()

    const body = await post('/api/picture/edit', { id: target.id, name: '匿名改名' })

    expect(body.code).toBe(40100)
  })
})

describe('mock ai save api', () => {
  let basePictures: PictureVO[]
  let baseSpaces: SpaceVO[]

  beforeEach(() => {
    basePictures = mockPictures.map((picture) => ({
      ...picture,
      tags: picture.tags ? [...picture.tags] : undefined
    }))
    baseSpaces = mockSpaces.map((space) => ({ ...space }))
  })

  afterEach(() => {
    mockPictures.splice(0, mockPictures.length, ...basePictures)
    mockSpaces.splice(0, mockSpaces.length, ...baseSpaces)
  })

  async function login(account = 'demo'): Promise<void> {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: account, userPassword: '12345678' })
    })
  }

  async function post(path: string, body: unknown): Promise<any> {
    const res = await fetch(`http://localhost${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    return res.json()
  }

  async function createFinishedTask(prompt = '山间晨雾'): Promise<string> {
    const created = await post('/api/ai/generate/image', { prompt, width: 1024, height: 1024 })
    const taskId = String(created.data)
    await fetch(`http://localhost/api/ai/generate/task/${taskId}`)
    await fetch(`http://localhost/api/ai/generate/task/${taskId}`)
    return taskId
  }

  it('keeps the generated image out of the gallery until it is saved', async () => {
    await login()
    const before = mockPictures.length
    const taskId = await createFinishedTask()

    const status = await fetch(`http://localhost/api/ai/generate/task/${taskId}`)
    const body = await status.json()

    expect(body.data.status).toBe(2)
    expect(body.data.pictureId).toBeUndefined()
    expect(mockPictures).toHaveLength(before)
  })

  it('saves a generated image into a space the user can upload to', async () => {
    await login()
    const taskId = await createFinishedTask()
    const before = mockSpaces.find((space) => space.id === 's01')?.totalCount ?? 0

    const saved = await post(`/api/ai/generate/task/${taskId}/save`, { spaceId: 's01' })

    expect(saved.code).toBe(0)
    expect(saved.data.spaceId).toBe('s01')
    expect(saved.data.name).toContain('AI生成_')
    expect(saved.data.reviewStatus).toBe(0)
    expect(mockSpaces.find((space) => space.id === 's01')?.totalCount).toBe(before + 1)

    const status = await fetch(`http://localhost/api/ai/generate/task/${taskId}`)
    expect((await status.json()).data.pictureId).toBe(saved.data.id)
  })

  it('saves to the public gallery with pending review for a normal user', async () => {
    await login()
    const taskId = await createFinishedTask()

    const saved = await post(`/api/ai/generate/task/${taskId}/save`, {})

    expect(saved.code).toBe(0)
    expect(saved.data.spaceId).toBeUndefined()
    expect(saved.data.reviewStatus).toBe(0)
  })

  it('forbids saving into a space without upload permission', async () => {
    await login()
    const taskId = await createFinishedTask()

    const saved = await post(`/api/ai/generate/task/${taskId}/save`, { spaceId: 's05' })

    expect(saved.code).toBe(40100)
  })

  it('discards an unsaved result and rejects a later save', async () => {
    await login()
    const taskId = await createFinishedTask()

    const discarded = await post(`/api/ai/generate/task/${taskId}/discard`, {})
    expect(discarded.code).toBe(0)

    const status = await fetch(`http://localhost/api/ai/generate/task/${taskId}`)
    const body = await status.json()
    expect(body.data.status).toBe(4)
    expect(body.data.imageUrl).toBeUndefined()

    const saved = await post(`/api/ai/generate/task/${taskId}/save`, {})
    expect(saved.code).not.toBe(0)
  })
})

describe('mock picture ai review', () => {
  async function loginAdmin(): Promise<void> {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: 'admin', userPassword: '12345678' })
    })
  }

  it('returns pending and AI flagged counts for admins', async () => {
    await loginAdmin()

    const res = await fetch('http://localhost/api/picture/review/stats')
    const body = await res.json()

    expect(body.code).toBe(0)
    expect(body.data.pendingCount).toBeGreaterThan(0)
    expect(body.data.aiFlaggedCount).toBeGreaterThan(0)
  })

  it('filters the admin list to AI flagged pictures', async () => {
    await loginAdmin()

    const res = await fetch('http://localhost/api/picture/list/page', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current: 1, pageSize: 20, aiFlagged: true })
    })
    const body = await res.json()

    expect(body.code).toBe(0)
    expect(body.data.records.length).toBeGreaterThan(0)
    for (const picture of body.data.records) {
      expect(picture.reviewStatus).toBe(0)
      expect(picture.reviewMessage).toContain('AI 审核标记')
    }
  })
})

describe('mock picture batch review', () => {
  async function loginAdmin(): Promise<void> {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: 'admin', userPassword: '12345678' })
    })
  }

  async function post(path: string, body: unknown): Promise<any> {
    const res = await fetch(`http://localhost${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    return res.json()
  }

  it('approves multiple pictures in one request', async () => {
    await loginAdmin()

    const body = await post('/api/picture/review/batch', {
      ids: ['p11', 'p16'],
      reviewStatus: 1
    })

    expect(body.code).toBe(0)
    expect(body.data).toBe(2)
    expect(mockPictures.find((picture) => picture.id === 'p11')?.reviewStatus).toBe(1)
    expect(mockPictures.find((picture) => picture.id === 'p16')?.reviewStatus).toBe(1)
  })

  it('requires a message when batch rejecting', async () => {
    await loginAdmin()

    const body = await post('/api/picture/review/batch', {
      ids: ['p21'],
      reviewStatus: 2
    })

    expect(body.code).toBe(40000)
    expect(body.message).toContain('审核意见')
    expect(mockPictures.find((picture) => picture.id === 'p21')?.reviewStatus).toBe(0)
  })
})

describe('mock admin ai task logs', () => {
  async function login(account: string): Promise<void> {
    await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: account, userPassword: '12345678' })
    })
  }

  async function list(body: unknown): Promise<any> {
    const res = await fetch('http://localhost/api/ai/generate/task/list/page', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    return res.json()
  }

  it('returns ai task logs with user names and filters', async () => {
    await login('admin')

    const all = await list({ current: 1, pageSize: 10 })
    expect(all.code).toBe(0)
    expect(all.data.records.length).toBeGreaterThan(0)
    expect(all.data.records[0].userName).toBeTruthy()

    const filtered = await list({ current: 1, pageSize: 10, searchText: '票根' })
    expect(filtered.code).toBe(0)
    expect(filtered.data.records).toHaveLength(1)
    expect(filtered.data.records[0].status).toBe(4)
  })

  it('forbids non-admin users from reading ai task logs', async () => {
    await login('demo')

    const body = await list({ current: 1, pageSize: 10 })

    expect(body.code).toBe(40100)
  })
})

it('returns site stats derived from the mock data', async () => {
  const res = await fetch('http://localhost/api/site/stats')
  const body = await res.json()
  expect(body.code).toBe(0)
  expect(body.data.pictureCount).toBe(
    mockPictures.filter((picture) => picture.reviewStatus === 1).length
  )
  expect(body.data.spaceCount).toBe(mockSpaces.length)
  expect(body.data.downloadCount).toBe(
    mockLogs.filter((log) => log.operationType === 'download' && log.status === 1).length
  )
  expect(body.data.aiGeneratedCount).toBe(mockAiTasks.filter((task) => task.status === 2).length)
})
