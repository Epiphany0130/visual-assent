<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { UserRole, UserVO } from '@/api/types'
import { userApi } from '@/api/users'
import { useUserStore } from '@/stores/user'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import UserFormDialog, { type UserFormValues } from '@/components/admin/UserFormDialog.vue'

const PAGE_SIZE = 10
const ROLE_LABELS: Record<UserRole, string> = {
  user: '普通用户',
  admin: '管理员',
  ban: '封禁'
}

const store = useUserStore()

const users = ref<UserVO[]>([])
const total = ref(0)
const current = ref(1)
const loading = ref(false)
const error = ref<string | null>(null)

const accountQuery = ref('')
const nameQuery = ref('')
const roleFilter = ref<UserRole | ''>('')

const formOpen = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingUser = ref<UserVO | null>(null)
const submitting = ref(false)
const formError = ref<string | null>(null)
const successMessage = ref('')

const deleteTarget = ref<UserVO | null>(null)
const deleting = ref(false)

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const selfId = computed(() => store.user?.id)

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function roleLabel(role?: UserRole): string {
  return role ? ROLE_LABELS[role] : '普通用户'
}

function isSelf(user: UserVO): boolean {
  return user.id === selfId.value
}

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const page = await userApi.listPage({
      current: current.value,
      pageSize: PAGE_SIZE,
      userAccount: accountQuery.value.trim() || undefined,
      userName: nameQuery.value.trim() || undefined,
      userRole: roleFilter.value || undefined
    })
    users.value = page.records
    total.value = page.total
    current.value = page.current
  } catch (cause) {
    error.value = toMessage(cause, '用户列表加载失败，请稍后重试')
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
  accountQuery.value = ''
  nameQuery.value = ''
  roleFilter.value = ''
  current.value = 1
  void load()
}

function openCreate(): void {
  formMode.value = 'create'
  editingUser.value = null
  formError.value = null
  formOpen.value = true
}

function openEdit(user: UserVO): void {
  formMode.value = 'edit'
  editingUser.value = user
  formError.value = null
  formOpen.value = true
}

