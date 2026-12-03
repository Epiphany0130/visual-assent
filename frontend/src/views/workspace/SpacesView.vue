<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { spaceApi, spaceUserApi } from '@/api/spaces'
import type { LevelInfo, SpaceRole, SpaceUserVO, SpaceVO } from '@/api/types'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import SpaceCard from '@/components/business/SpaceCard.vue'
import CreateSpaceDialog from '@/components/workspace/CreateSpaceDialog.vue'
import { useUserStore } from '@/stores/user'

const PAGE_SIZE = 20

type TabKey = 'owned' | 'joined'

const store = useUserStore()

const activeTab = ref<TabKey>('owned')
const createOpen = ref(false)
const successMessage = ref('')

const ownedSpaces = ref<SpaceVO[]>([])
const ownedTotal = ref(0)
const ownedCurrent = ref(1)
const ownedLoading = ref(false)
const ownedLoaded = ref(false)
const ownedError = ref<string | null>(null)

const joinedMemberships = ref<SpaceUserVO[]>([])
const joinedLoading = ref(false)
const joinedLoaded = ref(false)
const joinedError = ref<string | null>(null)

const levels = ref<LevelInfo[]>([])
const levelsLoading = ref(false)
const levelsError = ref<string | null>(null)

// 创建成功后的刷新可能和首屏请求并发；只接受最新一次请求的结果。
let ownedRequestId = 0
let joinedRequestId = 0

const joinedSpaces = computed<Array<{ space: SpaceVO; role: SpaceRole }>>(() =>
  joinedMemberships.value.flatMap((item) =>
    item.space ? [{ space: item.space, role: item.spaceRole }] : []
  )
)

const ownedCount = computed(() => (ownedLoaded.value ? ownedTotal.value : ownedSpaces.value.length))
const ownedPageCount = computed(() => Math.max(1, Math.ceil(ownedTotal.value / PAGE_SIZE)))
const joinedCount = computed(() => joinedSpaces.value.length)

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function levelLabel(level?: number): string {
  const match = levels.value.find((item) => item.value === level)
  return match?.text ?? (level === undefined ? '未设置' : `等级 ${level}`)
}

/**
 * 每个 tab 独立维护列表与加载状态，首次切换时才请求对应接口。
 * owned 用分页接口（固定 20 条），joined 用成员接口返回的数组。
 */
async function loadOwned(targetPage = ownedCurrent.value): Promise<void> {
  const requestId = ++ownedRequestId
  const userId = store.user?.id
  if (!userId) {
    ownedLoading.value = false
    ownedError.value = '未获取到当前用户，请重新登录'
    return
  }

  ownedLoading.value = true
  ownedError.value = null
  try {
    const page = await spaceApi.listPage({ userId, current: targetPage, pageSize: PAGE_SIZE })
    if (requestId !== ownedRequestId) return
    ownedSpaces.value = page.records
    ownedTotal.value = page.total
    ownedCurrent.value = page.current
    ownedLoaded.value = true
  } catch (error) {
    if (requestId !== ownedRequestId) return
    ownedError.value = toMessage(error, '加载我创建的空间失败，请稍后重试')
  } finally {
    if (requestId === ownedRequestId) ownedLoading.value = false
  }
}

async function loadJoined(): Promise<void> {
  const requestId = ++joinedRequestId
  joinedLoading.value = true
  joinedError.value = null
  try {
    const memberships = await spaceUserApi.listMy()
    if (requestId !== joinedRequestId) return
    joinedMemberships.value = memberships
    joinedLoaded.value = true
  } catch (error) {
    if (requestId !== joinedRequestId) return
    joinedError.value = toMessage(error, '加载我加入的空间失败，请稍后重试')
  } finally {
    if (requestId === joinedRequestId) joinedLoading.value = false
  }
}

async function loadLevels(): Promise<void> {
  levelsLoading.value = true
  levelsError.value = null
  try {
    levels.value = await spaceApi.listLevel()
  } catch (error) {
    levelsError.value = toMessage(error, '空间等级加载失败，请稍后重试')
  } finally {
    levelsLoading.value = false
  }
}

