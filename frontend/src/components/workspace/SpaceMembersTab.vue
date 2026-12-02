<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { spaceUserApi } from '@/api/spaces'
import type { SpaceRole, SpaceUserVO, UserVO } from '@/api/types'
import { userApi } from '@/api/users'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import { hasPermission } from '@/utils/permission'
import { canDemoteOrRemove } from '@/utils/spaceMembers'

const props = defineProps<{ spaceId: string; permissions?: string[] }>()

const ROLE_OPTIONS: { value: SpaceRole; label: string }[] = [
  { value: 'viewer', label: '查看者' },
  { value: 'editor', label: '编辑者' },
  { value: 'admin', label: '管理员' }
]

const allowed = computed(() => hasPermission(props.permissions, 'spaceUser:manage'))

const members = ref<SpaceUserVO[]>([])
const loading = ref(false)
const error = ref('')

const account = ref('')
const searching = ref(false)
const searchError = ref('')
const results = ref<UserVO[]>([])
const selectedUser = ref<UserVO | null>(null)
const addRole = ref<SpaceRole>('viewer')
const adding = ref(false)

const actionError = ref('')
const pendingRemoval = ref<SpaceUserVO | null>(null)
const removing = ref(false)

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function formatJoinTime(value?: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

async function load(): Promise<void> {
  if (!allowed.value) return
  const spaceId = props.spaceId
  if (!spaceId) return
  loading.value = true
  error.value = ''
  try {
    const rows = await spaceUserApi.list(spaceId)
    if (spaceId !== props.spaceId) return
    members.value = rows
  } catch (cause) {
    if (spaceId !== props.spaceId) return
    error.value = toMessage(cause, '成员加载失败，请稍后重试')
  } finally {
    if (spaceId === props.spaceId) loading.value = false
  }
}

async function submitSearch(): Promise<void> {
  actionError.value = ''
  searchError.value = ''
  const keyword = account.value.trim()
  if (!keyword) {
    results.value = []
    searchError.value = '请输入要搜索的账号'
    return
  }

  searching.value = true
  try {
    results.value = await userApi.search(keyword)
    if (results.value.length === 0) searchError.value = '没有找到匹配的账号'
  } catch (cause) {
    searchError.value = toMessage(cause, '搜索失败，请稍后重试')
  } finally {
    searching.value = false
  }
}

function pickUser(user: UserVO): void {
  selectedUser.value = user
  results.value = []
  searchError.value = ''
  addRole.value = 'viewer'
}

async function addMember(): Promise<void> {
  const user = selectedUser.value
  if (!user || adding.value || !allowed.value) return
  adding.value = true
  actionError.value = ''
  try {
    await spaceUserApi.add({
      spaceId: props.spaceId,
      userId: user.id,
      spaceRole: addRole.value
    })
    selectedUser.value = null
    account.value = ''
    results.value = []
    searchError.value = ''
    await load()
  } catch (cause) {
    actionError.value = toMessage(cause, '添加成员失败，请稍后重试')
  } finally {
    adding.value = false
  }
}

async function changeRole(member: SpaceUserVO, event: Event): Promise<void> {
  const select = event.target as HTMLSelectElement
  const nextRole = select.value as SpaceRole
  if (nextRole === member.spaceRole) return
  if (!canDemoteOrRemove(members.value, member)) {
    select.value = member.spaceRole
    actionError.value = '至少保留一位管理员'
    return
  }

  actionError.value = ''
  try {
    await spaceUserApi.edit({ id: member.id, spaceRole: nextRole })
    await load()
  } catch (cause) {
    select.value = member.spaceRole
    actionError.value = toMessage(cause, '修改角色失败，请稍后重试')
  }
}

function askRemove(member: SpaceUserVO): void {
  actionError.value = ''
  if (!canDemoteOrRemove(members.value, member)) {
    actionError.value = '至少保留一位管理员'
    return
  }
  pendingRemoval.value = member
}

async function confirmRemove(): Promise<void> {
  const member = pendingRemoval.value
  if (!member || removing.value) return
  if (!canDemoteOrRemove(members.value, member)) {
    pendingRemoval.value = null
    actionError.value = '至少保留一位管理员'
    return
  }

  removing.value = true
  try {
    await spaceUserApi.remove(member.id)
    pendingRemoval.value = null
    await load()
  } catch (cause) {
    pendingRemoval.value = null
    actionError.value = toMessage(cause, '移除成员失败，请稍后重试')
  } finally {
    removing.value = false
  }
}

watch(
  [() => props.spaceId, allowed],
  () => {
    if (!allowed.value) {
      members.value = []
      results.value = []
      return
    }
    void load()
  },
  { immediate: true }
)
</script>

<template>
  <section
    v-if="allowed"
    class="space-members"
    data-test="space-members"
  >
    <div class="space-members__search-block">
      <form
        class="space-members__search"
        data-test="member-search-form"
        @submit.prevent="submitSearch"
      >
        <label
          class="space-members__label"
          for="member-search-account"
        >按账号搜索用户</label>
        <div class="space-members__search-row">
          <input
            id="member-search-account"
            v-model="account"
            class="space-members__input"
            data-test="member-search"
            type="text"
            maxlength="40"
            placeholder="输入用户账号，例如 team"
          >
          <button
            type="submit"
            class="space-members__button"
            data-test="member-search-submit"
            :disabled="searching"
          >
            {{ searching ? '搜索中…' : '搜索' }}
          </button>
        </div>
      </form>

      <div
        v-if="results.length"
        class="space-members__results"
        data-test="member-search-results"
      >
        <button
          v-for="user in results"
          :key="user.id"
          type="button"
          class="space-members__result"
          data-test="member-search-result"
          @click="pickUser(user)"
        >
          <span class="space-members__result-account">{{ user.userAccount }}</span>
          <span class="space-members__result-name">{{ user.userName }}</span>
        </button>
      </div>
      <p
        v-if="searchError"
        class="space-members__hint"
        data-test="member-search-error"
      >
        {{ searchError }}
      </p>

      <div
        v-if="selectedUser"
        class="space-members__add"
        data-test="member-add-panel"
      >
        <p class="space-members__selected">
          已选择 {{ selectedUser.userAccount }}（{{ selectedUser.userName }}）
        </p>
        <label
          class="space-members__label"
          for="member-add-role"
        >成员角色</label>
        <div class="space-members__add-row">
          <select
            id="member-add-role"
            v-model="addRole"
            class="space-members__select"
            data-test="member-add-role"
          >
            <option
              v-for="option in ROLE_OPTIONS"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
          <button
            type="button"
            class="space-members__button"
            data-test="member-add"
            :disabled="adding"
            @click="addMember"
          >
            {{ adding ? '添加中…' : '添加成员' }}
          </button>
        </div>
      </div>
    </div>

    <p
      v-if="actionError"
      class="space-members__error"
      data-test="member-error"
      role="alert"
    >
      {{ actionError }}
    </p>

    <div
      v-if="loading"
      data-test="space-members-loading"
    >
      <AppSkeleton
        variant="list"
        :rows="3"
      />
    </div>
    <div
      v-else-if="error"
      data-test="space-members-error"
    >
      <AppError
        :message="error"
        @retry="load"
      />
    </div>
    <div
      v-else-if="members.length === 0"
      data-test="space-members-empty"
    >
      <AppEmpty
        title="还没有成员"
        description="在搜索框输入账号，把协作者添加进这个空间。"
      />
    </div>

    <ul
      v-else
      class="space-members__list"
      data-test="member-list"
    >
      <li
        v-for="member in members"
        :key="member.id"
        class="space-members__row"
        data-test="member-row"
      >
        <div class="space-members__identity">
          <span class="space-members__account">{{ member.user?.userAccount ?? member.userId }}</span>
          <span class="space-members__name">{{ member.user?.userName ?? '—' }}</span>
        </div>

        <select
          class="space-members__select"
          data-test="member-role"
          :value="member.spaceRole"
          :disabled="!canDemoteOrRemove(members, member)"
          :aria-label="`${member.user?.userAccount ?? member.userId} 的角色`"
          @change="changeRole(member, $event)"
        >
          <option
            v-for="option in ROLE_OPTIONS"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </option>
        </select>

        <span class="space-members__joined">加入时间 {{ formatJoinTime(member.createTime) }}</span>

        <span
          v-if="!canDemoteOrRemove(members, member)"
          class="space-members__hint"
          data-test="member-last-admin"
        >至少保留一位管理员</span>

        <button
          type="button"
          class="space-members__remove"
          data-test="member-remove"
          :disabled="!canDemoteOrRemove(members, member)"
          @click="askRemove(member)"
        >
          移除
        </button>
      </li>
    </ul>

    <ConfirmDialog
      :open="pendingRemoval !== null"
      title="移除成员"
      :content="`确定将 ${pendingRemoval?.user?.userAccount ?? pendingRemoval?.userId ?? ''} 移出空间吗？`"
      confirm-text="移除"
      @cancel="pendingRemoval = null"
      @confirm="confirmRemove"
    />
  </section>
</template>

<style scoped lang="scss">
.space-members {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 100%;
}

.space-members__search-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.space-members__search {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.space-members__search-row {
  display: flex;
  gap: 10px;
  align-items: center;
}

.space-members__label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--haze);
}

