<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ApiError } from '@/api/client'
import { pictureApi } from '@/api/pictures'
import { spaceApi } from '@/api/spaces'
import type { CollabServerMessage, EditAction, PictureVO, SpaceVO } from '@/api/types'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import {
  COLLAB_SOCKET_FACTORY_KEY,
  type CollabSocketFactory
} from '@/collab/socket'
import { useCollabRoom } from '@/composables/useCollabRoom'
import { useUserStore } from '@/stores/user'
import { collabAvailability } from '@/utils/collab'

type AccessState = 'loading' | 'forbidden' | 'not-found' | 'unavailable' | 'ready'

const route = useRoute()
const store = useUserStore()
const injectedFactory = inject<CollabSocketFactory | null>(COLLAB_SOCKET_FACTORY_KEY, null)

const pictureId = computed(() => {
  const raw = route.params.id
  return Array.isArray(raw) ? (raw[0] ?? '') : (raw ?? '')
})

const picture = ref<PictureVO | null>(null)
const space = ref<SpaceVO | null>(null)
const access = ref<AccessState>('loading')
const accessMessage = ref('')
const requestId = ref(0)

const {
  status,
  connectionState,
  canEdit,
  editorName,
  lockExpired,
  messages,
  view,
  enterEdit,
  exitEdit,
  sendAction,
  reconnect,
  disconnect
} = useCollabRoom({
  pictureId,
  autoConnect: false,
  currentUserId: store.user?.id,
  ...(injectedFactory ? { socketFactory: injectedFactory } : {})
})

const connectionText = computed(() => {
  switch (connectionState.value) {
    case 'connecting':
      return '正在连接协作房间…'
    case 'connected':
      return '已连接 · 实时预览'
    case 'reconnecting':
      return '连接已断开，可重新连接'
    default:
      return '尚未连接'
  }
})

const editorText = computed(() => {
  if (canEdit.value) return '你正在编辑，其他成员为只读'
  if (editorName.value) return `${editorName.value} 正在编辑`
  if (lockExpired.value) return '有人正在编辑（身份未知），你当前为只读'
  if (connectionState.value === 'connected') return '当前为只读模式，点击「进入编辑」申请编辑权'
  return '连接建立后可申请编辑权'
})

const participantNames = computed(() => {
  const names = new Set<string>()
  if (store.user?.userName) names.add(store.user.userName)
  if (editorName.value) names.add(editorName.value)
  for (const message of messages.value) {
    if (message.user?.userName) names.add(message.user.userName)
  }
  return [...names]
})

const ACTIVITY_LABELS: Record<string, string> = {
  ENTER_EDIT: '进入编辑',
  EXIT_EDIT: '退出编辑',
  ZOOM_IN: '放大预览',
  ZOOM_OUT: '缩小预览',
  ROTATE_LEFT: '向左旋转',
  ROTATE_RIGHT: '向右旋转'
}

function describeMessage(message: CollabServerMessage): string {
  if (message.message) return message.message
  if (message.type === 'EDIT_ACTION' && message.editAction) {
    return message.editAction ? ACTIVITY_LABELS[message.editAction] : '更新预览'
  }
  return ACTIVITY_LABELS[message.type] ?? message.type
}

const activity = computed(() =>
  messages.value.map((message, index) => ({
    key: `${index}-${message.type}`,
    text: describeMessage(message),
    user: message.user?.userName ?? ''
  }))
)

const previewStyle = computed(() => ({
  transform: `scale(${view.value.scale}) rotate(${view.value.rotation}deg)`
}))

const ACTIONS: Array<{ action: EditAction; label: string; test: string }> = [
  { action: 'ZOOM_IN', label: '放大', test: 'collab-zoom-in' },
  { action: 'ZOOM_OUT', label: '缩小', test: 'collab-zoom-out' },
  { action: 'ROTATE_LEFT', label: '左旋 90°', test: 'collab-rotate-left' },
  { action: 'ROTATE_RIGHT', label: '右旋 90°', test: 'collab-rotate-right' }
]

