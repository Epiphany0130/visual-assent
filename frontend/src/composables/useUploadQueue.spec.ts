import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { useUploadQueue } from './useUploadQueue'

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeFile(name: string, bytes = 8): File {
  return new File([new Uint8Array(bytes)], name, { type: 'image/png' })
}

function statuses(items: { status: string }[]): string[] {
  return items.map((item) => item.status)
}

describe('useUploadQueue', () => {
  it('runs at most three uploads at once and leaves the fourth waiting', async () => {
    const gates = Array.from({ length: 4 }, () => deferred<void>())
    let active = 0
    let peak = 0
    const upload = vi.fn((file: File) => {
      const index = Number(file.name.replace('f', ''))
      active += 1
      peak = Math.max(peak, active)
      return gates[index].promise.finally(() => {
        active -= 1
      })
    })

    const queue = useUploadQueue({ upload })
    queue.enqueue([makeFile('f0'), makeFile('f1'), makeFile('f2'), makeFile('f3')])
    const running = queue.run()
    await flushPromises()

    expect(queue.running.value).toBe(true)
    expect(statuses(queue.items.value)).toEqual(['uploading', 'uploading', 'uploading', 'waiting'])
    expect(peak).toBe(3)

    gates[0].resolve()
    await flushPromises()

    expect(statuses(queue.items.value)).toEqual(['success', 'uploading', 'uploading', 'uploading'])
    expect(peak).toBe(3)

    gates[1].resolve()
    gates[2].resolve()
    gates[3].resolve()
    await running

    expect(queue.running.value).toBe(false)
    expect(statuses(queue.items.value)).toEqual(['success', 'success', 'success', 'success'])
    expect(upload).toHaveBeenCalledTimes(4)
  })

  it('keeps other items going when a single upload rejects', async () => {
    const upload = vi.fn((file: File) =>
      file.name === 'bad.png'
        ? Promise.reject(new Error('空间额度不足'))
        : Promise.resolve('ok')
    )

    const queue = useUploadQueue({ upload })
    queue.enqueue([makeFile('bad.png'), makeFile('good.png')])
    await queue.run()

    expect(statuses(queue.items.value)).toEqual(['error', 'success'])
    expect(queue.items.value[0]?.error).toBe('空间额度不足')
    expect(queue.items.value[1]?.error).toBeUndefined()
  })

  it('uploads a file exactly at the 20 MB limit', async () => {
    const upload = vi.fn(() => Promise.resolve('ok'))
    const queue = useUploadQueue({ upload })
    const file = new File([new Uint8Array(20 * 1024 * 1024)], 'boundary.png', { type: 'image/png' })

    queue.enqueue([file])
    await queue.run()

    expect(upload).toHaveBeenCalledOnce()
    expect(queue.items.value[0]?.status).toBe('success')
  })

  it('marks files over the 20 MB limit as error without uploading them', async () => {
    const upload = vi.fn(() => Promise.resolve('ok'))
    const queue = useUploadQueue({ upload })
    const giant = new File([new Uint8Array(20 * 1024 * 1024 + 1)], 'giant.png', {
      type: 'image/png'
    })

    queue.enqueue([giant])
    await flushPromises()

    expect(queue.items.value[0]?.status).toBe('error')
    expect(queue.items.value[0]?.error).toBe('文件超过 20 MB')

    await queue.run()
    expect(upload).not.toHaveBeenCalled()
    expect(queue.items.value[0]?.status).toBe('error')
  })

  it('supports a custom size limit and keeps unique names and ids', async () => {
    const upload = vi.fn(() => Promise.resolve('ok'))
    const queue = useUploadQueue({ upload, limitBytes: 4, concurrency: 1 })

    queue.enqueue([makeFile('small.png', 4), makeFile('big.png', 5)])

    expect(queue.items.value.map((item) => item.status)).toEqual(['waiting', 'error'])
    expect(queue.items.value[1]?.error).toBe('文件超过 4 B')
    expect(new Set(queue.items.value.map((item) => item.id)).size).toBe(2)
    expect(queue.items.value.map((item) => item.name)).toEqual(['small.png', 'big.png'])
  })

  it('reset clears items and stops in-flight writes', async () => {
    const gate = deferred<void>()
    const upload = vi.fn(() => gate.promise)
    const queue = useUploadQueue({ upload })

    queue.enqueue([makeFile('slow.png')])
    const running = queue.run()
    await flushPromises()
    expect(queue.items.value[0]?.status).toBe('uploading')

    queue.reset()
    expect(queue.items.value).toHaveLength(0)
    expect(queue.running.value).toBe(false)

    gate.resolve()
    await running
    expect(queue.items.value).toHaveLength(0)
  })
})

describe('useUploadQueue results', () => {
  it('stores the upload result and notifies the success callback', async () => {
    const onUploaded = vi.fn()
    const upload = vi.fn(() => Promise.resolve({ id: 'p1' }))
    const queue = useUploadQueue({ upload, onUploaded })

    queue.enqueue([makeFile('one.png')])
    await queue.run()

    expect(queue.items.value[0]?.result).toEqual({ id: 'p1' })
    expect(onUploaded).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'success', result: { id: 'p1' } }),
      { id: 'p1' }
    )
  })

  it('does not call the success callback when the upload fails', async () => {
    const onUploaded = vi.fn()
    const upload = vi.fn(() => Promise.reject(new Error('上传失败')))
    const queue = useUploadQueue({ upload, onUploaded })

    queue.enqueue([makeFile('bad.png')])
    await queue.run()

    expect(queue.items.value[0]?.status).toBe('error')
    expect(queue.items.value[0]?.result).toBeUndefined()
    expect(onUploaded).not.toHaveBeenCalled()
  })
})