.space-members__input {
  flex: 1;
  min-width: 0;
  padding: 10px 14px;
  font-family: var(--font-body);
  font-size: 14px;
  color: var(--bone);
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: 8px;
}

.space-members__input:focus {
  border-color: color-mix(in srgb, var(--volt) 55%, transparent);
  outline: none;
}

.space-members__button,
.space-members__remove {
  padding: 9px 16px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--night);
  background: var(--dusk);
  border: 1px solid var(--dusk);
  border-radius: var(--radius-pill);
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.space-members__button:hover:not(:disabled),
.space-members__remove:hover:not(:disabled) {
  background: var(--ember);
  border-color: var(--ember);
}

.space-members__button:disabled,
.space-members__remove:disabled,
.space-members__select:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.space-members__results {
  display: flex;
  flex-direction: column;
  gap: 1px;
  overflow: hidden;
  background: var(--ash);
  border: 1px solid var(--ash);
  border-radius: 8px;
}

.space-members__result {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: baseline;
  justify-content: space-between;
  padding: 10px 14px;
  text-align: left;
  background: var(--charcoal);
}

.space-members__result:hover {
  background: color-mix(in srgb, var(--dusk) 12%, var(--charcoal));
}

.space-members__result-account {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--bone);
}

.space-members__result-name {
  font-size: 12px;
  color: var(--haze);
}