function messageOf(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function isNotFound(cause: unknown): boolean {
  return cause instanceof ApiError && (cause.code === 40400 || cause.status === 404)
}

function isForbidden(cause: unknown): boolean {
  return (
    cause instanceof ApiError &&
    (cause.code === 40300 || cause.status === 403 || cause.code === 40100 || cause.status === 401)
  )
}

async function load(): Promise<void> {
  const id = pictureId.value
  const request = ++requestId.value
  access.value = 'loading'
  accessMessage.value = ''
  picture.value = null
  space.value = null

  if (!id) {
    access.value = 'not-found'
    accessMessage.value = '协作房间地址不完整。'
    return
  }

  try {
    const detail = await pictureApi.getVO(id)
    if (request !== requestId.value) return
    picture.value = detail

    let spaceType: number | undefined
    if (detail.spaceId) {
      try {
        const detailSpace = await spaceApi.getVO(detail.spaceId)
        if (request !== requestId.value) return
        space.value = detailSpace
        spaceType = detailSpace.spaceType
      } catch (cause) {
        if (request !== requestId.value) return
        access.value = 'forbidden'
        accessMessage.value = isForbidden(cause)
          ? '你无权访问图片所在的空间，不能进入协作房间。'
          : '无法读取图片所在空间，暂时不能进入协作房间。'
        return
      }
    }

    const canEditPicture = detail.permissionList?.includes('picture:edit') ?? false
    const availability = collabAvailability({
      loggedIn: store.isLoggedIn,
      canEdit: canEditPicture,
      spaceType
    })

    if (availability === 'need-login') {
      access.value = 'forbidden'
      accessMessage.value = '请先登录后再进入协作房间。'
      return
    }
    if (availability === 'no-permission') {
      access.value = 'forbidden'
      accessMessage.value = '你还没有图片编辑权限，不能进入协作房间。'
      return
    }
    if (availability === 'private-space') {
      access.value = 'forbidden'
      accessMessage.value = '私有空间不提供协作预览，请使用团队空间图片。'
      return
    }

    access.value = 'ready'
    reconnect()
    if (status.value === 'unavailable') {
      access.value = 'unavailable'
      accessMessage.value = '当前环境无法建立 WebSocket 连接，请检查网络后重试。'
    }
  } catch (cause) {
    if (request !== requestId.value) return
    if (isNotFound(cause)) {
      access.value = 'not-found'
      accessMessage.value = '这张图片可能已被删除，或链接不正确。'
    } else if (isForbidden(cause)) {
      access.value = 'forbidden'
      accessMessage.value = '你无权访问这张图片，不能进入协作房间。'
    } else {
      access.value = 'unavailable'
      accessMessage.value = messageOf(cause, '协作房间加载失败，请稍后重试。')
    }
  }
}

function retry(): void {
  void load()
}

watch(status, (value) => {
  if (value === 'not-found') {
    access.value = 'not-found'
    accessMessage.value = '图片不存在，协作房间已关闭。'
  } else if (value === 'unavailable') {
    access.value = 'unavailable'
    accessMessage.value = '当前环境无法建立 WebSocket 连接，请检查网络后重试。'
  }
})

watch(pictureId, () => {
  void load()
}, { immediate: true })

onBeforeUnmount(() => {
  requestId.value += 1
  disconnect()
})
</script>

<template>
  <section class="collab">
    <header class="collab__head">
      <div>
        <p class="eyebrow">
          COLLABORATIVE PREVIEW / PICTURE
        </p>
        <h1 class="collab__title display">
          协作房间
        </h1>
      </div>
      <RouterLink
        class="collab__back"
        data-test="collab-back-detail"
        :to="{ name: 'picture', params: { id: pictureId } }"
      >
        ← 返回图片详情
      </RouterLink>
    </header>

    <AppSkeleton
      v-if="access === 'loading'"
      variant="list"
      :rows="5"
    />

    <div
      v-else-if="access === 'forbidden'"
      class="collab__state"
      data-test="collab-forbidden"
    >
      <AppEmpty
        title="无法进入协作房间"
        :description="accessMessage"
      />
    </div>

    <div
      v-else-if="access === 'not-found'"
      class="collab__state"
      data-test="collab-not-found"
    >
      <AppEmpty
        title="图片不存在"
        :description="accessMessage"
      />
    </div>

    <div
      v-else-if="access === 'unavailable'"
      class="collab__state"
      data-test="collab-unavailable"
    >
      <AppEmpty
        title="实时协作不可用"
        :description="accessMessage"
      >
        <template #action>
          <button
            type="button"
            class="collab__button"
            data-test="collab-retry"
            @click="retry"
          >
            重新加载
          </button>
        </template>
      </AppEmpty>
    </div>

    <template v-else-if="picture">
      <div class="collab__toolbar">
        <p
          class="collab__connection"
          :class="{ 'collab__connection--live': connectionState === 'connected' }"
          data-test="collab-connection"
        >
          {{ connectionText }}
        </p>
        <div class="collab__toolbar-actions">
          <button
            v-if="connectionState === 'reconnecting' || connectionState === 'disconnected'"
            type="button"
            class="collab__button"
            data-test="collab-reconnect"
            @click="reconnect"
          >
            重新连接
          </button>
          <button
            v-if="!canEdit"
            type="button"
            class="collab__button collab__button--primary"
            data-test="collab-enter-edit"
            :disabled="connectionState !== 'connected'"
            @click="enterEdit"
          >
            进入编辑
          </button>
          <button
            v-else
            type="button"
            class="collab__button"
            data-test="collab-exit-edit"
            @click="exitEdit"
          >
            退出编辑
          </button>
        </div>
      </div>

      <div class="collab__body">
        <div class="collab__stage">
          <div class="collab__canvas">
            <img
              class="collab__image"
              data-test="collab-preview"
              :src="picture.url"
              :alt="picture.name"
              :style="previewStyle"
            >
          </div>

          <div class="collab__actions">
            <button
              v-for="item in ACTIONS"
              :key="item.action"
              type="button"
              class="collab__action"
              :data-test="item.test"
              :disabled="!canEdit"
              @click="sendAction(item.action)"
            >
              {{ item.label }}
            </button>
          </div>

          <p
            class="collab__note"
            data-test="collab-note"
          >
            缩放与旋转仅实时预览，不会保存到图片；离开房间后原图保持不变。
          </p>
        </div>

        <aside class="collab__panels">
          <section class="collab__panel">
            <h2 class="collab__panel-title">
              参与者
            </h2>
            <ul
              class="collab__participants"
              data-test="collab-participants"
            >
              <li
                v-for="name in participantNames"
                :key="name"
              >
                {{ name }}
              </li>
            </ul>
          </section>

          <section class="collab__panel">
            <h2 class="collab__panel-title">
              编辑状态
            </h2>
            <p
              class="collab__editor"
              data-test="collab-editor"
            >
              {{ editorText }}
            </p>
            <p
              v-if="!canEdit"
              class="collab__readonly"
              data-test="collab-readonly"
            >
              只读模式
            </p>
          </section>

          <section class="collab__panel">
            <h2 class="collab__panel-title">
              活动
            </h2>
            <ul
              class="collab__activity"
              data-test="collab-activity"
            >
              <li
                v-for="item in activity"
                :key="item.key"
              >
                <span v-if="item.user">{{ item.user }} · </span>{{ item.text }}
              </li>
              <li
                v-if="activity.length === 0"
                class="collab__activity-empty"
              >
                暂无活动
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </template>
  </section>
</template>

<style scoped lang="scss">
.collab {
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
}

.collab__head {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: flex-end;
  justify-content: space-between;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--ash);
}

