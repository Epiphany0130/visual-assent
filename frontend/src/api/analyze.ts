import { request } from './client'
import {
  normalizeCategory,
  normalizeSize,
  normalizeSpace,
  normalizeTag,
  normalizeUsage,
  normalizeUserAnalysis
} from './normalize'
import type {
  CategoryAnalysis,
  SizeAnalysis,
  SpaceAnalysisRequest,
  TagAnalysis,
  UsageAnalysis,
  SpaceVO,
  UserAnalysis,
  UserAnalysisRequest
} from './types'

/** 空间分析接口，全部走 `POST /space/analyze/*`。 */
export const analyzeApi = {
  async usage(payload: SpaceAnalysisRequest): Promise<UsageAnalysis> {
    const usage = await request<UsageAnalysis>({
      url: '/space/analyze/usage',
      method: 'post',
      data: payload
    })
    return normalizeUsage(usage)
  },

  async category(payload: SpaceAnalysisRequest): Promise<CategoryAnalysis[]> {
    const list = await request<CategoryAnalysis[]>({
      url: '/space/analyze/category',
      method: 'post',
      data: payload
    })
    return (list ?? []).map(normalizeCategory)
  },

  async tag(payload: SpaceAnalysisRequest): Promise<TagAnalysis[]> {
    const list = await request<TagAnalysis[]>({
      url: '/space/analyze/tag',
      method: 'post',
      data: payload
    })
    return (list ?? []).map(normalizeTag)
  },

  async size(payload: SpaceAnalysisRequest): Promise<SizeAnalysis[]> {
    const list = await request<SizeAnalysis[]>({
      url: '/space/analyze/size',
      method: 'post',
      data: payload
    })
    return (list ?? []).map(normalizeSize)
  },

  async user(payload: UserAnalysisRequest): Promise<UserAnalysis[]> {
    const list = await request<UserAnalysis[]>({
      url: '/space/analyze/user',
      method: 'post',
      data: payload
    })
    return (list ?? []).map(normalizeUserAnalysis)
  },

  async rank(topN: number): Promise<SpaceVO[]> {
    const list = await request<SpaceVO[]>({
      url: '/space/analyze/rank',
      method: 'post',
      data: { topN }
    })
    return (list ?? []).map(normalizeSpace)
  }
}
