import { request } from './client'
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
  usage(payload: SpaceAnalysisRequest): Promise<UsageAnalysis> {
    return request<UsageAnalysis>({
      url: '/space/analyze/usage',
      method: 'post',
      data: payload
    })
  },

  category(payload: SpaceAnalysisRequest): Promise<CategoryAnalysis[]> {
    return request<CategoryAnalysis[]>({
      url: '/space/analyze/category',
      method: 'post',
      data: payload
    })
  },

  tag(payload: SpaceAnalysisRequest): Promise<TagAnalysis[]> {
    return request<TagAnalysis[]>({
      url: '/space/analyze/tag',
      method: 'post',
      data: payload
    })
  },

  size(payload: SpaceAnalysisRequest): Promise<SizeAnalysis[]> {
    return request<SizeAnalysis[]>({
      url: '/space/analyze/size',
      method: 'post',
      data: payload
    })
  },

  user(payload: UserAnalysisRequest): Promise<UserAnalysis[]> {
    return request<UserAnalysis[]>({
      url: '/space/analyze/user',
      method: 'post',
      data: payload
    })
  },

  rank(topN: number): Promise<SpaceVO[]> {
    return request<SpaceVO[]>({
      url: '/space/analyze/rank',
      method: 'post',
      data: { topN }
    })
  }
}
