import { http, HttpResponse } from 'msw'
import type { Board, Tile } from '@/utils/curation'
import { mockPictures } from '../data/pictures'
import { mockSpaces } from '../data/spaces'
import { canUploadToTeam } from '../permissions'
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

// 素材图在多个演示条目复用，单独记录实际画面主题。
const subjects: Record<string, string> = {
  'p02.jpg': '相机 摄影器材 镜头 camera',
  'p03.jpg': '电脑 键盘 复古电子设备 computer',
  'p04.jpg': '室内 办公室 走廊 玻璃隔断 office',
  'p05.jpg': '抽象 彩色烟雾 abstract',
  'p07.jpg': '相机 拍立得 摄影器材 camera',
  'p08.jpg': '建筑 幕墙 建筑线条 building',
  'p09.jpg': '自然 风景 山地 云雾 日落 landscape',
  'p10.jpg': '建筑 美术馆 建筑线条 building'
}

export const curationHandlers = [
  http.post('*/api/curation/search', async ({ request }) => {
    if (!getMockSession()) return fail(40100, '请先登录')
    const { prompt } = await request.json() as { prompt: string }
    const count = Math.max(1, Math.min(20, Number(prompt.match(/(\d+)\s*张/)?.[1] ?? 8)))
    const landscape = /横图|横版|横向/.test(prompt)
    const portrait = /竖图|竖版|竖向/.test(prompt)
    const cold = /冷色/.test(prompt)
    const warm = /暖色/.test(prompt)
    const subject = prompt.toLowerCase()
      .replace(/(?:排成|做成|做一组|用作|用于|适合放).*/, '')
      .replace(/找出|帮我找|找|挑选|挑|给我|推荐|几张|一些|一组|[\d一二三四五六七八九十]+\s*张/g, '')
      .replace(/冷色调?|暖色调?|横图|横版|横向|竖图|竖版|竖向|照片|图片|带有|有|的/g, '')
      .split(/[\s，、。,.]+/)
      .filter(Boolean)
    const hasConstraint = landscape || portrait || cold || warm || subject.length > 0
    const ranked = publicPictures().flatMap(photo => {
      if (!hasConstraint) return []
      const filename = photo.url.split('/').pop() ?? ''
      const visualSubject = subjects[filename]
      const metadata = [visualSubject, photo.name, photo.introduction, photo.category, ...(photo.tags ?? [])]
        .join(' ').toLowerCase()
      const matchingTerms = subject.filter(term => metadata.includes(term))
      const differences = []
      if (subject.length && matchingTerms.length < subject.length) differences.push('画面主题只匹配部分描述')
      if (landscape && (photo.picWidth ?? 0) <= (photo.picHeight ?? 0)) differences.push('图片方向不同')
      if (portrait && (photo.picWidth ?? 0) >= (photo.picHeight ?? 0)) differences.push('图片方向不同')
      if (cold && photo.dominantColor !== '冷灰') differences.push('主色偏离冷色')
      if (warm && !/暖橙|铁锈/.test(photo.dominantColor ?? '')) differences.push('主色偏离暖色')
      const conditionCount = Number(subject.length > 0) + Number(landscape) + Number(portrait) + Number(cold) + Number(warm)
      if (!matchingTerms.length && differences.length >= conditionCount) return []
      return [tile({
        id: photo.id,
        note: matchingTerms.length
          ? `匹配：${matchingTerms.join('、')}`
          : `${photo.dominantColor ?? '自然色'} · ${photo.category ?? photo.name}`,
        difference: differences.join('、')
      })]
    }).sort((a, b) => Number(Boolean(a.difference)) - Number(Boolean(b.difference)))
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
  http.post('*/api/curation/collect/:id', ({ params, request }) => {
    const user = getMockSession()
    if (!user) return fail(40100, '请先登录')
    const photo = publicPictures().find(item => item.id === params.id)
    if (!photo) return fail(40400, '公共图片不存在')
    const spaceId = new URL(request.url).searchParams.get('spaceId')
    if (!spaceId) return fail(40000, '请选择目标空间')
    const space = mockSpaces.find(item => item.id === spaceId
      && ((item.userId === user.id && item.spaceType === 0) || canUploadToTeam(item, user)))
    if (!space) return fail(40400, '所选空间不可用')
    const size = photo.picSize ?? 0
    if ((space.totalCount ?? 0) >= (space.maxCount ?? 0)
        || (space.totalSize ?? 0) + size > (space.maxSize ?? 0)) {
      return fail(40000, '空间额度不足')
    }
    mockPictures.unshift({ ...photo, id: crypto.randomUUID(), userId: user.id, spaceId: space.id })
    space.totalCount = (space.totalCount ?? 0) + 1
    space.totalSize = (space.totalSize ?? 0) + size
    return ok(space.id)
  })
]
