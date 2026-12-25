<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { curationApi } from '@/api/curation'
import { ApiError } from '@/api/client'
import { logApi } from '@/api/logs'
import { pictureApi } from '@/api/pictures'
import { spaceApi } from '@/api/spaces'
import { transferApi } from '@/api/transfers'
import type { LogAddRequest, PictureTransferVO, PictureVO, SpaceVO } from '@/api/types'
import AppCover from '@/components/base/AppCover.vue'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import PictureMeta from '@/components/business/PictureMeta.vue'
import TransferDialog from '@/components/business/TransferDialog.vue'
import { useUserStore } from '@/stores/user'
import { downloadPicture, sharePicture } from '@/utils/download'
import { listPictureTargets } from '@/utils/pictureTargets'
import {
  clearTransferRecord,
  readTransferRecord,
  saveTransferRecord,
  transferExecutionText,
  transferStatusText
} from '@/utils/transferStatus'

type ActionKind = 'download' | 'share' | 'collect'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const picture = ref<PictureVO | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const notFound = ref(false)
const actionPending = ref<ActionKind | null>(null)
const actionMessage = ref('')
const imageKey = ref(0)
const collectOpen = ref(false)
const collectLoading = ref(false)
const collectLoadError = ref('')
const collectSpaces = ref<SpaceVO[]>([])
const collectSpaceId = ref('')
const transferOpen = ref(false)
const transferRecordId = ref<string | null>(null)
const transferReviewStatus = ref<number | null>(null)
const transferExecutionStatus = ref<number | null>(null)
const spaceType = ref<number | undefined>(undefined)

let requestId = 0

/**
 * 权限标记先计算好，P0 只展示下载/分享；P1/P2 再据此渲染编辑、删除、流转入口。
 */
const actionPermissions = computed(() => {
  const permissions = picture.value?.permissionList ?? []
  return {
    canEdit: permissions.includes('picture:edit'),
    canDelete: permissions.includes('picture:delete'),
    canTransfer: permissions.includes('picture:transfer')
  }
})

defineExpose({ actionPermissions })

/**
 * 协作入口：需要编辑权限；公共图片直接允许，空间图片只允许团队空间（spaceType = 1），
 * 私有空间即使本人可编辑也不提供实时协作。
 */
const canCollaborate = computed(() => {
  if (!picture.value || !actionPermissions.value.canEdit) return false
  if (!picture.value.spaceId) return true
  return spaceType.value === 1
})