.collab__title {
  font-size: clamp(30px, 4vw, 54px);
}

.collab__back {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--haze);
  transition: color 0.2s ease;
}

.collab__back:hover {
  color: var(--volt);
}

.collab__state {
  padding: 24px 0;
}

.collab__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.collab__toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.collab__connection {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--haze);
}

.collab__connection--live {
  color: var(--volt);
}

.collab__button {
  padding: 9px 18px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--bone);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.collab__button:hover:not(:disabled) {
  border-color: var(--dusk);
}

.collab__button--primary {
  color: var(--night);
  background: var(--volt);
  border-color: var(--volt);
}

.collab__button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.collab__body {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(260px, 1fr);
  gap: clamp(20px, 3vw, 44px);
  align-items: start;
}

.collab__stage {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.collab__canvas {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 360px;
  overflow: hidden;
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 4px;
}

.collab__image {
  max-width: 100%;
  max-height: 68vh;
  object-fit: contain;
  transform-origin: center;
  transition: transform 0.25s ease;
}

.collab__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.collab__action {
  flex: 1 1 110px;
  padding: 10px 14px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--bone);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.collab__action:hover:not(:disabled) {
  border-color: var(--dusk);
  color: var(--dusk);
}

.collab__action:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.collab__note {
  padding: 12px 16px;
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.7;
  letter-spacing: 0.08em;
  color: var(--dusk);
  background: rgb(200 255 46 / 6%);
  border-left: 2px solid var(--volt);
}

.collab__panels {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.collab__panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  background: rgb(236 230 220 / 3%);
  border: 1px solid var(--ash);
  border-radius: 4px;
}

.collab__panel-title {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--haze);
}

.collab__participants,
.collab__activity {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--bone);
}

.collab__activity {
  max-height: 220px;
  overflow-y: auto;
}

.collab__activity-empty {
  color: var(--haze);
}

.collab__editor {
  font-size: 13px;
  line-height: 1.7;
  color: var(--bone);
}

.collab__readonly {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--haze);
}

@media (max-width: 900px) {
  .collab__body {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
