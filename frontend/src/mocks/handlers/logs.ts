import { http, HttpResponse } from 'msw'

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, data, message: 'ok' })
}

/** 分享/下载日志只用于演示埋点，mock 下始终返回成功。 */
export const logHandlers = [
  http.post('*/api/log/add/share', () => ok(true)),
  http.post('*/api/log/add/download', () => ok(true))
]