.space-members__add {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px dashed var(--ash);
}

.space-members__add-row {
  display: flex;
  gap: 10px;
  align-items: center;
}

.space-members__selected {
  font-size: 13px;
  color: var(--bone);
}

.space-members__select {
  padding: 8px 12px;
  font-family: var(--font-body);
  font-size: 13px;
  color: var(--bone);
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: 8px;
}

.space-members__hint {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--ember);
}

.space-members__error {
  padding: 10px 14px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--ember);
  background: color-mix(in srgb, var(--ember) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--ember) 35%, transparent);
  border-radius: 8px;
}

.space-members__list {
  display: flex;
  flex-direction: column;
  gap: 1px;
  overflow: hidden;
  background: var(--ash);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.space-members__row {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) auto minmax(0, 1fr) auto auto;
  gap: 8px 16px;
  align-items: center;
  padding: 12px 16px;
  background: var(--charcoal);
}

.space-members__identity {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.space-members__account {
  overflow: hidden;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--bone);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.space-members__name {
  overflow: hidden;
  font-size: 12px;
  color: var(--haze);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.space-members__joined {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--haze);
}

.space-members__remove {
  color: var(--bone);
  background: transparent;
  border-color: var(--ash);
}

.space-members__remove:hover:not(:disabled) {
  color: var(--night);
}

@media (max-width: 720px) {
  .space-members__row {
    grid-template-columns: minmax(0, 1fr) auto;
  }
}
</style>
