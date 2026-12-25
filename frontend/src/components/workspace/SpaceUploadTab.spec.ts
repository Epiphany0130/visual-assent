import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SpaceUploadTab from './SpaceUploadTab.vue'
import { pictureApi } from '@/api/pictures'
import type { PictureUploadFileRequest, PictureVO, SpaceVO } from '@/api/types'

vi.mock('@/api/pictures', () => ({
  pictureApi: {
    upload: vi.fn(),
    edit: vi.fn(),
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
  name: 'poster',
  spaceId: 's01',
  picSize: 8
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
  await flushPromises()
}

function uploadMock(file: File, payload: PictureUploadFileRequest): PictureVO {
  return {
    ...uploadedPicture,
    id: `p-${file.name}`,
    name: payload.picName ?? file.name,
    url: `/mock/uploads/${file.name}`
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(pictureApi.upload).mockImplementation(async (file, payload) => uploadMock(file, payload))
  vi.mocked(pictureApi.edit).mockResolvedValue(true)
  vi.mocked(pictureApi.uploadByUrl).mockResolvedValue(uploadedPicture)
})

describe('SpaceUploadTab start state', () => {
  it('shows only the upload button and a URL entry before any image is added', async () => {
    const wrapper = mountTab()

    expect(wrapper.find('[data-test="upload-trigger"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="upload-url-toggle"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="upload-item-name"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="upload-project-name"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="upload-url"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('空间额度')
  })

  it('reveals only a URL input when URL upload is selected', async () => {
    const wrapper = mountTab()

    await wrapper.get('[data-test="upload-url-toggle"]').trigger('click')

    expect(wrapper.find('[data-test="upload-url"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="upload-url-submit"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="upload-trigger"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="upload-item-name"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="upload-pic-name"]').exists()).toBe(false)
  })

  it('shows a compact warning and disables the upload button when the quota is full', () => {
    const wrapper = mountTab({ totalCount: 100, maxCount: 100 })

    expect(wrapper.get('[data-test="upload-quota-warning"]').text()).toContain('空间额度已满')
    expect(wrapper.get('[data-test="upload-trigger"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-test="upload-url-toggle"]').exists()).toBe(false)
  })

  it('treats a full size quota as full as well', () => {
    const wrapper = mountTab({ totalSize: 104_857_600, maxSize: 104_857_600 })

    expect(wrapper.get('[data-test="upload-quota-warning"]').text()).toContain('空间额度已满')
  })
})

describe('SpaceUploadTab upload and edit flow', () => {
  it('uploads a selected file immediately and then shows the edit form', async () => {
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('poster.png')])

    expect(pictureApi.upload).toHaveBeenCalledWith(expect.any(File), {
      spaceId: 's01',
      picName: 'poster'
    })
    expect(wrapper.find('[data-test="upload-trigger"]').exists()).toBe(false)
    expect((wrapper.get('[data-test="upload-item-name"]').element as HTMLInputElement).value).toBe(
      'poster'
    )
    expect(wrapper.find('[data-test="upload-item-introduction"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="upload-item-category"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="upload-item-tags"]').exists()).toBe(true)
    expect(wrapper.get('[data-test="upload-preview"]').attributes('src')).toContain(
      '/mock/uploads/poster.png'
    )
    expect(wrapper.emitted('uploaded')).toHaveLength(1)
  })

  it('switches between multiple uploaded images through thumbnails', async () => {
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('one.png'), makeFile('two.png')])

    expect(wrapper.findAll('[data-test="upload-thumb"]')).toHaveLength(2)
    expect((wrapper.get('[data-test="upload-item-name"]').element as HTMLInputElement).value).toBe(
      'one'
    )

    await wrapper.findAll('[data-test="upload-thumb"]')[1]!.trigger('click')

    expect((wrapper.get('[data-test="upload-item-name"]').element as HTMLInputElement).value).toBe(
      'two'
    )
  })

  it('saves every changed image on submit and returns to the start state', async () => {
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('one.png'), makeFile('two.png')])
    await wrapper.get('[data-test="upload-item-name"]').setValue('第一张')
    await wrapper.findAll('[data-test="upload-thumb"]')[1]!.trigger('click')
    await wrapper.get('[data-test="upload-item-name"]').setValue('第二张')
    await wrapper.get('[data-test="upload-item-tags"]').setValue('暖橙, 城市')
    await wrapper.get('[data-test="upload-submit"]').trigger('click')
    await flushPromises()

    expect(pictureApi.edit).toHaveBeenCalledTimes(2)
    expect(pictureApi.edit).toHaveBeenNthCalledWith(1, {
      id: 'p-one.png',
      name: '第一张',
      introduction: '',
      category: '',
      tags: []
    })
    expect(pictureApi.edit).toHaveBeenNthCalledWith(2, {
      id: 'p-two.png',
      name: '第二张',
      introduction: '',
      category: '',
      tags: ['暖橙', '城市']
    })
    expect(wrapper.find('[data-test="upload-item-name"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="upload-trigger"]').exists()).toBe(true)
    expect(wrapper.get('[data-test="upload-submit-message"]').text()).toContain('已提交 2 张')
  })

  it('keeps a failed draft and clears the images that saved successfully', async () => {
    vi.mocked(pictureApi.edit)
      .mockRejectedValueOnce(new Error('没有编辑权限'))
      .mockResolvedValueOnce(true)
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('one.png'), makeFile('two.png')])
    await wrapper.get('[data-test="upload-item-name"]').setValue('第一张')
    await wrapper.findAll('[data-test="upload-thumb"]')[1]!.trigger('click')
    await wrapper.get('[data-test="upload-item-name"]').setValue('第二张')
    await wrapper.get('[data-test="upload-submit"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-test="upload-pending-count"]').text()).toContain('共 1 张')
    expect(wrapper.get('[data-test="upload-save-error"]').text()).toContain('没有编辑权限')
    expect((wrapper.get('[data-test="upload-item-name"]').element as HTMLInputElement).value).toBe(
      '第一张'
    )
  })

  it('does not claim success when every save fails', async () => {
    vi.mocked(pictureApi.edit).mockRejectedValueOnce(new Error('网络错误'))
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('one.png')])
    await wrapper.get('[data-test="upload-item-name"]').setValue('新名字')
    await wrapper.get('[data-test="upload-submit"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="upload-submit-message"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="upload-item-name"]').exists()).toBe(true)
    expect(wrapper.get('[data-test="upload-save-error"]').text()).toContain('网络错误')
  })

  it('rejects an empty name before calling the edit api', async () => {
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('one.png')])
    await wrapper.get('[data-test="upload-item-name"]').setValue('   ')
    await wrapper.get('[data-test="upload-submit"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('图片名称不能为空')
    expect(pictureApi.edit).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="upload-item-name"]').exists()).toBe(true)
  })

  it('offers a continue-upload action once an image is in the form', async () => {
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('one.png')])

    expect(wrapper.find('[data-test="upload-add-more"]').exists()).toBe(true)
  })
})