async function handleSubmit(values: UserFormValues): Promise<void> {
  if (submitting.value) return
  submitting.value = true
  formError.value = null
  try {
    if (formMode.value === 'create') {
      await userApi.add({
        userAccount: values.userAccount,
        userName: values.userName || undefined,
        userProfile: values.userProfile || undefined,
        userAvatar: values.userAvatar || undefined,
        userRole: values.userRole
      })
      successMessage.value = '用户创建成功，默认密码 12345678'
    } else if (editingUser.value) {
      await userApi.update({
        id: editingUser.value.id,
        userName: values.userName,
        userProfile: values.userProfile,
        userAvatar: values.userAvatar || undefined,
        userRole: values.userRole
      })
      if (isSelf(editingUser.value)) await store.fetchCurrentUser()
      successMessage.value = '用户信息已更新'
    }
    formOpen.value = false
    await load()
  } catch (cause) {
    formError.value = toMessage(cause, '保存失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}

function requestDelete(user: UserVO): void {
  if (isSelf(user)) return
  deleteTarget.value = user
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value
  if (!target || deleting.value) return
  deleting.value = true
  error.value = null
  try {
    await userApi.remove(target.id)
    deleteTarget.value = null
    successMessage.value = '用户已删除'
    await load()
  } catch (cause) {
    error.value = toMessage(cause, '删除用户失败，请稍后重试')
    deleteTarget.value = null
  } finally {
    deleting.value = false
  }
}

function goPage(page: number): void {
  if (page < 1 || page > pageCount.value || page === current.value) return
  current.value = page
  void load()
}

onMounted(() => {
  void load()
})
</script>

<template>
  <section class="admin-users">
    <header class="admin-users__head">
      <div class="admin-users__intro">
        <p class="eyebrow">
          ADMIN / USERS
        </p>
        <h1 class="admin-users__title display">
          用户管理
        </h1>
        <p class="admin-users__lead">
          查看全部账号，调整昵称、简介、头像与角色；封禁账号会立即失去工作台访问权。
        </p>
      </div>
      <button
        type="button"
        class="admin-users__primary"
        data-test="create-user"
        @click="openCreate"
      >
        新建用户
      </button>
    </header>

    <form
      class="admin-users__filters"
      @submit.prevent="search"
    >
      <label class="admin-users__field">
        <span>账号</span>
        <input
          v-model="accountQuery"
          data-test="user-search-account"
          type="search"
          placeholder="搜索账号"
        >
      </label>
      <label class="admin-users__field">
        <span>昵称</span>
        <input
          v-model="nameQuery"
          data-test="user-search-name"
          type="search"
          placeholder="搜索昵称"
        >
      </label>
      <label class="admin-users__field">
        <span>角色</span>
        <select
          v-model="roleFilter"
          data-test="user-role-filter"
        >
          <option value="">全部角色</option>
          <option value="user">普通用户</option>
          <option value="admin">管理员</option>
          <option value="ban">封禁</option>
        </select>
      </label>
      <div class="admin-users__filter-actions">
        <button
          type="submit"
          class="admin-users__primary"
          data-test="user-search-submit"
        >
          搜索
        </button>
        <button
          type="button"
          class="admin-users__secondary"
          @click="clearFilters"
        >
          清除
        </button>
      </div>
    </form>

    <p
      v-if="successMessage"
      class="admin-users__success"
      role="status"
      data-test="user-success"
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
      v-else-if="!users.length"
      data-test="users-empty"
    >
      <AppEmpty
        title="没有匹配的用户"
        description="换一个搜索条件，或者创建一个新账号。"
      />
    </div>

    <div
      v-else
      class="admin-users__table-wrap"
    >
      <table class="admin-users__table">
        <thead>
          <tr>
            <th>用户</th>
            <th>账号</th>
            <th>角色</th>
            <th>简介</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="user in users"
            :key="user.id"
            data-test="user-row"
          >
            <td>
              <div class="admin-users__identity">
                <span class="admin-users__avatar">{{ (user.userName || user.userAccount).slice(0, 1) }}</span>
                <span>{{ user.userName || '未命名' }}</span>
                <span
                  v-if="isSelf(user)"
                  class="admin-users__self"
                >我</span>
              </div>
            </td>
            <td class="admin-users__mono">
              {{ user.userAccount }}
            </td>
            <td>
              <span
                class="admin-users__role"
                :class="`admin-users__role--${user.userRole || 'user'}`"
              >
                {{ roleLabel(user.userRole) }}
              </span>
            </td>
            <td class="admin-users__profile">
              {{ user.userProfile || '—' }}
            </td>
            <td>
              <div class="admin-users__actions">
                <button
                  type="button"
                  class="admin-users__action"
                  :data-test="`edit-user-${user.id}`"
                  @click="openEdit(user)"
                >
                  编辑
                </button>
                <button
                  type="button"
                  class="admin-users__action admin-users__action--danger"
                  :data-test="`delete-user-${user.id}`"
                  :disabled="isSelf(user)"
                  @click="requestDelete(user)"
                >
                  删除
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <nav
      v-if="pageCount > 1 && !loading && !error"
      class="admin-users__pager"
      aria-label="用户分页"
    >
      <button
        type="button"
        :disabled="current <= 1"
        @click="goPage(current - 1)"
      >
        上一页
      </button>
      <span>第 {{ current }} / {{ pageCount }} 页</span>
      <button
        type="button"
        :disabled="current >= pageCount"
        @click="goPage(current + 1)"
      >
        下一页
      </button>
    </nav>

    <UserFormDialog
      :open="formOpen"
      :mode="formMode"
      :user="editingUser"
      :submitting="submitting"
      :error="formError"
      :is-self="formMode === 'edit' && !!editingUser && isSelf(editingUser)"
      @close="formOpen = false"
      @submit="handleSubmit"
    />

    <ConfirmDialog
      :open="!!deleteTarget"
      title="删除用户"
      :content="deleteTarget ? `确定删除 ${deleteTarget.userName || deleteTarget.userAccount}？此操作不可撤销。` : ''"
      confirm-text="删除"
      @confirm="confirmDelete"
      @cancel="deleteTarget = null"
    />
  </section>
</template>

<style scoped lang="scss">
.admin-users {
  display: flex;
  flex-direction: column;
  gap: 22px;
  width: 100%;
}

.admin-users__head {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  align-items: flex-end;
  justify-content: space-between;
}

.admin-users__intro {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 680px;
}

.admin-users__title {
  font-size: clamp(38px, 6vw, 66px);
}

.admin-users__lead {
  max-width: 60ch;
  font-size: 14px;
  line-height: 1.7;
  color: var(--haze);
}

.admin-users__primary,
.admin-users__secondary {
  padding: 10px 18px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  border-radius: var(--radius-pill);
}

.admin-users__primary {
  color: var(--night);
  background: var(--volt);
  border: 1px solid var(--volt);
}

.admin-users__primary:hover {
  background: color-mix(in srgb, var(--volt) 82%, var(--bone));
}

.admin-users__secondary {
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
}

.admin-users__secondary:hover {
  color: var(--bone);
  border-color: var(--haze);
}

.admin-users__filters {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  align-items: end;
  padding: 16px;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.admin-users__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--dusk);
}

.admin-users__field input,
.admin-users__field select {
  width: 100%;
  padding: 9px 11px;
  font-family: var(--font-body);
  font-size: 13px;
  letter-spacing: 0;
  text-transform: none;
  color: var(--bone);
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 6px;
}

.admin-users__filter-actions {
  display: flex;
  gap: 8px;
}

.admin-users__success {
  padding: 12px 16px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--volt);
  background: color-mix(in srgb, var(--volt) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--volt) 35%, transparent);
  border-radius: 8px;
}