function selectTab(tab: TabKey): void {
  if (activeTab.value === tab) return
  activeTab.value = tab
  successMessage.value = ''
  if (tab === 'owned' && !ownedLoaded.value) void loadOwned()
  if (tab === 'joined' && !joinedLoaded.value) void loadJoined()
}

function openCreate(): void {
  successMessage.value = ''
  createOpen.value = true
}

/**
 * 创建成功后关闭弹窗、刷新当前 tab 的列表并提示成功。
 * 新空间落在 owned 第 1 页，因此先把分页重置到 1，避免用户停留在后面的页码看不到它。
 * 用户点击新空间卡片即可进入只读空间详情（`/spaces/:id`）。
 */
function handleCreated(): void {
  createOpen.value = false
  successMessage.value = '空间创建成功'
  ownedCurrent.value = 1
  // 新空间一定在 owned 第 1 页；即使当前停在 joined 也刷新 owned，切回时能立即看到。
  void loadOwned(1)
  if (activeTab.value === 'joined') void loadJoined()
}

onMounted(() => {
  void loadOwned()
  void loadLevels()
})
</script>

<template>
  <section class="spaces">
    <header class="spaces__head">
      <div class="spaces__intro">
        <p class="eyebrow">
          WORKSPACE / SPACES
        </p>
        <h1 class="spaces__title display">
          我的空间
        </h1>
        <p class="spaces__lead">
          管理你创建的空间，或进入团队邀请你加入的协作空间。
        </p>
        <RouterLink :to="{ name: 'curation-boards' }">我的看板</RouterLink>
      </div>
      <button
        type="button"
        class="spaces__create"
        data-test="create-space"
        @click="openCreate"
      >
        新建空间
      </button>
    </header>

    <div
      class="spaces__tabs"
      role="tablist"
      aria-label="空间视图"
    >
      <button
        id="spaces-tab-owned"
        type="button"
        role="tab"
        class="spaces__tab"
        :class="{ 'spaces__tab--active': activeTab === 'owned' }"
        :aria-selected="activeTab === 'owned'"
        aria-controls="spaces-panel-owned"
        data-test="tab-owned"
        @click="selectTab('owned')"
      >
        我创建的空间
        <span
          v-if="ownedLoaded"
          class="spaces__tab-count"
        >{{ ownedCount }}</span>
      </button>
      <button
        id="spaces-tab-joined"
        type="button"
        role="tab"
        class="spaces__tab"
        :class="{ 'spaces__tab--active': activeTab === 'joined' }"
        :aria-selected="activeTab === 'joined'"
        aria-controls="spaces-panel-joined"
        data-test="tab-joined"
        @click="selectTab('joined')"
      >
        我加入的空间
        <span
          v-if="joinedLoaded"
          class="spaces__tab-count"
        >{{ joinedCount }}</span>
      </button>
    </div>

    <p
      v-if="successMessage"
      class="spaces__success"
      role="status"
      data-test="space-success"
    >
      {{ successMessage }}
    </p>

    <div
      v-if="activeTab === 'owned'"
      id="spaces-panel-owned"
      role="tabpanel"
      aria-labelledby="spaces-tab-owned"
    >
      <AppSkeleton
        v-if="ownedLoading"
        variant="list"
        :rows="3"
      />
      <AppError
        v-else-if="ownedError"
        :message="ownedError"
        @retry="loadOwned"
      />
      <div
        v-else-if="!ownedSpaces.length"
        data-test="spaces-empty"
      >
        <AppEmpty
          title="还没有空间"
          description="创建第一个空间，把素材按项目或团队归档。"
        >
          <template #action>
            <button
              type="button"
              class="spaces__empty-action"
              data-test="empty-create-space"
              @click="openCreate"
            >
              创建空间
            </button>
          </template>
        </AppEmpty>
      </div>
      <div
        v-else
        class="spaces__grid"
        data-test="owned-spaces"
      >
        <SpaceCard
          v-for="space in ownedSpaces"
          :key="space.id"
          :space="space"
          :level-label="levelLabel(space.spaceLevel)"
        />
      </div>

      <nav
        v-if="ownedPageCount > 1 && !ownedLoading && !ownedError"
        class="spaces__pager"
        aria-label="空间分页"
      >
        <button
          type="button"
          class="spaces__pager-button"
          data-test="spaces-prev"
          :disabled="ownedCurrent <= 1"
          @click="loadOwned(ownedCurrent - 1)"
        >
          上一页
        </button>
        <span class="spaces__pager-status">
          第 {{ ownedCurrent }} / {{ ownedPageCount }} 页
        </span>
        <button
          type="button"
          class="spaces__pager-button"
          data-test="spaces-next"
          :disabled="ownedCurrent >= ownedPageCount"
          @click="loadOwned(ownedCurrent + 1)"
        >
          下一页
        </button>
      </nav>
    </div>

    <div
      v-else
      id="spaces-panel-joined"
      role="tabpanel"
      aria-labelledby="spaces-tab-joined"
    >
      <AppSkeleton
        v-if="joinedLoading"
        variant="list"
        :rows="3"
      />
      <AppError
        v-else-if="joinedError"
        :message="joinedError"
        @retry="loadJoined"
      />
      <div
        v-else-if="!joinedSpaces.length"
        data-test="joined-empty"
      >
        <AppEmpty
          title="还没有加入团队空间"
          description="团队管理员添加你之后，空间会出现在这里。"
        >
          <template #action>
            <button
              type="button"
              class="spaces__empty-action"
              data-test="joined-empty-create-space"
              @click="openCreate"
            >
              创建空间
            </button>
          </template>
        </AppEmpty>
      </div>
      <div
        v-else
        class="spaces__grid"
        data-test="joined-spaces"
      >
        <SpaceCard
          v-for="entry in joinedSpaces"
          :key="entry.space.id"
          :space="entry.space"
          :role="entry.role"
          :level-label="levelLabel(entry.space.spaceLevel)"
        />
      </div>
    </div>

    <CreateSpaceDialog
      :open="createOpen"
      :levels="levels"
      :levels-loading="levelsLoading"
      :levels-error="levelsError"
      @close="createOpen = false"
      @created="handleCreated"
      @retry-levels="loadLevels"
    />
  </section>
