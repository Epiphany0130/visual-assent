import { ref, type Ref } from 'vue'

export type UploadStatus = 'waiting' | 'uploading' | 'success' | 'error'

export interface UploadQueueItem<T = unknown> {
  id: string
  file: File
  name: string
  status: UploadStatus
  error?: string
  result?: T
}

export interface UseUploadQueueOptions<T = unknown> {
  upload: (file: File) => Promise<T>
  onUploaded?: (item: UploadQueueItem<T>, result: T) => void
  concurrency?: number
  limitBytes?: number
}

export interface UploadQueue<T = unknown> {
  items: Ref<UploadQueueItem<T>[]>
  running: Ref<boolean>
  enqueue: (files: File[]) => void
  run: () => Promise<void>
  reset: () => void
}

const DEFAULT_CONCURRENCY = 3
const DEFAULT_LIMIT_BYTES = 20 * 1024 * 1024

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 2) {
    const value = bytes / 1024 ** 2
    return `${Number.isInteger(value) ? value : Number(value.toFixed(1))} MB`
  }
  if (bytes >= 1024) {
    const value = bytes / 1024
    return `${Number.isInteger(value) ? value : Number(value.toFixed(1))} KB`
  }
  return `${bytes} B`
}

function messageOf(cause: unknown): string {
  return cause instanceof Error && cause.message ? cause.message : '上传失败'
}

/**
 * 并发上传队列：先入队，再按 `concurrency` 个 worker 从共享游标取任务。
 * 单个文件失败只影响自身，其余文件继续上传。
 */
export function useUploadQueue<T = unknown>(options: UseUploadQueueOptions<T>): UploadQueue<T> {
  const concurrency = Math.max(1, options.concurrency ?? DEFAULT_CONCURRENCY)
  const limitBytes = options.limitBytes ?? DEFAULT_LIMIT_BYTES
  const items = ref<UploadQueueItem<T>[]>([]) as unknown as Ref<UploadQueueItem<T>[]>
  const running = ref(false)

  let sequence = 0
  let runToken = 0

  function enqueue(files: File[]): void {
    const next = files.map((file) => {
      const item: UploadQueueItem<T> = {
        id: `upload-${++sequence}`,
        file,
        name: file.name,
        status: 'waiting'
      }
      if (file.size > limitBytes) {
        item.status = 'error'
        item.error = `文件超过 ${formatBytes(limitBytes)}`
      }
      return item
    })
    items.value.push(...next)
  }

  async function run(): Promise<void> {
    if (running.value) return
    const pending = items.value.filter((item) => item.status === 'waiting')
    if (pending.length === 0) return

    const token = ++runToken
    running.value = true
    let cursor = 0

    async function worker(): Promise<void> {
      while (cursor < pending.length) {
        const item = pending[cursor++]
        if (!item || token !== runToken) return
        item.status = 'uploading'
        item.error = undefined
        item.result = undefined
        try {
          const result = (await options.upload(item.file)) as T
          if (token !== runToken) return
          item.result = result
          item.status = 'success'
          try {
            options.onUploaded?.(item, result)
          } catch {
            // 回调只负责派生 UI 状态，不能打断其余文件的上传。
          }
        } catch (cause) {
          if (token !== runToken) return
          item.status = 'error'
          item.error = messageOf(cause)
        }
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(concurrency, pending.length) }, () => worker())
    )
    if (token === runToken) running.value = false
  }

  function reset(): void {
    runToken += 1
    items.value = []
    running.value = false
  }

  return { items, running, enqueue, run, reset }
}
