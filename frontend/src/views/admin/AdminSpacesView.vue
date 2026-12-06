<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { LevelInfo, SpaceVO } from '@/api/types'
import { spaceApi } from '@/api/spaces'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import AdminPager from '@/components/admin/AdminPager.vue'

const PAGE_SIZE = 10

const FALLBACK_LEVELS: LevelInfo[] = [
  { value: 0, text: '免费版', maxCount: 100, maxSize: 104_857_600 },
  { value: 1, text: '基础版', maxCount: 1_000, maxSize: 1_073_741_824 },
  { value: 2, text: '专业版', maxCount: 10_000, maxSize: 10_737_418_240 }
]

const spaces = ref<SpaceVO[]>([])
const total = ref(0)
const current = ref(1)
const loading = ref(false)
const error = ref<string | null>(null)
const successMessage = ref('')
const levels = ref<LevelInfo[]>(FALLBACK_LEVELS)

const idQuery = ref('')
const ownerQuery = ref('')
const nameQuery = ref('')
const levelFilter = ref('')
const typeFilter = ref('')

const editOpen = ref(false)
const editingSpace = ref<SpaceVO | null>(null)
const editName = ref('')
const editDesc = ref('')
const editLevel = ref<number | string>(0)
const editMaxSizeMb = ref(0)
const editMaxCount = ref(0)
const editSubmitting = ref(false)
const editError = ref('')

const deleteTarget = ref<SpaceVO | null>(null)
const deleting = ref(false)

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function levelLabel(value?: number): string {
  if (value === undefined || value === null) return '未设置'
  return levels.value.find((item) => item.value === value)?.text ?? `等级 ${value}`
}

function typeLabel(value?: number): string {
  return value === 1 ? '团队空间' : '私有空间'
}

function ownerLabel(space: SpaceVO): string {
  return space.user?.userName || space.user?.userAccount || space.userId || '未知'
}

