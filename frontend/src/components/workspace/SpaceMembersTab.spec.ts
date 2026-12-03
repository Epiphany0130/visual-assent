import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SpaceMembersTab from './SpaceMembersTab.vue'
import { spaceUserApi } from '@/api/spaces'
import { userApi } from '@/api/users'
import type { SpaceRole, SpaceUserVO, UserVO } from '@/api/types'

vi.mock('@/api/spaces', () => ({
  spaceUserApi: {
    list: vi.fn(),
    add: vi.fn(),
    edit: vi.fn(),
    remove: vi.fn()
  }
}))

vi.mock('@/api/users', () => ({
  userApi: { search: vi.fn() }
}))

const demoUser: UserVO = {
  id: 'u01',
  userAccount: 'demo',
  userName: 'Demo 创作者'
}

const teamUser: UserVO = {
  id: 'u02',
  userAccount: 'team',
  userName: 'Team 主理人'
}

function member(
  id: string,
  spaceRole: SpaceRole,
  user: UserVO,
  createTime = '2026-01-02T09:00:00.000Z'
): SpaceUserVO {
  return {
    id,
    spaceId: 's01',
    userId: user.id,
    spaceRole,
    createTime,
    user
  }
}

const adminMember = member('sm01', 'admin', demoUser)
const editorMember = member('sm02', 'editor', teamUser)

async function mountTab(
  permissions: string[] = ['spaceUser:manage'],
  members: SpaceUserVO[] = [adminMember, editorMember]
) {
  vi.mocked(spaceUserApi.list).mockResolvedValue(members)
  const wrapper = mount(SpaceMembersTab, {
    props: { spaceId: 's01', permissions }
  })
  await flushPromises()
  return wrapper
}

async function searchTeam(wrapper: Awaited<ReturnType<typeof mountTab>>): Promise<void> {
  await wrapper.get('[data-test="member-search"]').setValue('team')
  await wrapper.get('[data-test="member-search-form"]').trigger('submit')
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(spaceUserApi.list).mockResolvedValue([adminMember, editorMember])
  vi.mocked(spaceUserApi.add).mockResolvedValue('sm01')
  vi.mocked(spaceUserApi.edit).mockResolvedValue(true)
  vi.mocked(spaceUserApi.remove).mockResolvedValue(true)
  vi.mocked(userApi.search).mockResolvedValue([teamUser])
})

describe('SpaceMembersTab', () => {
  it('lists the space members with account, role and join time', async () => {
    const wrapper = await mountTab()

    expect(spaceUserApi.list).toHaveBeenCalledWith('s01')
    expect(wrapper.findAll('[data-test="member-row"]')).toHaveLength(2)
    expect(wrapper.text()).toContain('demo')
    expect(wrapper.text()).toContain('team')
    expect(wrapper.text()).toContain('管理员')
    expect(wrapper.text()).toContain('编辑者')
    expect(wrapper.text()).toContain('2026-01-02')
  })

  it('searches users by account', async () => {
    const wrapper = await mountTab()

    await searchTeam(wrapper)

    expect(userApi.search).toHaveBeenCalledWith('team')
    expect(wrapper.findAll('[data-test="member-search-result"]')).toHaveLength(1)
    expect(wrapper.get('[data-test="member-search-results"]').text()).toContain('team')
  })

  it('adds the selected user with the chosen role and reloads the list', async () => {
    const wrapper = await mountTab()

    await searchTeam(wrapper)
    await wrapper.get('[data-test="member-search-result"]').trigger('click')
    await wrapper.get('[data-test="member-add-role"]').setValue('editor')
    await wrapper.get('[data-test="member-add"]').trigger('click')
    await flushPromises()

    expect(spaceUserApi.add).toHaveBeenCalledWith({
      spaceId: 's01',
      userId: 'u02',
      spaceRole: 'editor'
    })
    expect(spaceUserApi.list).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-test="member-search-results"]').exists()).toBe(false)
  })

  it('changes a member role through the row select', async () => {
    const wrapper = await mountTab()

    const rows = wrapper.findAll('[data-test="member-row"]')
    await rows[1].get('[data-test="member-role"]').setValue('admin')
    await flushPromises()

    expect(spaceUserApi.edit).toHaveBeenCalledWith({ id: 'sm02', spaceRole: 'admin' })
    expect(spaceUserApi.list).toHaveBeenCalledTimes(2)
  })

  it('asks for confirmation before removing a member', async () => {
    const wrapper = await mountTab()

    const rows = wrapper.findAll('[data-test="member-row"]')
    await rows[1].get('[data-test="member-remove"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="dialog"]').text()).toContain('移除成员')
    expect(wrapper.get('[role="dialog"]').text()).toContain('team')
    expect(spaceUserApi.remove).not.toHaveBeenCalled()

    await wrapper.get('[data-test="confirm"]').trigger('click')
    await flushPromises()

    expect(spaceUserApi.remove).toHaveBeenCalledWith('sm02')
    expect(spaceUserApi.list).toHaveBeenCalledTimes(2)
  })

  it('disables row actions and explains why the only admin is protected', async () => {
    const wrapper = await mountTab(['spaceUser:manage'], [adminMember])

    expect(wrapper.get('[data-test="member-role"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-test="member-remove"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-test="member-last-admin"]').text()).toContain('至少保留一位管理员')
  })

  it('renders nothing and skips loading without spaceUser:manage', async () => {
    const wrapper = await mountTab([])

    expect(wrapper.find('[data-test="space-members"]').exists()).toBe(false)
    expect(spaceUserApi.list).not.toHaveBeenCalled()
  })

  it('shows an empty state when the space has no members', async () => {
    const wrapper = await mountTab(['spaceUser:manage'], [])

    expect(wrapper.get('[data-test="space-members-empty"]').text()).toContain('还没有成员')
  })

  it('surfaces a load error and recovers on retry', async () => {
    vi.mocked(spaceUserApi.list).mockRejectedValueOnce(new Error('成员加载失败'))
    const wrapper = await mountTab()

    expect(wrapper.get('[data-test="space-members-error"]').text()).toContain('成员加载失败')

    await wrapper.get('[data-test="space-members-error"] button').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-test="member-row"]')).toHaveLength(2)
  })
})