async function openCollect() {
  const userId = userStore.user?.id
  if (!userId) {
    await router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  const current = requestId
  collectOpen.value = true
  collectLoading.value = true
  collectLoadError.value = ''
  collectSpaces.value = []
  collectSpaceId.value = ''
  actionMessage.value = ''
  try {
    const spaces = await listPictureTargets(userId)
    if (current !== requestId || !collectOpen.value) return
    collectSpaces.value = spaces
  } catch (cause) {
    if (current === requestId && collectOpen.value) {
      collectLoadError.value = cause instanceof Error ? cause.message : '空间加载失败，请重试'
    }
  } finally {
    if (current === requestId) collectLoading.value = false
  }
}

async function collectPicture() {
  const detail = picture.value
  const space = collectSpaces.value.find(({ id }) => id === collectSpaceId.value)
  if (!detail || detail.spaceId || !space || actionPending.value) return
  const current = requestId
  actionPending.value = 'collect'
  actionMessage.value = ''
  try {
    await curationApi.collect(detail.id, space.id)
    if (current !== requestId) return
    collectOpen.value = false
    actionMessage.value = `已添加到「${space.spaceName}」`
  } catch (cause) {
    if (current === requestId) {
      actionMessage.value = cause instanceof Error ? cause.message : '添加失败，请重试'
    }
  } finally {
    if (current === requestId) actionPending.value = null
  }
}

const downloadName = computed(() => {
  const detail = picture.value
  if (!detail) return 'picture.jpg'
  const base = (detail.name || detail.id).replace(/[\\/:*?"<>|]/g, '-').trim() || 'picture'
  return `${base}.${resolveExtension(detail)}`
})

/** 主图按素材自身比例展示；尺寸缺失时退回 16:10 的常见横图比例。 */
const heroRatio = computed(() => {
  const width = picture.value?.picWidth
  const height = picture.value?.picHeight
  if (width && height && width > 0 && height > 0) return `${width} / ${height}`
  return '16 / 10'
})

function resolveExtension(detail: PictureVO): string {
  if (detail.picFormat) return detail.picFormat.replace(/^\./, '').toLowerCase()
  const match = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(detail.url)
  return match?.[1]?.toLowerCase() ?? 'jpg'
}

function buildLogPayload(detail: PictureVO): LogAddRequest {
  const payload: LogAddRequest = {
    targetType: 'picture',
    targetId: detail.id,
    targetName: detail.name
  }
  if (detail.spaceId) payload.spaceId = detail.spaceId
  return payload
}

/** 埋点失败只丢失统计，不影响已经完成的下载/分享。 */
function sendLog(request: (payload: LogAddRequest) => Promise<boolean>, payload: LogAddRequest): void {
  void request(payload).catch(() => {})
}

/** 空间图片需要知道空间类型：只有团队空间（spaceType = 1）才显示协作入口。 */
async function loadSpaceType(spaceId: string, current: number): Promise<void> {
  try {
    const detail = await spaceApi.getVO(spaceId)
    if (current !== requestId) return
    spaceType.value = detail.spaceType
  } catch {
    if (current !== requestId) return
    // 空间不可读时保守地隐藏协作入口，不影响详情页其他能力。
    spaceType.value = undefined
  }
}

async function load(transfer?: PictureTransferVO): Promise<void> {
  const current = ++requestId
  const rawId = route.params.id
  const id = Array.isArray(rawId) ? (rawId[0] ?? '') : (rawId ?? '')

  loading.value = true
  error.value = null
  notFound.value = false
  actionMessage.value = ''
  transferOpen.value = false
  collectOpen.value = false
  collectLoading.value = false
  if (actionPending.value === 'collect') actionPending.value = null
  resetTransferStatus()
  spaceType.value = undefined
  picture.value = null

  try {
    const detail = await pictureApi.getVO(id)
    if (current !== requestId) return
    picture.value = detail
    if (detail.spaceId) loadSpaceType(detail.spaceId, current)
    if (transfer?.pictureId === detail.id) showTransferStatus(transfer)
    else await loadTransferStatus(detail.id, current)
  } catch (cause) {
    if (current !== requestId) return
    if (cause instanceof ApiError && (cause.code === 40400 || cause.status === 404)) {
      notFound.value = true
    } else {
      error.value =
        cause instanceof Error && cause.message ? cause.message : '加载失败，请稍后重试'
    }
  } finally {
    if (current === requestId) loading.value = false
  }
}

function retry(): void {
  void load()
}

function resetTransferStatus(): void {
  transferRecordId.value = null
  transferReviewStatus.value = null
  transferExecutionStatus.value = null
}

function showTransferStatus(record: PictureTransferVO): void {
  transferRecordId.value = record.id
  transferReviewStatus.value = record.reviewStatus
  transferExecutionStatus.value = record.status
}

/** 本地记录只存 ID；挂载时回查最新审核状态，记录已被清理时同步清除。 */
async function loadTransferStatus(pictureId: string, current: number): Promise<void> {
  const storedId = readTransferRecord(pictureId)
  if (!storedId) return
  transferRecordId.value = storedId
  try {
    const record = await transferApi.getVO(storedId)
    if (current !== requestId) return
    showTransferStatus(record)
  } catch (cause) {
    if (current !== requestId) return
    if (cause instanceof ApiError && (cause.code === 40400 || cause.status === 404)) {
      clearTransferRecord(pictureId)
      resetTransferStatus()
    }
  }
}

function handleTransferSubmitted(transferId: string, record?: PictureTransferVO): void {
  const detail = picture.value
  if (!detail) return
  saveTransferRecord(detail.id, transferId)
  transferOpen.value = false
  // 已移动时重新读取所属空间和用户在该空间的权限。
  if (!record || record.status === 1) void load(record)
  else showTransferStatus(record)
}

function retryImage(): void {
  imageKey.value += 1
}

async function handleDownload(): Promise<void> {
  const detail = picture.value
  if (!detail || actionPending.value) return
  actionPending.value = 'download'
  actionMessage.value = ''

  try {
    const result = await downloadPicture(detail.url, downloadName.value)
    actionMessage.value = result === 'downloaded' ? '原图下载已开始' : '已在新窗口打开原图'
    sendLog(logApi.download, buildLogPayload(detail))
  } catch {
    actionMessage.value = '下载未完成，请稍后再试'
  } finally {
    actionPending.value = null
  }
}

async function handleShare(): Promise<void> {
  const detail = picture.value
  if (!detail || actionPending.value) return
  actionPending.value = 'share'
  actionMessage.value = ''

  try {
    const result = await sharePicture(detail)
    actionMessage.value = result === 'shared' ? '已调起分享面板' : '详情链接已复制'
    sendLog(logApi.share, buildLogPayload(detail))
  } catch {
    actionMessage.value = '分享未完成，请稍后再试'
  } finally {
    actionPending.value = null
  }
}

watch(
  () => route.params.id,
  () => {
    void load()
  },
  { immediate: true }
)
</script>

<template>
  <div class="detail">
    <header class="detail__head">
      <p class="eyebrow">
        PUBLIC ARCHIVE / PICTURE
      </p>
      <RouterLink
        class="detail__back"
        to="/gallery"
      >
        ← 返回图库
      </RouterLink>
    </header>

    <AppSkeleton
      v-if="loading"
      variant="list"
      :rows="6"
    />

    <div
      v-else-if="notFound"
      class="detail__state"
      data-test="detail-not-found"
    >
      <AppEmpty
        title="图片不存在"
        description="这张图片可能已被删除，或链接不正确。"
      >
        <template #action>
          <div class="detail__state-actions">
            <button
              type="button"
              class="detail__back"
              data-test="detail-retry"
              @click="retry"
            >
              重试
            </button>
            <RouterLink
              class="detail__back"
              to="/gallery"
              data-test="back-to-gallery"
            >
              返回图库
            </RouterLink>
          </div>
        </template>
      </AppEmpty>
    </div>

    <div
      v-else-if="error || !picture"
      class="detail__state"
      data-test="detail-error"
    >
      <AppError
        :message="error ?? '加载失败，请稍后重试'"
        @retry="retry"
      />
      <RouterLink
        class="detail__back"
        to="/gallery"
        data-test="back-to-gallery"
      >
        返回图库
      </RouterLink>
    </div>

    <article
      v-else
      class="detail__body"
    >
      <figure class="detail__media">
        <AppCover
          :key="imageKey"
          :src="picture.url"
          :alt="picture.name"
          :ratio="heroRatio"
        >
          <template #fallback>
            <div
              class="detail__media-fallback"
              data-test="media-fallback"
            >
              <p class="detail__media-name">
                {{ picture.name }}
              </p>
              <p class="detail__media-note">
                图片加载失败
              </p>
              <button
                type="button"
                class="detail__media-retry"
                @click="retryImage"
              >
                重新加载
              </button>
            </div>
          </template>
        </AppCover>
      </figure>

      <div class="detail__info">
        <p class="eyebrow">
          PICTURE / {{ picture.id }}
        </p>
        <h1 class="detail__name display">
          {{ picture.name }}
        </h1>
        <p
          v-if="picture.introduction"
          class="detail__intro"
        >
          {{ picture.introduction }}
        </p>

        <div class="detail__actions">
          <button
            type="button"
            class="detail__action detail__action--primary"
            data-test="action-download"
            :disabled="actionPending !== null"
            :aria-busy="actionPending === 'download'"
            @click="handleDownload"
          >
            {{ actionPending === 'download' ? '准备下载…' : '下载原图' }}
          </button>
          <button
            v-if="!picture.spaceId"
            type="button"
            class="detail__action"
            data-test="action-collect"
            aria-controls="collect-space-form"
            :aria-expanded="collectOpen"
            :disabled="actionPending !== null || collectOpen || collectLoading"
            @click="openCollect"
          >
            加入空间
          </button>
          <button
            type="button"
            class="detail__action"
            data-test="action-share"
            :disabled="actionPending !== null"
            :aria-busy="actionPending === 'share'"
            @click="handleShare"
          >
            {{ actionPending === 'share' ? '准备分享…' : '分享' }}
          </button>
          <button
            v-if="actionPermissions.canTransfer"
            type="button"
            class="detail__action"
            data-test="action-transfer"
            :disabled="actionPending !== null"
            @click="transferOpen = true"
          >
            发起流转
          </button>
          <RouterLink
            v-if="canCollaborate"
            class="detail__action"
            data-test="action-collab"
            :to="{ name: 'collab-room', params: { id: picture.id } }"
          >
            协作预览
          </RouterLink>
        </div>

        <form
          v-if="collectOpen"
          id="collect-space-form"
          class="detail__collect"
          @submit.prevent="collectPicture"
        >
          <p
            v-if="collectLoading"
            role="status"
          >
            正在加载可用空间…
          </p>
          <p
            v-else-if="collectLoadError"
            role="alert"
          >
            {{ collectLoadError }}
          </p>
          <p
            v-else-if="!collectSpaces.length"
            role="status"
          >
            请先创建个人空间，或加入有上传权限的团队。
          </p>
          <label
            v-else
            class="detail__collect-field"
          >
            选择目标空间（保留公共原图）
            <select
              v-model="collectSpaceId"
              :disabled="actionPending === 'collect'"
              required
            >
              <option
                value=""
                disabled
              >请选择</option>
              <option
                v-for="space in collectSpaces"
                :key="space.id"
                :value="space.id"
              >
                {{ space.spaceType === 1 ? '团队' : '个人' }} · {{ space.spaceName }}
              </option>
            </select>
          </label>
          <div class="detail__actions">
            <button
              v-if="collectLoadError"
              class="detail__action"
              type="button"
              @click="openCollect"
            >
              重试
            </button>
            <button
              v-if="collectSpaces.length"
              class="detail__action detail__action--primary"
              data-test="collect-submit"
              type="submit"
              :disabled="!collectSpaceId || actionPending !== null"
            >
              {{ actionPending === 'collect' ? '正在添加…' : '确认添加' }}
            </button>
            <button
              class="detail__action"
              type="button"
              :disabled="actionPending === 'collect'"
              @click="collectOpen = false"
            >
              取消
            </button>
          </div>
        </form>

        <p
          v-if="actionMessage"
          class="detail__status"
          role="status"
          data-test="action-status"
        >
          {{ actionMessage }}
        </p>

        <p
          v-if="transferRecordId"
          class="detail__status detail__status--transfer"
          role="status"
          data-test="transfer-status"
        >
          <template v-if="transferReviewStatus === null">
            流转状态暂不可用
          </template>
          <template v-else>
            流转状态：{{ transferStatusText(transferReviewStatus) }} ·
            {{ transferExecutionText(transferExecutionStatus ?? 0) }}
          </template> ·
          记录 ID：{{ transferRecordId }}
        </p>

        <PictureMeta :picture="picture" />
      </div>
    </article>

    <TransferDialog
      v-if="picture"
      :open="transferOpen"
      :picture="picture"
      @close="transferOpen = false"
      @submitted="handleTransferSubmitted"
    />
  </div>
</template>

<style scoped lang="scss">
.detail {
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
}

.detail__head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--ash);
}

.detail__back {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--haze);
  background: transparent;
  border: none;
  transition: color 0.2s ease;
}

