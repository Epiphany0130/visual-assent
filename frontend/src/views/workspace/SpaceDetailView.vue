<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { spaceApi } from '@/api/spaces'
import type { SpaceVO } from '@/api/types'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import SpaceDetailHeader from '@/components/workspace/SpaceDetailHeader.vue'
import SpaceEditDialog from '@/components/workspace/SpaceEditDialog.vue'
import SpaceMembersTab from '@/components/workspace/SpaceMembersTab.vue'
import SpacePicturesTab from '@/components/workspace/SpacePicturesTab.vue'
import SpaceUploadTab from '@/components/workspace/SpaceUploadTab.vue'
import { useUserStore } from '@/stores/user'
import { hasPermission } from '@/utils/permission'

type TabKey = 'pictures' | 'upload' | 'members' | 'analysis'

interface TabDef {
  key: TabKey
  label: string
  permission: string
}

const TAB_DEFS: TabDef[] = [
  { key: 'pictures', label: '图片', permission: 'picture:view' },
  { key: 'upload', label: '上传', permission: 'picture:upload' },
  { key: 'members', label: '成员', permission: 'spaceUser:manage' },
  { key: 'analysis', label: '分析', permission: 'picture:view' }
]

/** ECharts 只在分析 tab 打开时才加载。 */
const SpaceAnalysisTab = defineAsyncComponent(
  () => import('@/components/workspace/SpaceAnalysisTab.vue')
)

const route = useRoute()
const router = useRouter()
const store = useUserStore()

const space = ref<SpaceVO | null>(null)
const activeTab = ref<TabKey>('pictures')
const loading = ref(false)
const error = ref<string | null>(null)
const picturesVersion = ref(0)
const uploadTabVisited = ref(false)
const editOpen = ref(false)
const deleteOpen = ref(false)
const deleting = ref(false)
const deleteError = ref('')

let requestId = 0

const spaceId = computed(() => String(route.params.id ?? ''))
const fromAdminSpaces = computed(() =>
  route.query?.from === 'admin-spaces' && store.user?.userRole === 'admin'
)
const spaceListRoute = computed(() => ({ name: fromAdminSpaces.value ? 'admin-spaces' : 'spaces' }))
const canViewPictures = computed(() => hasPermission(space.value?.permissionList, 'picture:view'))
const isOwnerOrAdmin = computed(() => {
  const ownerId = space.value?.userId
  return (
    (ownerId != null && ownerId === store.user?.id) ||
    hasPermission(space.value?.permissionList, 'spaceUser:manage')
  )
})
const visibleTabs = computed(() =>
  TAB_DEFS.filter((tab) => hasPermission(space.value?.permissionList, tab.permission))
)

watch(visibleTabs, (tabs) => {
  if (!tabs.some((tab) => tab.key === activeTab.value)) {
    activeTab.value = tabs[0]?.key ?? 'pictures'
  }
}, { immediate: true })

// 上传 tab 首次进入后保持挂载，切到其他 tab 再回来时未提交的命名草稿仍在。
watch(activeTab, (tab) => {
  if (tab === 'upload') uploadTabVisited.value = true
}, { immediate: true })

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

async function load(): Promise<void> {
  const id = spaceId.value
  if (!id) return
  const request = ++requestId
  loading.value = true
  error.value = null
  try {
    const detail = await spaceApi.getVO(id)
    if (request !== requestId) return
    space.value = detail
  } catch (cause) {
    if (request !== requestId) return
    error.value = toMessage(cause, '空间加载失败，请稍后重试')
  } finally {
    if (request === requestId) loading.value = false
  }
}

function handleChanged(): void {
  void load()
}

function openEdit(): void {
  deleteError.value = ''
  editOpen.value = true
}

/** 保存成功后关闭弹窗并重新拉取空间，让头部名称与描述立即更新。 */
function handleSaved(): void {
  editOpen.value = false
  void load()
}

function openDelete(): void {
  deleteError.value = ''
  deleteOpen.value = true
}

/** 删除会级联移除空间内所有图片，成功后回到空间列表。 */
async function confirmDelete(): Promise<void> {
  if (deleting.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await spaceApi.remove(spaceId.value)
    deleteOpen.value = false
    await router.push(spaceListRoute.value)
  } catch (cause) {
    deleteOpen.value = false
    deleteError.value = toMessage(cause, '删除空间失败，请稍后重试')
  } finally {
    deleting.value = false
  }
}

/** 上传成功后重新拉取空间额度，并让图片 tab 下次挂载时重新取数。 */
function handleUploaded(): void {
  picturesVersion.value += 1
  void load()
}

