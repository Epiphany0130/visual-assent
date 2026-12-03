/** 操作详情为空时的占位文案。 */
const EMPTY_DETAIL = '无详情'

/**
 * 格式化日志的 `operationDetail`：
 * - 合法 JSON 用两空格缩进展开；
 * - 非法 JSON 保留原文；
 * - 空字符串或缺失时返回「无详情」。
 */
export function formatOperationDetail(raw?: string): string {
  if (!raw || !raw.trim()) return EMPTY_DETAIL
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}