.detail__back:hover {
  color: var(--volt);
}

.detail__body {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(300px, 1fr);
  gap: clamp(24px, 4vw, 56px);
  align-items: start;
}

.detail__media {
  margin: 0;
}

.detail__media :deep(.app-cover) {
  border: 1px solid var(--ash);
}

/* 详情主图完整展示素材，不裁切缩略图。 */
.detail__media :deep(.app-cover__image) {
  object-fit: contain;
  background: var(--night);
}

.detail__media-fallback {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: center;
}

.detail__media-name {
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--bone);
}

.detail__media-note {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--haze);
}

.detail__media-retry {
  margin-top: 8px;
  padding: 8px 16px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--dusk);
  background: transparent;
  border: 1px solid var(--dusk);
  border-radius: var(--radius-pill);
}

.detail__media-retry:hover {
  color: var(--night);
  background: var(--dusk);
}

.detail__info {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.detail__name {
  font-size: clamp(34px, 4.4vw, 62px);
  overflow-wrap: anywhere;
}

.detail__intro {
  max-width: 56ch;
  font-size: 14px;
  line-height: 1.8;
  color: var(--haze);
}

.detail__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding: 4px 0;
}

.detail__action {
  padding: 11px 22px;
  font-family: var(--font-mono);
  font-size: 11px;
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

.detail__action:hover:not(:disabled) {
  border-color: var(--dusk);
}

.detail__action--primary {
  color: var(--night);
  background: var(--volt);
  border-color: var(--volt);
}

.detail__action--primary:hover:not(:disabled) {
  background: var(--bone);
  border-color: var(--bone);
}

.detail__action:disabled {
  cursor: wait;
  opacity: 0.6;
}

.detail__collect {
  display: grid;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--ash);
}

.detail__collect-field {
  display: grid;
  gap: 8px;

  select {
    min-width: 0;
    padding: 10px;
    background: var(--night);
    color: var(--bone);
    border: 1px solid var(--ash);
  }
}

.detail__status {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--dusk);
}

.detail__status.detail__status--transfer {
  color: var(--volt);
}

.detail__state {
  display: flex;
  flex-direction: column;
  gap: 16px;
  align-items: flex-start;
}

.detail__state-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: center;
}

@media (max-width: 900px) {
  .detail__body {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
