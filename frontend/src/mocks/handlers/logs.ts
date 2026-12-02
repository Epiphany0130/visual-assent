import { http, HttpResponse } from 'msw'
import type { LogQueryRequest, LogVO, Page } from '@/api/types'
import { mockLogs, type MockLog } from '../data/logs'
import { getMockSession } from '../session'

const MAX_PAGE_SIZE = 20

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, data, message: 'ok' })
}

function fail(code: number, message: string) {
  return HttpResponse.json({ code, data: null, message })
}

/** 日志审计属于管理端能力，仅管理员可查询。 */
function isAdmin(): boolean {
  return getMockSession()?.userRole === 'admin'
}

/** 输出真实 LogVO 字段，剔除 mock 内部使用的 spaceId。 */
function toLogVO(log: MockLog): LogVO {
  return {
    id: log.id,
    userId: log.userId,
    userName: log.userName,
    operationType: log.operationType,
    targetType: log.targetType,
    targetId: log.targetId,
    targetName: log.targetName,
    ipAddress: log.ipAddress,
    operationDetail: log.operationDetail,
    status: log.status,
    operationTime: log.operationTime
  }
}

function includesText(value: string | undefined, keyword: string): boolean {
  return (value ?? '').toLowerCase().includes(keyword.toLowerCase())
}

function filterLogs(body: LogQueryRequest): MockLog[] {
  return mockLogs.filter((log) => {
    if (body.userId && String(log.userId) !== String(body.userId)) return false
    if (body.userName && !includesText(log.userName, body.userName)) return false
    if (body.operationType && log.operationType !== body.operationType) return false
    if (body.targetType && log.targetType !== body.targetType) return false
    if (body.targetName && !includesText(log.targetName, body.targetName)) return false
    if (body.spaceId && log.spaceId !== String(body.spaceId)) return false
    if (body.status !== undefined && Number(body.status) !== log.status) return false
    if (body.searchText) {
      const keyword = body.searchText
      const matched =
        includesText(log.userName, keyword) ||
        includesText(log.operationType, keyword) ||
        includesText(log.targetType, keyword) ||
        includesText(log.targetName, keyword) ||
        includesText(String(log.status), keyword)
      if (!matched) return false
    }
    return true
  })
}

function pageLogs(records: MockLog[], body: LogQueryRequest): Page<LogVO> {
  const current = Math.max(1, Number(body.current) || 1)
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(body.pageSize) || MAX_PAGE_SIZE))
  const sorted = [...records].sort((left, right) =>
    (right.operationTime ?? '').localeCompare(left.operationTime ?? '')
  )
  return {
    current,
    pageSize,
    total: sorted.length,
    records: sorted.slice((current - 1) * pageSize, current * pageSize).map(toLogVO)
  }
}

/** 分享/下载日志用于演示埋点；查询接口供管理后台演示筛选与详情。 */
export const logHandlers = [
  http.post('*/api/log/add/share', () => ok(true)),
  http.post('*/api/log/add/download', () => ok(true)),

  http.post('*/api/log/list/page/vo', async ({ request }) => {
    if (!isAdmin()) return fail(40100, '无权限')
    const body = (await request.json()) as LogQueryRequest
    return ok(pageLogs(filterLogs(body), body))
  }),

  http.get('*/api/log/get/vo', ({ request }) => {
    if (!isAdmin()) return fail(40100, '无权限')
    const id = new URL(request.url).searchParams.get('id')
    if (!id) return fail(40000, 'id 不能为空')
    const log = mockLogs.find((item) => item.id === id)
    if (!log) return fail(40400, '日志不存在')
    return ok(toLogVO(log))
  })
]