function formatSize(bytes?: number): string {
  if (bytes === undefined || bytes <= 0) return '0 B'
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

function toMegabytes(bytes?: number): number {
  if (!bytes || bytes <= 0) return 0
  return Math.round((bytes / 1024 / 1024) * 100) / 100
}

async function loadLevels(): Promise<void> {
  try {
    const list = await spaceApi.listLevel()
    if (list.length) levels.value = list
  } catch {
    levels.value = FALLBACK_LEVELS
  }
}

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const page = await spaceApi.adminListPage({
      current: current.value,
      pageSize: PAGE_SIZE,
      id: idQuery.value.trim() || undefined,
      userId: ownerQuery.value.trim() || undefined,
      spaceName: nameQuery.value.trim() || undefined,
      spaceLevel: levelFilter.value === '' ? undefined : Number(levelFilter.value),
      spaceType: typeFilter.value === '' ? undefined : Number(typeFilter.value)
    })
    spaces.value = page.records
    total.value = page.total
    current.value = page.current
  } catch (cause) {
    error.value = toMessage(cause, '空间列表加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

function search(): void {
  current.value = 1
  successMessage.value = ''
  void load()
}

function clearFilters(): void {
  idQuery.value = ''
  ownerQuery.value = ''
  nameQuery.value = ''
  levelFilter.value = ''
  typeFilter.value = ''
  current.value = 1
  successMessage.value = ''
  void load()
}

function goPage(page: number): void {
  if (page < 1 || page > pageCount.value || page === current.value) return
  current.value = page
  void load()
}

function openEdit(space: SpaceVO): void {
  editingSpace.value = space
  editName.value = space.spaceName
  editDesc.value = space.spaceDesc ?? ''
  editLevel.value = space.spaceLevel ?? levels.value[0]?.value ?? 0
  editMaxSizeMb.value = toMegabytes(space.maxSize)
  editMaxCount.value = space.maxCount ?? 0
  editError.value = ''
  editOpen.value = true
}

async function submitEdit(): Promise<void> {
  const target = editingSpace.value
  if (!target || editSubmitting.value) return
  const name = editName.value.trim()
  if (!name) {
    editError.value = '空间名称不能为空'
    return
  }
  const maxSizeMb = Number(editMaxSizeMb.value)
  if (!Number.isFinite(maxSizeMb) || maxSizeMb < 0) {
    editError.value = '最大容量需为非负数字'
    return
  }
  const maxCount = Math.floor(Number(editMaxCount.value))
  if (!Number.isFinite(maxCount) || maxCount < 0) {
    editError.value = '最大数量需为非负整数'
    return
  }
  const level = Number(editLevel.value)
  if (!Number.isFinite(level)) {
    editError.value = '请选择空间等级'
    return
  }

  editSubmitting.value = true
  editError.value = ''
  try {
    await spaceApi.adminUpdate({
      id: target.id,
      spaceName: name,
      spaceDesc: editDesc.value.trim(),
      spaceLevel: level,
      maxSize: Math.round(maxSizeMb * 1024 * 1024),
      maxCount
    })
    editOpen.value = false
    successMessage.value = '空间信息与额度已更新'
    await load()
  } catch (cause) {
    editError.value = toMessage(cause, '保存失败，请稍后重试')
  } finally {
    editSubmitting.value = false
  }
}

function requestDelete(space: SpaceVO): void {
  deleteTarget.value = space
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value
  if (!target || deleting.value) return
  deleting.value = true
  error.value = null
  try {
    await spaceApi.remove(target.id)
    deleteTarget.value = null
    successMessage.value = '空间已删除'
    await load()
  } catch (cause) {
    error.value = toMessage(cause, '删除空间失败，请稍后重试')
    deleteTarget.value = null
  } finally {
    deleting.value = false
  }
}

onMounted(() => {
  void loadLevels()
  void load()
})
</script>

<template>
  <section
    class="admin-page"
    data-test="admin-spaces-page"
  >
    <header class="admin-head">
      <div>
        <p class="eyebrow">
          ADMIN / SPACES
        </p>
        <h1 class="admin-title">
          空间管理
        </h1>
        <p class="admin-lead">
          查看全部私有与团队空间，调整空间等级、存储容量与图片数量额度；删除空间会级联清理其图片与成员。
        </p>
      </div>
    </header>

    <form
      class="admin-filter"
      data-test="space-filter-form"
      @submit.prevent="search"
    >
      <label class="admin-field">
        <span>空间 ID</span>
        <input
          v-model="idQuery"
          data-test="space-search-id"
          type="search"
          placeholder="搜索空间 ID"
        >
      </label>
      <label class="admin-field">
        <span>Owner ID</span>
        <input
          v-model="ownerQuery"
          data-test="space-search-owner"
          type="search"
          placeholder="搜索 owner userId"
        >
      </label>
      <label class="admin-field">
        <span>名称</span>
        <input
          v-model="nameQuery"
          data-test="space-search-name"
          type="search"
          placeholder="搜索空间名称"
        >
      </label>
      <label class="admin-field">
        <span>等级</span>
        <select
          v-model="levelFilter"
          data-test="space-level-filter"
        >
          <option value="">
            全部等级
          </option>
          <option
            v-for="level in levels"
            :key="level.value"
            :value="level.value"
          >
            {{ level.text }}
          </option>
        </select>
      </label>
      <label class="admin-field">
        <span>类型</span>
        <select
          v-model="typeFilter"
          data-test="space-type-filter"
        >
          <option value="">
            全部类型
          </option>
          <option :value="0">
            私有空间
          </option>
          <option :value="1">
            团队空间
          </option>
        </select>
      </label>
      <div class="space-filter__actions">
        <button
          type="submit"
          class="admin-btn admin-btn--primary"
          data-test="space-search-submit"
        >
          搜索
        </button>
        <button
          type="button"
          class="admin-btn"
          @click="clearFilters"
        >
          清除
        </button>
      </div>
    </form>

    <p
      v-if="successMessage"
      class="admin-success"
      role="status"
      data-test="space-success"
    >
      {{ successMessage }}
    </p>

    <AppSkeleton
      v-if="loading"
      variant="list"
      :rows="4"
    />
    <AppError
      v-else-if="error"
      :message="error"
      @retry="load"
    />
    <div
      v-else-if="!spaces.length"
      data-test="spaces-empty"
    >
      <AppEmpty
        title="没有匹配的空间"
        description="换一个筛选条件，或者等待用户创建新的空间。"
      />
    </div>

    <div
      v-else
      class="space-table-wrap"
    >
      <table class="admin-table">
        <thead>
          <tr>
            <th>空间</th>
            <th>Owner</th>
            <th>等级</th>
            <th>类型</th>
            <th>用量</th>
            <th>额度</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="space in spaces"
            :key="space.id"
            :data-test="`space-row-${space.id}`"
          >
            <td>
              <div class="space-name">
                <span>{{ space.spaceName }}</span>
                <span class="space-name__desc">{{ space.spaceDesc || '—' }}</span>
              </div>
            </td>
            <td>
              <div class="space-owner">
                <span>{{ ownerLabel(space) }}</span>
                <span class="space-mono">{{ space.userId || '—' }}</span>
              </div>
            </td>
            <td>{{ levelLabel(space.spaceLevel) }}</td>
            <td>{{ typeLabel(space.spaceType) }}</td>
            <td class="space-mono">
              {{ space.totalCount ?? 0 }} 张 · {{ formatSize(space.totalSize) }}
            </td>
            <td
              class="space-mono"
              :data-test="`space-quota-${space.id}`"
            >
              {{ space.totalCount ?? 0 }} / {{ space.maxCount ?? '—' }} 张 ·
              {{ formatSize(space.totalSize) }} / {{ formatSize(space.maxSize) }}
            </td>
            <td>
              <div class="space-actions">
                <RouterLink
                  class="admin-btn space-action"
                  :to="{ name: 'space-detail', params: { id: space.id }, query: { from: 'admin-spaces' } }"
                >
                  进入空间
                </RouterLink>
                <button
                  type="button"
                  class="admin-btn space-action"
                  :data-test="`edit-space-${space.id}`"
                  @click="openEdit(space)"
                >
                  编辑额度
                </button>
                <button
                  type="button"
                  class="admin-btn admin-btn--danger space-action"
                  :data-test="`delete-space-${space.id}`"
                  @click="requestDelete(space)"
                >
                  删除
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AdminPager
      v-if="pageCount > 1 && !loading && !error"
      :current="current"
      :page-count="pageCount"
      @change="goPage"
    />

    <Teleport to="body">
      <div
        v-if="editOpen"
        class="space-dialog"
        data-test="space-edit-dialog"
      >
        <div
          class="space-dialog__overlay"
          @click="editOpen = false"
        />
        <form
          class="space-dialog__panel"
          data-test="space-edit-form"
          role="dialog"
          aria-modal="true"
          aria-label="编辑空间额度"
          @submit.prevent="submitEdit"
        >
          <header class="space-dialog__head">
            <div>
              <p class="eyebrow">
                SPACE / {{ editingSpace?.id }}
              </p>
              <h2 class="space-dialog__title">
                编辑空间额度
              </h2>
            </div>
            <button
              type="button"
              class="space-dialog__close"
              aria-label="关闭编辑"
              :disabled="editSubmitting"
              @click="editOpen = false"
            >
              ×
            </button>
          </header>

          <label class="admin-field">
            <span>空间名称</span>
            <input
              v-model="editName"
              data-test="space-edit-name"
              type="text"
              :disabled="editSubmitting"
            >
          </label>
          <label class="admin-field">
            <span>空间描述</span>
            <textarea
              v-model="editDesc"
              data-test="space-edit-desc"
              rows="3"
              :disabled="editSubmitting"
            />
          </label>

          <div class="space-dialog__grid">
            <label class="admin-field">
              <span>空间等级</span>
              <select
                v-model="editLevel"
                data-test="space-edit-level"
                :disabled="editSubmitting"
              >
                <option
                  v-for="level in levels"
                  :key="level.value"
                  :value="level.value"
                >
                  {{ level.text }}
                </option>
              </select>
            </label>
            <label class="admin-field">
              <span>最大容量（MB）</span>
              <input
                v-model.number="editMaxSizeMb"
                data-test="space-edit-max-size"
                type="number"
                min="0"
                step="1"
                :disabled="editSubmitting"
              >
            </label>
            <label class="admin-field">
              <span>最大数量（张）</span>
              <input
                v-model.number="editMaxCount"
                data-test="space-edit-max-count"
                type="number"
                min="0"
                step="1"
                :disabled="editSubmitting"
              >
            </label>
          </div>

          <p
            v-if="editError"
            class="space-dialog__error"
            role="alert"
            data-test="space-edit-error"
          >
            {{ editError }}
          </p>

          <footer class="space-dialog__actions">
            <button
              type="button"
              class="admin-btn"
              :disabled="editSubmitting"
              @click="editOpen = false"
            >
              取消
            </button>
            <button
              type="submit"
              class="admin-btn admin-btn--primary"
              data-test="space-edit-submit"
              :disabled="editSubmitting"
            >
              {{ editSubmitting ? '保存中…' : '保存' }}
            </button>
          </footer>
        </form>
      </div>
    </Teleport>

    <ConfirmDialog
      :open="!!deleteTarget"
      title="删除空间"
      :content="
        deleteTarget
          ? `确定删除空间「${deleteTarget.spaceName}」？将级联删除空间内全部图片与成员关系，此操作不可撤销。`
          : ''
      "
      confirm-text="删除"
      @confirm="confirmDelete"
      @cancel="deleteTarget = null"
    />
  </section>
</template>

<style scoped lang="scss">
.space-filter__actions {
  display: flex;
  gap: 8px;
}

.space-table-wrap {
  overflow-x: auto;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.space-name {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 180px;
  color: var(--bone);
}

.space-name__desc {
  max-width: 280px;
  overflow: hidden;
  font-size: 12px;
  color: var(--haze);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.space-owner {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 120px;
}

.space-mono {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--haze);
  white-space: nowrap;
}

.space-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.space-action {
  padding: 5px 10px;
  font-size: 10px;
}

.space-dialog {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  padding: 24px;
}

.space-dialog__overlay {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--night) 72%, transparent);
}

.space-dialog__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: min(560px, 100%);
  max-height: min(760px, 92vh);
  padding: 28px;
  overflow-y: auto;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
  box-shadow: 0 24px 64px color-mix(in srgb, var(--night) 80%, transparent);
}

.space-dialog__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.space-dialog__title {
  margin-top: 6px;
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 700;
  color: var(--bone);
}

.space-dialog__close {
  width: 32px;
  height: 32px;
  font-size: 22px;
  line-height: 1;
  color: var(--haze);
  background: transparent;
  border: 0;
}

.space-dialog__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 12px;
}

.space-dialog__error {
  padding: 10px 12px;
  font-size: 13px;
  color: var(--bone);
  background: color-mix(in srgb, var(--rust) 22%, transparent);
  border: 1px solid color-mix(in srgb, var(--rust) 55%, transparent);
  border-radius: 6px;
}

.space-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 6px;
}

.space-dialog__panel textarea {
  width: 100%;
  padding: 10px 12px;
  font-family: var(--font-body);
  font-size: 13px;
  color: var(--bone);
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 6px;
  resize: vertical;
}

.space-dialog__panel textarea:focus-visible {
  border-color: var(--volt);
  outline: none;
}

@media (max-width: 760px) {
  .space-dialog__panel {
    width: 100%;
  }
}
</style>
