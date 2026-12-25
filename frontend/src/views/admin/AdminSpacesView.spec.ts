import { mount, flushPromises, RouterLinkStub } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminSpacesView from './AdminSpacesView.vue'
import { spaceApi } from '@/api/spaces'
import type { LevelInfo, SpaceVO } from '@/api/types'

vi.mock('@/api/spaces', () => ({
  spaceApi: {
    adminListPage: vi.fn(),
    adminUpdate: vi.fn(),
    listLevel: vi.fn(),
    remove: vi.fn()
  },
  spaceUserApi: {}
}))

const levels: LevelInfo[] = [
  { value: 0, text: '免费版', maxCount: 100, maxSize: 104_857_600 },
  { value: 1, text: '基础版', maxCount: 1_000, maxSize: 1_073_741_824 },
  { value: 2, text: '专业版', maxCount: 10_000, maxSize: 10_737_418_240 }
]

const teamSpace: SpaceVO = {
  id: 's02',
  spaceName: 'Team 协作空间',
  spaceDesc: '团队日常协作与素材沉淀。',
  spaceLevel: 1,
  spaceType: 1,
  userId: 'u02',
  maxSize: 1_073_741_824,
  maxCount: 1_000,
  totalSize: 5 * 1024 * 1024,
  totalCount: 12,
  user: { id: 'u02', userAccount: 'team', userName: 'Team 主理人' }
}

const privateSpace: SpaceVO = {
  id: 's01',
  spaceName: 'Demo 私人空间',
  spaceDesc: 'Demo 的私人灵感与草稿。',
  spaceLevel: 0,
  spaceType: 0,
  userId: 'u01',
  maxSize: 104_857_600,
  maxCount: 100,
  totalSize: 1024,
  totalCount: 1,
  user: { id: 'u01', userAccount: 'demo', userName: 'Demo 创作者' }
}

let currentSpaces: SpaceVO[]

async function mountView() {
  const wrapper = mount(AdminSpacesView, { global: { stubs: { RouterLink: RouterLinkStub } } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.clearAllMocks()
  currentSpaces = [{ ...teamSpace }, { ...privateSpace }]
  vi.mocked(spaceApi.listLevel).mockResolvedValue(levels)
  vi.mocked(spaceApi.adminListPage).mockImplementation(async () => ({
    current: 1,
    pageSize: 10,
    total: currentSpaces.length,
    records: currentSpaces
  }))
  vi.mocked(spaceApi.adminUpdate).mockImplementation(async (payload) => {
    currentSpaces = currentSpaces.map((space) =>
      space.id === payload.id ? { ...space, ...payload } : space
    )
    return true
  })
  vi.mocked(spaceApi.remove).mockResolvedValue(true)
})

describe('AdminSpacesView', () => {
  it('links directly to team and private spaces', async () => {
    const wrapper = await mountView()

    for (const space of [teamSpace, privateSpace]) {
      const row = wrapper.get(`[data-test="space-row-${space.id}"]`)
      expect(row.getComponent(RouterLinkStub).props('to')).toEqual({
        name: 'space-detail',
        params: { id: space.id },
        query: { from: 'admin-spaces' }
      })
    }
  })

  it('loads spaces and filters by id, owner, level and type', async () => {
    const wrapper = await mountView()

    expect(wrapper.text()).toContain('Team 协作空间')
    expect(wrapper.text()).toContain('Team 主理人')
    expect(wrapper.get('[data-test="space-level-filter"]').text()).toContain('基础版')
    expect(spaceApi.adminListPage).toHaveBeenCalledWith(
      expect.objectContaining({ current: 1, pageSize: 10 })
    )

    await wrapper.get('[data-test="space-search-id"]').setValue('s02')
    await wrapper.get('[data-test="space-search-owner"]').setValue('u02')
    await wrapper.get('[data-test="space-search-name"]').setValue('协作')
    await wrapper.get('[data-test="space-level-filter"]').setValue('1')
    await wrapper.get('[data-test="space-type-filter"]').setValue('1')
    await wrapper.get('[data-test="space-filter-form"]').trigger('submit')
    await flushPromises()

    expect(spaceApi.adminListPage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: 's02',
        userId: 'u02',
        spaceName: '协作',
        spaceLevel: 1,
        spaceType: 1,
        current: 1,
        pageSize: 10
      })
    )
  })

  it('saves quota edits and refreshes the list with the new maxCount and maxSize', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="edit-space-s02"]').trigger('click')
    await wrapper.get('[data-test="space-edit-level"]').setValue('2')
    await wrapper.get('[data-test="space-edit-max-size"]').setValue('512')
    await wrapper.get('[data-test="space-edit-max-count"]').setValue('2000')
    await wrapper.get('[data-test="space-edit-submit"]').trigger('submit')
    await flushPromises()

    expect(spaceApi.adminUpdate).toHaveBeenCalledWith({
      id: 's02',
      spaceName: 'Team 协作空间',
      spaceDesc: '团队日常协作与素材沉淀。',
      spaceLevel: 2,
      maxSize: 512 * 1024 * 1024,
      maxCount: 2000
    })
    expect(wrapper.find('[data-test="space-edit-dialog"]').exists()).toBe(false)
    expect(spaceApi.adminListPage).toHaveBeenCalledTimes(2)

    const quota = wrapper.get('[data-test="space-quota-s02"]').text()
    expect(quota).toContain('2000')
    expect(quota).toContain('512.0 MB')
  })

  it('warns about cascade deletion and removes the space after confirmation', async () => {
    const wrapper = await mountView()

    await wrapper.get('[data-test="delete-space-s02"]').trigger('click')

    expect(wrapper.text()).toContain('级联删除空间内全部图片')

    await wrapper.get('[data-test="confirm"]').trigger('click')
    await flushPromises()

    expect(spaceApi.remove).toHaveBeenCalledWith('s02')
    expect(spaceApi.adminListPage).toHaveBeenCalledTimes(2)
  })
})
