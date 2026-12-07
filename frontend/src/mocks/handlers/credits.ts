import { http, HttpResponse } from 'msw'
import type { CreditOverview, CreditPrice, ManualRecharge } from '@/api/credits'
import { mockUsers } from '../data/users'
import { getMockSession } from '../session'

const prices: CreditPrice[] = [
  { action: 'GENERATE', label: '生图', points: 30 },
  { action: 'EDIT', label: '整图编辑', points: 100 },
  { action: 'EXPAND', label: '扩图', points: 30 },
  { action: 'PROMPT', label: '提示词优化', points: 1 },
  { action: 'CURATION', label: 'AI 策展', points: 3 },
  { action: 'IMAGE_SEARCH', label: '以图搜图', points: 2 },
  { action: 'IMAGE_ANALYSIS', label: '上传分析、标签与 OCR', points: 1 }
]

const recharges = new Map<string, ManualRecharge & { createdAt: string }>()

export const creditHandlers = [
  http.get('*/api/credits/me', () => {
    const user = getMockSession()
    if (!user || user.userRole === 'ban') {
      return HttpResponse.json({ code: 40100, data: null, message: '未登录' })
    }

    const history: CreditOverview['history'] = [...recharges.values()]
      .reverse()
      .filter((recharge) => recharge.userId === user.id)
      .map(({ points, createdAt }) => ({ points, createdAt, action: 'RECHARGE', state: 'CREDITED' }))
    const purchased = history.reduce((total, entry) => total + entry.points, 0)
    const chinaTime = new Date(Date.now() + 8 * 60 * 60 * 1000)
    const nextMonth = new Date(Date.UTC(chinaTime.getUTCFullYear(), chinaTime.getUTCMonth() + 1, 1))
    const data: CreditOverview = {
      userId: user.id,
      available: 60 + purchased,
      gift: 60,
      purchased,
      monthlyGift: 60,
      giftExpiresAt: `${nextMonth.toISOString().slice(0, 10)}T00:00:00+08:00`,
      prices,
      history: history.slice(0, 30)
    }
    return HttpResponse.json({ code: 0, data, message: 'ok' })
  }),

  http.post('*/api/credits/recharge', async ({ request }) => {
    if (getMockSession()?.userRole !== 'admin') {
      return HttpResponse.json({ code: 40101, data: null, message: '无权限' })
    }
    const input = (await request.json()) as ManualRecharge
    if (!mockUsers.some((user) => user.id === input.userId)) {
      return HttpResponse.json({ code: 40400, data: null, message: '用户不存在' })
    }
    const existing = recharges.get(input.reference)
    if (existing && (existing.userId !== input.userId || existing.points !== input.points)) {
      return HttpResponse.json({ code: 50001, data: null, message: '充值凭证编号已被使用' })
    }
    if (!existing) recharges.set(input.reference, { ...input, createdAt: new Date().toISOString() })
    return HttpResponse.json({ code: 0, data: true, message: 'ok' })
  })
]
