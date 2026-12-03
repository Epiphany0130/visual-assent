import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SpaceUploadTab from './SpaceUploadTab.vue'
import { pictureApi } from '@/api/pictures'
import type { PictureVO, SpaceVO } from '@/api/types'

vi.mock('@/api/pictures', () => ({
  pictureApi: {
    uploadBatch: vi.fn(),
    uploadByUrl: vi.fn()
  }
}))

const baseSpace: SpaceVO = {
  id: 's01',
  spaceName: 'Demo 私人空间',
  spaceLevel: 0,
  maxCount: 100,
  maxSize: 104_857_600,
  totalCount: 1,
  totalSize: 420_000
}

const uploadedPicture: PictureVO = {
  id: 'p41',
  url: '/mock/uploads/poster.png',
  name: 'poster.png',
  spaceId: 's01',
  picSize: 8
}

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

function makeFile(name: string, bytes = 8): File {
  return new File([new Uint8Array(bytes)], name, { type: 'image/png' })
}

function mountTab(space: Partial<SpaceVO> = {}) {
  return mount(SpaceUploadTab, {
    props: { space: { ...baseSpace, ...space } }
  })
}

async function selectFiles(wrapper: ReturnType<typeof mountTab>, files: File[]): Promise<void> {
  const input = wrapper.get('[data-test="upload-input"]')
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  await input.trigger('change')
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(pictureApi.uploadBatch).mockResolvedValue([uploadedPicture])
  vi.mocked(pictureApi.uploadByUrl).mockResolvedValue(uploadedPicture)
})

describe('SpaceUploadTab', () => {
  it('puts a selected file in the queue and uploads it with space and project name', async () => {
    const gate = deferred<PictureVO[]>()
    vi.mocked(pictureApi.uploadBatch).mockReturnValue(gate.promise)
    const wrapper = mountTab()

    await wrapper.get('[data-test="upload-project-name"]').setValue('品牌项目')
    await selectFiles(wrapper, [makeFile('poster.png')])

    expect(wrapper.text()).toContain('poster.png')
    expect(pictureApi.uploadBatch).toHaveBeenCalledWith([expect.any(File)], {
      spaceId: 's01',
      projectName: '品牌项目'
    })
    expect(wrapper.emitted('uploaded')).toBeUndefined()

    gate.resolve([uploadedPicture])
    await flushPromises()

    expect(wrapper.emitted('uploaded')).toHaveLength(1)
  })

  it('uploads selected files one per request and emits uploaded once', async () => {
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('one.png'), makeFile('two.png')])

    expect(pictureApi.uploadBatch).toHaveBeenCalledTimes(2)
    for (const call of vi.mocked(pictureApi.uploadBatch).mock.calls) {
      expect(call[0]).toHaveLength(1)
      expect(call[1]).toEqual({ spaceId: 's01' })
    }
    expect(wrapper.emitted('uploaded')).toHaveLength(1)
  })

  it('accepts files dropped onto the dropzone', async () => {
    const wrapper = mountTab()

    await wrapper
      .get('[data-test="upload-dropzone"]')
      .trigger('drop', { dataTransfer: { files: [makeFile('dropped.png')] } })
    await flushPromises()

    expect(pictureApi.uploadBatch).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('uploaded')).toHaveLength(1)
  })

  it('rejects a file over 10 MB and never calls the API', async () => {
    const wrapper = mountTab()
    const giant = makeFile('giant.png', 10 * 1024 * 1024 + 1)

    await selectFiles(wrapper, [giant])

    expect(wrapper.text()).toContain('文件超过 10 MB')
    expect(pictureApi.uploadBatch).not.toHaveBeenCalled()
    expect(wrapper.emitted('uploaded')).toBeUndefined()
  })

  it('shows the full-quota warning and disables uploads', async () => {
    const wrapper = mountTab({ totalCount: 100, maxCount: 100 })

    expect(wrapper.get('[data-test="upload-quota-warning"]').text()).toContain('空间额度已满')
    expect(wrapper.get('[data-test="upload-input"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-test="upload-url-submit"]').attributes('disabled')).toBeDefined()

    await selectFiles(wrapper, [makeFile('blocked.png')])
    expect(pictureApi.uploadBatch).not.toHaveBeenCalled()
  })

  it('treats a full size quota as full as well', () => {
    const wrapper = mountTab({ totalSize: 104_857_600, maxSize: 104_857_600 })

    expect(wrapper.get('[data-test="upload-quota-warning"]').text()).toContain('空间额度已满')
  })

  it('submits a URL upload through uploadByUrl and emits uploaded', async () => {
    const wrapper = mountTab()

    await wrapper.get('[data-test="upload-url"]').setValue('https://cdn.example.com/cat.jpg')
    await wrapper.get('[data-test="upload-pic-name"]').setValue('猫')
    await wrapper.get('[data-test="upload-url-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.uploadByUrl).toHaveBeenCalledWith({
      fileUrl: 'https://cdn.example.com/cat.jpg',
      picName: '猫',
      spaceId: 's01'
    })
    expect(wrapper.emitted('uploaded')).toHaveLength(1)
    expect(wrapper.get('[data-test="upload-url"]').element).toHaveProperty('value', '')
  })

  it('keeps per-item errors while other files still succeed', async () => {
    vi.mocked(pictureApi.uploadBatch)
      .mockRejectedValueOnce(new Error('空间大小不足'))
      .mockResolvedValueOnce([uploadedPicture])
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('bad.png'), makeFile('good.png')])

    expect(pictureApi.uploadBatch).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('空间大小不足')
    expect(wrapper.emitted('uploaded')).toHaveLength(1)
  })

  it('shows a URL error when the upload is rejected', async () => {
    vi.mocked(pictureApi.uploadByUrl).mockRejectedValueOnce(new Error('文件下载失败'))
    const wrapper = mountTab()

    await wrapper.get('[data-test="upload-url"]').setValue('https://cdn.example.com/bad.jpg')
    await wrapper.get('[data-test="upload-url-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('文件下载失败')
    expect(wrapper.emitted('uploaded')).toBeUndefined()
  })
})