</template>

<style scoped lang="scss">
.spaces {
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
}

.spaces__head {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  align-items: flex-end;
  justify-content: space-between;
}

.spaces__intro {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 620px;
}

.spaces__title {
  font-size: clamp(40px, 6vw, 72px);
}

.spaces__lead {
  max-width: 52ch;
  font-size: 14px;
  line-height: 1.7;
  color: var(--haze);
}

.spaces__create,
.spaces__empty-action {
  padding: 12px 22px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--night);
  background: var(--volt);
  border: 1px solid var(--volt);
  border-radius: var(--radius-pill);
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.spaces__create:hover,
.spaces__empty-action:hover {
  background: color-mix(in srgb, var(--volt) 82%, var(--bone));
  border-color: color-mix(in srgb, var(--volt) 82%, var(--bone));
}

.spaces__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--ash);
}

.spaces__tab {
  display: inline-flex;
  gap: 8px;
  align-items: center;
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

.spaces__tab:hover {
  color: var(--bone);
}

.spaces__tab--active {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 45%, transparent);
}

.spaces__tab-count {
  font-size: 9px;
  letter-spacing: 0.04em;
  color: var(--haze);
}

.spaces__success {
  padding: 12px 16px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--volt);
  background: color-mix(in srgb, var(--volt) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--volt) 35%, transparent);
  border-radius: 8px;
}

.spaces__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
  gap: 20px;
}

.spaces__pager {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: center;
  padding-top: 8px;
}

.spaces__pager-button {
  padding: 8px 16px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.spaces__pager-button:hover:not(:disabled) {
  color: var(--bone);
  border-color: var(--haze);
}

.spaces__pager-button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.spaces__pager-status {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--haze);
}
</style>
