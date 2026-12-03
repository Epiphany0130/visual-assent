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

describe('SpaceUploadTab naming flow', () => {
  it('uploads each selected file immediately with the prefixed default name', async () => {
    const wrapper = mountTab()

    await wrapper.get('[data-test="upload-project-name"]').setValue('品牌项目')
    await selectFiles(wrapper, [makeFile('one.png'), makeFile('two.png')])

    expect(pictureApi.upload).toHaveBeenCalledTimes(2)
    expect(pictureApi.upload).toHaveBeenNthCalledWith(1, expect.any(File), {
      spaceId: 's01',
      picName: '品牌项目_one'
    })
    expect(pictureApi.upload).toHaveBeenNthCalledWith(2, expect.any(File), {
      spaceId: 's01',
      picName: '品牌项目_two'
    })

    const names = wrapper
      .findAll('[data-test="upload-item-name"]')
      .map((input) => (input.element as HTMLInputElement).value)
    expect(names).toEqual(['品牌项目_one', '品牌项目_two'])
    expect(wrapper.emitted('uploaded')).toHaveLength(1)
  })

  it('only saves rows whose metadata changed', async () => {
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('one.png'), makeFile('two.png')])
    const nameInputs = wrapper.findAll('[data-test="upload-item-name"]')
    await nameInputs[0]!.setValue('  新名字  ')
    await wrapper.get('[data-test="upload-submit"]').trigger('click')
    await flushPromises()

    expect(pictureApi.edit).toHaveBeenCalledTimes(1)
    expect(pictureApi.edit).toHaveBeenCalledWith({
      id: 'p-one.png',
      name: '新名字',
      introduction: '',
      category: '',
      tags: []
    })
    expect(wrapper.findAll('[data-test="upload-item-name"]')).toHaveLength(0)
    expect(wrapper.emitted('uploaded')?.length).toBeGreaterThanOrEqual(1)
  })

  it('keeps a failed row and clears the rows that saved successfully', async () => {
    vi.mocked(pictureApi.edit)
      .mockRejectedValueOnce(new Error('没有编辑权限'))
      .mockResolvedValueOnce(true)
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('one.png'), makeFile('two.png')])
    const nameInputs = wrapper.findAll('[data-test="upload-item-name"]')
    await nameInputs[0]!.setValue('第一张')
    await nameInputs[1]!.setValue('第二张')
    await wrapper.get('[data-test="upload-submit"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-test="upload-item-name"]')).toHaveLength(1)
    expect(wrapper.get('[data-test="upload-save-error"]').text()).toContain('没有编辑权限')
    expect(
      (wrapper.get('[data-test="upload-item-name"]').element as HTMLInputElement).value
    ).toBe('第一张')
  })

  it('does not claim success when every save fails', async () => {
    vi.mocked(pictureApi.edit).mockRejectedValueOnce(new Error('网络错误'))
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('one.png')])
    await wrapper.get('[data-test="upload-item-name"]').setValue('新名字')
    await wrapper.get('[data-test="upload-submit"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="upload-submit-message"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-test="upload-item-name"]')).toHaveLength(1)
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
    expect(wrapper.findAll('[data-test="upload-item-name"]')).toHaveLength(1)
  })

  it('saves the expanded introduction, category and tags', async () => {
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('one.png')])
    await wrapper.get('[data-test="upload-item-more"]').trigger('click')
    await wrapper.get('[data-test="upload-item-introduction"]').setValue('新的简介')
    await wrapper.get('[data-test="upload-item-category"]').setValue('海报')
    await wrapper.get('[data-test="upload-item-tags"]').setValue('暖橙, 城市, 暖橙')
    await wrapper.get('[data-test="upload-submit"]').trigger('click')
    await flushPromises()

    expect(pictureApi.edit).toHaveBeenCalledWith({
      id: 'p-one.png',
      name: 'one',
      introduction: '新的简介',
      category: '海报',
      tags: ['暖橙', '城市']
    })
  })

  it('accepts files dropped onto the dropzone', async () => {
    const wrapper = mountTab()

    await wrapper
      .get('[data-test="upload-dropzone"]')
      .trigger('drop', { dataTransfer: { files: [makeFile('dropped.png')] } })
    await flushPromises()
    await flushPromises()

    expect(pictureApi.upload).toHaveBeenCalledTimes(1)
    expect(wrapper.findAll('[data-test="upload-item-name"]')).toHaveLength(1)
  })

  it('rejects a file over 10 MB and never calls the API', async () => {
    const wrapper = mountTab()
    const giant = makeFile('giant.png', 10 * 1024 * 1024 + 1)

    await selectFiles(wrapper, [giant])

    expect(wrapper.text()).toContain('文件超过 10 MB')
    expect(pictureApi.upload).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="upload-submit"]').exists()).toBe(false)
  })

  it('shows the full-quota warning and disables uploads', async () => {
    const wrapper = mountTab({ totalCount: 100, maxCount: 100 })

    expect(wrapper.get('[data-test="upload-quota-warning"]').text()).toContain('空间额度已满')
    expect(wrapper.get('[data-test="upload-input"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-test="upload-url-submit"]').attributes('disabled')).toBeDefined()

    await selectFiles(wrapper, [makeFile('blocked.png')])
    expect(pictureApi.upload).not.toHaveBeenCalled()
  })

  it('treats a full size quota as full as well', () => {
    const wrapper = mountTab({ totalSize: 104_857_600, maxSize: 104_857_600 })

    expect(wrapper.get('[data-test="upload-quota-warning"]').text()).toContain('空间额度已满')
  })

  it('keeps failed uploads visible and shows no submit bar', async () => {
    vi.mocked(pictureApi.upload).mockRejectedValueOnce(new Error('空间大小不足'))
    const wrapper = mountTab()

    await selectFiles(wrapper, [makeFile('bad.png')])

    expect(wrapper.text()).toContain('空间大小不足')
    expect(wrapper.find('[data-test="upload-item-name"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="upload-submit"]').exists()).toBe(false)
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
