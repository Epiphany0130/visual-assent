import { http, HttpResponse } from 'msw'
import type { Board, Tile } from '@/utils/curation'
import { mockPictures } from '../data/pictures'
import { mockSpaces } from '../data/spaces'
import { getMockSession } from '../session'

type Snapshot = Pick<Board, 'prompt' | 'count' | 'layout'> & {
  id: string
  picks: Pick<Tile, 'id' | 'note' | 'difference'>[]
}

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, data, message: 'ok' })
}

function fail(code: number, message: string) {
  return HttpResponse.json({ code, data: null, message })
}

function publicPictures() {
  return mockPictures.filter(photo => !photo.spaceId && photo.reviewStatus === 1)
}

function key(userId: string) {
  return `lumen-mock-boards:${userId}`
}

function read(userId: string): Snapshot[] {
  try {
    return JSON.parse(localStorage.getItem(key(userId)) ?? '[]') as Snapshot[]
  } catch {
    return []
  }
}

function tile(pick: Snapshot['picks'][number]): Tile {
  const photo = publicPictures().find(item => item.id === pick.id)
  return {
    ...pick, name: photo?.name ?? '图片已不可用',
    imageUrl: photo?.thumbnailUrl || photo?.url || null
  }
}

export const curationHandlers = [
  http.post('*/api/curation/search', async ({ request }) => {
    if (!getMockSession()) return fail(40100, '请先登录')
    const { prompt } = await request.json() as { prompt: string }
    const count = Math.max(1, Math.min(20, Number(prompt.match(/(\d+)\s*张/)?.[1] ?? 8)))
    const landscape = /横图|横版/.test(prompt)
    const cold = /冷色/.test(prompt)
    const architecture = /建筑/.test(prompt)
    const ranked = publicPictures().map(photo => {
      const differences = []
      if (landscape && (photo.picWidth ?? 0) <= (photo.picHeight ?? 0)) differences.push('图片方向不同')
      if (cold && photo.dominantColor !== '冷灰') differences.push('主色偏离冷色')
      if (architecture && !/建筑|幕墙|天台/.test(`${photo.category} ${photo.name} ${photo.aiAnalysis}`)) {
        differences.push('建筑线条不明显')
      }
      return tile({
        id: photo.id,
        note: `${photo.dominantColor ?? '自然色'} · ${photo.category ?? photo.name}`,
        difference: differences.join('、')
      })
    })
    const matches = ranked.filter(photo => !photo.difference).slice(0, count)
    const similar = ranked.filter(photo => photo.difference).slice(0, count - matches.length)
    return ok({ prompt, count, layout: 1, matches, similar })
  }),
  http.post('*/api/curation/boards', async ({ request }) => {
    const user = getMockSession()
    if (!user) return fail(40100, '请先登录')
    const snapshot = await request.json() as Omit<Snapshot, 'id'>
    const id = crypto.randomUUID()
    localStorage.setItem(key(user.id), JSON.stringify([{ ...snapshot, id }, ...read(user.id)]))
    return ok(id)
  }),
  http.get('*/api/curation/boards', () => {
    const user = getMockSession()
    return user ? ok(read(user.id).map(({ id, prompt }) => ({ id, prompt }))) : fail(40100, '请先登录')
  }),
  http.get('*/api/curation/boards/:id', ({ params }) => {
    const user = getMockSession()
    if (!user) return fail(40100, '请先登录')
    const snapshot = read(user.id).find(item => item.id === params.id)
    if (!snapshot) return fail(40400, '看板不存在')
    const { picks, ...board } = snapshot
    return ok({ ...board, matches: picks.map(tile), similar: [] })
  }),
  http.post('*/api/curation/collect/:id', ({ params }) => {
    const user = getMockSession()
    if (!user) return fail(40100, '请先登录')
    const photo = publicPictures().find(item => item.id === params.id)
    if (!photo) return fail(40400, '公共图片不存在')
    const space = mockSpaces.find(item => item.userId === user.id && item.spaceType === 0)
    if (!space) return fail(40400, '请先在我的空间创建私有空间')
    const size = photo.picSize ?? 0
    if ((space.totalCount ?? 0) >= (space.maxCount ?? 0)
        || (space.totalSize ?? 0) + size > (space.maxSize ?? 0)) {
      return fail(40000, '私有空间额度不足')
    }
    mockPictures.unshift({ ...photo, id: crypto.randomUUID(), userId: user.id, spaceId: space.id })
    space.totalCount = (space.totalCount ?? 0) + 1
    space.totalSize = (space.totalSize ?? 0) + size
    return ok(space.id)
  })
]
