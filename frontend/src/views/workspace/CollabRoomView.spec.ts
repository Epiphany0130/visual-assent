import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import { pictureApi } from '@/api/pictures'
import { spaceApi } from '@/api/spaces'
import type { PictureVO, SpaceVO } from '@/api/types'
import { COLLAB_SOCKET_FACTORY_KEY } from '@/collab/socket'
import { useUserStore } from '@/stores/user'
import CollabRoomView from './CollabRoomView.vue'

vi.mock('@/api/pictures', () => ({
  pictureApi: { getVO: vi.fn() }
}))

vi.mock('@/api/spaces', () => ({
  spaceApi: { getVO: vi.fn() }
}))

class FakeSocket {
  static instances: FakeSocket[] = []

  sent: string[] = []
  closed = false
  onopen: ((event: Event) => void) | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null
  onerror: ((event: Event) => void) | null = null

  constructor(public pictureId: string) {
    FakeSocket.instances.push(this)
  }

  send(data: string): void {
    this.sent.push(data)
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.onclose?.({} as CloseEvent)
  }

  open(): void {
    this.onopen?.({} as Event)
  }

  receive(message: unknown): void {
    this.onmessage?.({ data: JSON.stringify(message) } as MessageEvent)
  }
}

const editablePicture: PictureVO = {
  id: 'p01',
  url: '/mock/pictures/p01.jpg',
  name: '混凝土美术馆',
  permissionList: ['picture:view', 'picture:edit']
}

const privateSpace: SpaceVO = {
  id: 's01',
  spaceName: 'Demo 私人空间',
  spaceType: 0
}

function buildRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/p/:id/room',
        name: 'collab-room',
        component: CollabRoomView
      },
      {
        path: '/p/:id',
        name: 'picture',
        component: { template: '<div />' }
      }
    ]
  })
}

async function mountRoom(options: { id?: string; factory?: (id: string) => FakeSocket } = {}) {
  const router = buildRouter()
  await router.push(`/p/${options.id ?? 'p01'}/room`)

  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useUserStore(pinia)
  store.user = {
    id: 'u01',
    userAccount: 'demo',
    userName: 'Demo 创作者',
    userRole: 'user'
  }

  const factory = vi.fn(options.factory ?? ((pictureId: string) => new FakeSocket(pictureId)))
  const wrapper = mount(CollabRoomView, {
    global: {
      plugins: [router, pinia],
      provide: { [COLLAB_SOCKET_FACTORY_KEY]: factory }
    }
  })
  await flushPromises()
  return { wrapper, router, factory }
}

beforeEach(() => {
  FakeSocket.instances = []
  vi.mocked(pictureApi.getVO).mockReset()
  vi.mocked(spaceApi.getVO).mockReset()
  vi.mocked(pictureApi.getVO).mockResolvedValue(editablePicture)
  vi.mocked(spaceApi.getVO).mockResolvedValue(privateSpace)
})

describe('CollabRoomView', () => {
  it('enters an editable public picture room and previews actions with a persistent note', async () => {
    const { wrapper, factory } = await mountRoom()

    expect(factory).toHaveBeenCalledWith('p01')
    const socket = FakeSocket.instances[0]!
    socket.open()
    await flushPromises()

    expect(wrapper.find('[data-test="collab-preview"]').exists()).toBe(true)
    expect(wrapper.get('[data-test="collab-note"]').text()).toContain(
      '缩放与旋转仅实时预览，不会保存到图片'
    )
    expect(wrapper.get('[data-test="collab-zoom-in"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-test="collab-zoom-out"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-test="collab-enter-edit"]').trigger('click')
    expect(socket.sent).toContain(JSON.stringify({ type: 'ENTER_EDIT' }))

    socket.receive({
      type: 'ENTER_EDIT',
      user: { id: 'u01', userAccount: 'demo', userName: 'Demo 创作者' }
    })
    await flushPromises()

    expect(wrapper.get('[data-test="collab-zoom-in"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-test="collab-zoom-in"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-test="collab-preview"]').attributes('style')).toContain(
      'scale(1.25)'
    )
  })

  it('blocks a private-space picture without opening a socket', async () => {
    vi.mocked(pictureApi.getVO).mockResolvedValue({ ...editablePicture, spaceId: 's01' })

    const { wrapper, factory } = await mountRoom()

    expect(spaceApi.getVO).toHaveBeenCalledWith('s01')
    expect(factory).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="collab-forbidden"]').text()).toContain('私有空间')
    expect(wrapper.get('[data-test="collab-back-detail"]').attributes('href')).toBe('/p/p01')
  })

  it('blocks a picture without the edit permission', async () => {
    vi.mocked(pictureApi.getVO).mockResolvedValue({
      ...editablePicture,
      permissionList: ['picture:view']
    })

    const { wrapper, factory } = await mountRoom()

    expect(factory).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="collab-forbidden"]').text()).toContain('编辑权限')
  })

  it('shows a not-found state with a detail link for a missing picture', async () => {
    vi.mocked(pictureApi.getVO).mockRejectedValue(new ApiError(40400, '请求数据不存在'))

    const { wrapper, factory } = await mountRoom()

    expect(factory).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="collab-not-found"]').text()).toContain('图片不存在')
    expect(wrapper.get('[data-test="collab-back-detail"]').attributes('href')).toBe('/p/p01')
  })

  it('shows an unavailable state when the realtime socket cannot be created', async () => {
    const { wrapper } = await mountRoom({
      factory: () => {
        throw new Error('WebSocket unavailable')
      }
    })

    expect(wrapper.get('[data-test="collab-unavailable"]').text()).toContain('实时协作不可用')
  })

  it('disconnects the socket when the room unmounts', async () => {
    const { wrapper } = await mountRoom()
    const socket = FakeSocket.instances[0]!
    socket.open()
    await flushPromises()

    wrapper.unmount()

    expect(socket.closed).toBe(true)
  })
})