describe('SpaceUploadTab URL flow', () => {
  it('adds a URL image as a draft, then edits and saves it', async () => {
    const wrapper = mountTab()

    await wrapper.get('[data-test="upload-url-toggle"]').trigger('click')
    await wrapper.get('[data-test="upload-url"]').setValue('https://cdn.example.com/cat.jpg')
    await wrapper.get('[data-test="upload-url-form"]').trigger('submit')
    await flushPromises()

    expect(pictureApi.uploadByUrl).toHaveBeenCalledWith({
      fileUrl: 'https://cdn.example.com/cat.jpg',
      spaceId: 's01'
    })
    expect(wrapper.find('[data-test="upload-url"]').exists()).toBe(false)
    expect((wrapper.get('[data-test="upload-item-name"]').element as HTMLInputElement).value).toBe(
      'poster'
    )

    await wrapper.get('[data-test="upload-item-name"]').setValue('猫咪')
    await wrapper.get('[data-test="upload-submit"]').trigger('click')
    await flushPromises()

    expect(pictureApi.edit).toHaveBeenCalledWith({
      id: 'p41',
      name: '猫咪',
      introduction: '',
      category: '',
      tags: []
    })
  })

  it('shows a URL error and keeps the URL input when the upload fails', async () => {
    vi.mocked(pictureApi.uploadByUrl).mockRejectedValueOnce(new Error('文件下载失败'))
    const wrapper = mountTab()

    await wrapper.get('[data-test="upload-url-toggle"]').trigger('click')
    await wrapper.get('[data-test="upload-url"]').setValue('https://cdn.example.com/bad.jpg')
    await wrapper.get('[data-test="upload-url-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('文件下载失败')
    expect(wrapper.find('[data-test="upload-url"]').exists()).toBe(true)
    expect(wrapper.emitted('uploaded')).toBeUndefined()
  })
})

describe('SpaceUploadTab upload errors', () => {
  it('rejects a file over 20 MB and never calls the API', async () => {
    const wrapper = mountTab()
    const giant = makeFile('giant.png', 20 * 1024 * 1024 + 1)

    await selectFiles(wrapper, [giant])

    expect(wrapper.text()).toContain('文件超过 20 MB')
    expect(pictureApi.upload).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="upload-item-name"]').exists()).toBe(false)
  })

  it('keeps failed uploads visible without opening the edit form', async () => {
    vi.mocked(pictureApi.upload).mockRejectedValueOnce(new Error('空间大小不足'))
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('bad.png')])

    expect(wrapper.text()).toContain('空间大小不足')
    expect(wrapper.find('[data-test="upload-item-name"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="upload-trigger"]').exists()).toBe(true)
  })

  it('accepts files dropped on the start area', async () => {
    const wrapper = mountTab()

    await wrapper
      .get('[data-test="upload-start"]')
      .trigger('drop', { dataTransfer: { files: [makeFile('dropped.png')] } })
    await flushPromises()
    await flushPromises()

    expect(pictureApi.upload).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-test="upload-item-name"]').exists()).toBe(true)
  })
})