.admin-users__table-wrap {
  overflow-x: auto;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.admin-users__table {
  width: 100%;
  min-width: 720px;
  border-collapse: collapse;
  text-align: left;
}

.admin-users__table th {
  padding: 12px 16px;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--dusk);
  border-bottom: 1px solid var(--ash);
}

.admin-users__table td {
  padding: 14px 16px;
  font-size: 13px;
  color: var(--bone);
  border-bottom: 1px solid color-mix(in srgb, var(--ash) 60%, transparent);
}

.admin-users__table tr:last-child td {
  border-bottom: 0;
}

.admin-users__identity {
  display: flex;
  align-items: center;
  gap: 8px;
}

.admin-users__avatar {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--night);
  background: var(--volt);
  border-radius: 50%;
}

.admin-users__self {
  padding: 1px 6px;
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--volt);
  border: 1px solid color-mix(in srgb, var(--volt) 40%, transparent);
  border-radius: var(--radius-pill);
}

.admin-users__mono {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--haze);
}

.admin-users__profile {
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--haze);
}

.admin-users__role {
  padding: 3px 8px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.08em;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
  color: var(--haze);
}

.admin-users__role--admin {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 45%, transparent);
}

.admin-users__role--ban {
  color: var(--rust);
  border-color: color-mix(in srgb, var(--rust) 45%, transparent);
}

.admin-users__actions {
  display: flex;
  gap: 8px;
}

.admin-users__action {
  padding: 5px 10px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.admin-users__action:hover:not(:disabled) {
  color: var(--bone);
  border-color: var(--haze);
}

.admin-users__action--danger:hover:not(:disabled) {
  color: var(--rust);
  border-color: var(--rust);
}

.admin-users__action:disabled {
  cursor: not-allowed;
  opacity: 0.35;
}

.admin-users__pager {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: center;
}

.admin-users__pager button {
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

.admin-users__pager button:hover:not(:disabled) {
  color: var(--bone);
  border-color: var(--haze);
}

.admin-users__pager button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.admin-users__pager span {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--haze);
}
</style>
