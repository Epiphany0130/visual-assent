import { http, HttpResponse } from 'msw'
import type { SiteStats } from '@/api/types'
import { mockAiTasks } from '../data/ai'
import { mockLogs } from '../data/logs'
import { mockPictures } from '../data/pictures'
import { mockSpaces } from '../data/spaces'

/** 与后端 `PictureReviewStatusEnum.PASS` 保持一致。 */
const REVIEW_STATUS_PASS = 1
/** 与后端 `operation_log.status` / `ai_generate_task.status` 的成功值保持一致。 */
const STATUS_SUCCESS = 1
const AI_STATUS_SUCCESS = 2

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, data, message: 'ok' })
}

/**
 * 首页「06 数据」统计，口径与真实接口 `GET /site/stats` 一致：
 * 已过审素材、空间总数、成功下载、AI 成功生成。
 */
export const siteHandlers = [
  http.get('*/api/site/stats', () => {
    const stats: SiteStats = {
      pictureCount: mockPictures.filter((picture) => picture.reviewStatus === REVIEW_STATUS_PASS)
        .length,
      spaceCount: mockSpaces.length,
      downloadCount: mockLogs.filter(
        (log) => log.operationType === 'download' && log.status === STATUS_SUCCESS
      ).length,
      aiGeneratedCount: mockAiTasks.filter((task) => task.status === AI_STATUS_SUCCESS).length
    }
    return ok(stats)
  })
]
