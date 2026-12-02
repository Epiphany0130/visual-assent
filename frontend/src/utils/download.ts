import type { PictureVO } from '@/api/types'

export type DownloadResult = 'downloaded' | 'opened'
export type ShareResult = 'shared' | 'copied'

/**
 * 下载图片原文件。
 *
 * 优先用 fetch 取 blob 走本地 `<a download>`，这样文件名可控、同源行为一致；
 * COS 等跨域资源若未配置 CORS，fetch 会失败，此时退回新窗口打开原图。
 */
export async function downloadPicture(url: string, filename: string): Promise<DownloadResult> {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`下载失败：${response.status}`)
    const blob = await response.blob()
    const objectUrl = URL.createObjectURL(blob)
    try {
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = filename
      anchor.rel = 'noopener'
      document.body.appendChild(anchor)
      try {
        anchor.click()
      } finally {
        anchor.remove()
      }
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
    return 'downloaded'
  } catch {
    window.open(url, '_blank', 'noopener')
    return 'opened'
  }
}

/**
 * 分享图片详情页。
 *
 * 有原生分享面板时交给系统；否则复制当前详情页 URL。调用方负责把结果反馈给用户，
 * 并在成功时上报分享日志。
 */
export async function sharePicture(picture: PictureVO): Promise<ShareResult> {
  const url = window.location.href
  if (typeof navigator.share === 'function') {
    await navigator.share({
      title: picture.name,
      text: picture.introduction || picture.name,
      url
    })
    return 'shared'
  }
  await navigator.clipboard.writeText(url)
  return 'copied'
}