watch(spaceId, () => {
  space.value = null
  error.value = null
  editOpen.value = false
  deleteOpen.value = false
  deleteError.value = ''
  void load()
}, { immediate: true })

onBeforeUnmount(() => {
  requestId += 1
})
</script>

<template>
  <section class="space-detail">
    <RouterLink
      class="space-detail__back"
      :to="spaceListRoute"
    >
      ← {{ fromAdminSpaces ? '空间管理' : '我的空间' }}
    </RouterLink>

    <AppSkeleton
      v-if="loading && !space"
      variant="list"
    />
    <AppError
      v-else-if="error && !space"
      :message="error"
      @retry="load"
    />

    <template v-else-if="space">
      <SpaceDetailHeader :space="space" />

      <div
        v-if="isOwnerOrAdmin"
        class="space-detail__actions"
      >
        <button
          type="button"
          class="space-detail__action"
          data-test="space-edit"
          @click="openEdit"
        >
          编辑空间
        </button>
        <button
          type="button"
          class="space-detail__action space-detail__action--danger"
          data-test="space-delete"
          @click="openDelete"
        >
          删除空间
        </button>
      </div>

      <p
        v-if="deleteError"
        class="space-detail__delete-error"
        role="alert"
        data-test="space-delete-error"
      >
        {{ deleteError }}
      </p>

      <div
        v-if="!canViewPictures"
        data-test="space-pictures-forbidden"
      >
        <AppEmpty
          title="没有查看权限"
          description="你当前没有查看这个空间图片的权限，请联系空间管理员。"
        />
      </div>

      <template v-else>
        <div
          class="space-detail__tabs"
          role="tablist"
          aria-label="空间详情"
        >
          <button
            v-for="tab in visibleTabs"
            :id="`space-tab-${tab.key}`"
            :key="tab.key"
            type="button"
            role="tab"
            class="space-detail__tab"
            :class="{ 'space-detail__tab--active': activeTab === tab.key }"
            :aria-selected="activeTab === tab.key"
            :aria-controls="`space-panel-${tab.key}`"
            :data-test="`space-tab-${tab.key}`"
            @click="activeTab = tab.key"
          >
            {{ tab.label }}
          </button>
        </div>

        <div
          :id="`space-panel-${activeTab}`"
          class="space-detail__panel"
          role="tabpanel"
          :aria-labelledby="`space-tab-${activeTab}`"
        >
          <SpacePicturesTab
            v-if="activeTab === 'pictures'"
            :key="`${spaceId}-${picturesVersion}`"
            :space-id="spaceId"
            :permissions="space.permissionList"
            @changed="handleChanged"
          />
          <SpaceUploadTab
            v-if="uploadTabVisited"
            v-show="activeTab === 'upload'"
            :space="space"
            @uploaded="handleUploaded"
          />
          <SpaceMembersTab
            v-if="activeTab === 'members'"
            :space-id="spaceId"
            :permissions="space.permissionList"
          />
          <SpaceAnalysisTab
            v-if="activeTab === 'analysis'"
            :space-id="spaceId"
          />
        </div>
      </template>
    </template>

    <SpaceEditDialog
      v-if="space"
      :open="editOpen"
      :space="space"
      @close="editOpen = false"
      @saved="handleSaved"
    />
    <ConfirmDialog
      :open="deleteOpen"
      title="删除空间"
      content="空间内所有图片将一并删除，且不可恢复"
      confirm-text="删除"
      @cancel="deleteOpen = false"
      @confirm="confirmDelete"
    />
  </section>
</template>

<style scoped lang="scss">
.space-detail {
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
}

.space-detail__back {
  align-self: flex-start;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--haze);
}

.space-detail__back:hover {
  color: var(--bone);
}

.space-detail__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.space-detail__action {
  padding: 8px 16px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    border-color 0.2s ease;
}

.space-detail__action:hover {
  color: var(--bone);
  border-color: var(--haze);
}

.space-detail__action--danger:hover {
  color: var(--ember);
  border-color: color-mix(in srgb, var(--ember) 55%, transparent);
}

.space-detail__delete-error {
  font-size: 12px;
  line-height: 1.5;
  color: var(--dusk);
}

.space-detail__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--ash);
}

.space-detail__tab {
  padding: 8px 16px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--haze);
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    border-color 0.2s ease;
}

.space-detail__tab:hover {
  color: var(--bone);
}

.space-detail__tab--active {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 45%, transparent);
}

.space-detail__panel {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 100%;
}
</style>
