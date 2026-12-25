import { request } from './client'

export interface CreditPrice {
  action: string
  label: string
  points: number
}

export interface CreditOverview {
  userId: string
  available: number
  gift: number
  purchased: number
  monthlyGift: number
  giftExpiresAt: string
  prices: CreditPrice[]
  history: Array<{ action: string; state: string; points: number; createdAt: string }>
}

export interface ManualRecharge {
  userId: string
  points: number
  reference: string
}

export const creditsApi = {
  overview: () => request<CreditOverview>({ url: '/credits/me', method: 'GET' }),
  recharge: (data: ManualRecharge) =>
    request<boolean>({ url: '/credits/recharge', method: 'POST', data })
}
