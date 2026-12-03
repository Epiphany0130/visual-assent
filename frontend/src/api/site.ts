import { request } from './client'
import { toNumberOr, type NumericValue } from './normalize'
import type { SiteStats } from './types'

/** 后端所有 Long 字段都会序列化成字符串，这里按需归一化。 */
interface RawSiteStats {
  pictureCount?: NumericValue
  spaceCount?: NumericValue
  downloadCount?: NumericValue
  aiGeneratedCount?: NumericValue
}

export const siteApi = {
  /** 首页公开统计：无需登录，只返回聚合数字。 */
  async getStats(): Promise<SiteStats> {
    const raw = await request<RawSiteStats>({ url: '/site/stats', method: 'get' })
    return {
      pictureCount: toNumberOr(raw.pictureCount, 0),
      spaceCount: toNumberOr(raw.spaceCount, 0),
      downloadCount: toNumberOr(raw.downloadCount, 0),
      aiGeneratedCount: toNumberOr(raw.aiGeneratedCount, 0)
    }
  }
}
