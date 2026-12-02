import { afterEach, expect, it, vi } from 'vitest'
import type { PictureVO } from '@/api/types'
import { downloadPicture, sharePicture } from './download'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(URL, 'createObjectURL')
  Reflect.deleteProperty(URL, 'revokeObjectURL')
  Reflect.deleteProperty(navigator, 'share')
  Reflect.deleteProperty(navigator, 'clipboard')
})

const picture: PictureVO = {
  id: 'p01',
  url: 'https://cos.example/p01.jpg',
  name: '混凝土美术馆',
  introduction: '以暖橙为主色的建筑场景'
}

it('falls back to opening the url when fetch fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('cors')))
  const open = vi.spyOn(window, 'open').mockImplementation(() => null)
  await expect(downloadPicture('https://cos.example/p01.jpg', 'p01.jpg')).resolves.toBe('opened')
  expect(open).toHaveBeenCalled()
})

it('downloads the blob through a temporary anchor when fetch succeeds', async () => {
  const blob = new Blob(['pixels'], { type: 'image/jpeg' })
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(blob) })
  vi.stubGlobal('fetch', fetchMock)
  const createObjectURL = vi.fn(() => 'blob:p01')
  const revokeObjectURL = vi.fn()
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: createObjectURL
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: revokeObjectURL
  })
  let clicked: HTMLAnchorElement | null = null
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function (this: HTMLAnchorElement) {
      clicked = this
    })

  await expect(downloadPicture('https://cos.example/p01.jpg', 'p01.jpg')).resolves.toBe(
    'downloaded'
  )

  expect(fetchMock).toHaveBeenCalledWith('https://cos.example/p01.jpg')
  expect(createObjectURL).toHaveBeenCalledWith(blob)
  expect(click).toHaveBeenCalledTimes(1)
  expect(clicked).not.toBeNull()
  expect(clicked!.download).toBe('p01.jpg')
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:p01')
})

it('uses the native share sheet when it is available', async () => {
  const share = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'share', { configurable: true, value: share })

  await expect(sharePicture(picture)).resolves.toBe('shared')

  expect(share).toHaveBeenCalledWith(
    expect.objectContaining({ title: '混凝土美术馆', url: window.location.href })
  )
})

it('copies the detail url when the native share sheet is unavailable', async () => {
  Reflect.deleteProperty(navigator, 'share')
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText }
  })

  await expect(sharePicture(picture)).resolves.toBe('copied')

  expect(writeText).toHaveBeenCalledWith(window.location.href)
})
