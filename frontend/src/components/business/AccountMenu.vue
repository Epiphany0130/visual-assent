<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import { useUserStore } from '@/stores/user'

const store = useUserStore()
const router = useRouter()
const route = useRoute()

const open = ref(false)
const confirmingLogout = ref(false)
const loggingOut = ref(false)
const menuRoot = ref<HTMLElement | null>(null)
const editingName = ref(false)
const nameInput = ref<HTMLInputElement | null>(null)
const nameDraft = ref('')
const nameError = ref('')
const savingName = ref(false)

const displayName = computed(() => {
  if (store.isBanned) return '账号已封禁'
  const name = store.user?.userName?.trim()
  return name && name !== '无名' ? name : store.user?.userAccount || '账户'
})
const triggerLabel = computed(() => `账户菜单：${displayName.value}`)
const initial = computed(() =>
  store.isBanned ? '禁' : (Array.from(displayName.value.trim())[0]?.toUpperCase() ?? '?')
)

function toggle(): void {
  if (open.value) close()
  else open.value = true
}

function close(): void {
  open.value = false
  editingName.value = false
}

async function editName(): Promise<void> {
  nameDraft.value = displayName.value === store.user?.userAccount ? '' : displayName.value
  nameError.value = ''
  editingName.value = true
  await nextTick()
  nameInput.value?.focus()
}

async function saveName(): Promise<void> {
  if (savingName.value) return
  savingName.value = true
  nameError.value = ''
  try {
    await store.updateDisplayName(nameDraft.value.trim())
    close()
    menuRoot.value?.querySelector('button')?.focus()
  } catch (cause) {
    nameError.value = cause instanceof Error ? cause.message : '昵称保存失败，请重试'
  } finally {
    savingName.value = false
  }
}

function requestLogout(): void {
  close()
  confirmingLogout.value = true
}

function cancelLogout(): void {
  confirmingLogout.value = false
}

async function confirmLogout(): Promise<void> {
  if (loggingOut.value) return
  loggingOut.value = true
  try {
    await store.logout()
    confirmingLogout.value = false
    await router.push({ name: 'home' })
  } catch {
    // 登出失败时保留登录态，关闭确认框让用户可以重试。
    confirmingLogout.value = false
  } finally {
    loggingOut.value = false
  }
}

/** 点到菜单外任意位置就收起；trigger 自身在 menuRoot 内，不会先关再开。 */
function handlePointerDown(event: PointerEvent): void {
  if (!open.value) return
  const target = event.target
  if (!(target instanceof Node) || !menuRoot.value?.contains(target)) close()
}

/** Escape 收起菜单（登出确认框有自己的 Escape 处理）。 */
function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && open.value) close()
}

onMounted(() => {
  document.addEventListener('pointerdown', handlePointerDown)
  document.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handlePointerDown)
  document.removeEventListener('keydown', handleKeydown)
})

// 路由变化（含浏览器前进/后退）时收起，避免面板悬在新页面上。
watch(() => route.fullPath, close)
</script>

<template>
  <div
    v-if="!store.isLoggedIn && !store.isBanned"
    class="account-menu account-menu--guest"
  >
    <RouterLink
      data-test="login"
      class="account-menu__entry"
      :to="{ name: 'login' }"
    >
      登录
    </RouterLink>
    <RouterLink
      data-test="register"
      class="account-menu__entry account-menu__entry--accent"
      :to="{ name: 'register' }"
    >
      注册
    </RouterLink>
  </div>

  <div
    v-else
    ref="menuRoot"
    class="account-menu"
  >
    <button
      type="button"
      class="account-menu__trigger"
      data-test="account-trigger"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-label="triggerLabel"
      @click="toggle"
    >
      <img
        v-if="!store.isBanned && store.user?.userAvatar"
        class="account-menu__avatar"
        data-test="account-avatar"
        :src="store.user.userAvatar"
        alt=""
      >
      <span
        v-else
        class="account-menu__avatar account-menu__avatar--fallback"
        :class="{ 'account-menu__avatar--banned': store.isBanned }"
        data-test="account-avatar-fallback"
        aria-hidden="true"
      >{{ initial }}</span>
      <span class="account-menu__name">{{ displayName }}</span>
    </button>

    <form
      v-if="open && editingName && !store.isBanned"
      class="account-menu__panel account-menu__name-form"
      data-test="display-name-form"
      @submit.prevent="saveName"
    >
      <label>
        昵称
        <input
          ref="nameInput"
          v-model="nameDraft"
          type="text"
          maxlength="64"
          data-test="display-name-input"
          :placeholder="store.user?.userAccount"
          :disabled="savingName"
        >
      </label>
      <p class="account-menu__notice">
        留空时显示登录账号。
      </p>
      <p
        v-if="nameError"
        class="account-menu__notice"
        role="alert"
      >
        {{ nameError }}
      </p>
      <button
        type="submit"
        class="account-menu__item"
        :disabled="savingName"
      >
        {{ savingName ? '保存中…' : '保存昵称' }}
      </button>
      <button
        type="button"
        class="account-menu__item"
        :disabled="savingName"
        @click="editingName = false"
      >
        取消
      </button>
    </form>

    <div
      v-else-if="open"
      class="account-menu__panel"
      role="menu"
    >
      <template v-if="store.isBanned">
        <p
          class="account-menu__notice"
          data-test="banned-notice"
        >
          该账号已被封禁，无法进入空间或后台。
        </p>
      </template>
      <template v-else>
        <button
          type="button"
          role="menuitem"
          class="account-menu__item"
          data-test="edit-display-name"
          @click="editName"
        >
          修改昵称
        </button>
        <RouterLink
          role="menuitem"
          data-test="spaces"
          class="account-menu__item"
          :to="{ name: 'spaces' }"
          @click="close"
        >
          我的空间
        </RouterLink>
        <RouterLink
          role="menuitem"
          class="account-menu__item"
          :to="{ name: 'credits' }"
          data-test="credits"
          @click="close"
        >
          积分与充值
        </RouterLink>
        <RouterLink
          v-if="store.isAdmin"
          role="menuitem"
          data-test="admin"
          class="account-menu__item"
          :to="{ name: 'admin' }"
          @click="close"
        >
          后台
        </RouterLink>
      </template>
      <button
        type="button"
        role="menuitem"
        data-test="logout"
        class="account-menu__item account-menu__item--danger"
        @click="requestLogout"
      >
        登出
      </button>
    </div>

    <ConfirmDialog
      :open="confirmingLogout"
      title="退出登录"
      content="退出后需要重新登录才能进入我的空间。"
      confirm-text="退出登录"
      @confirm="confirmLogout"
      @cancel="cancelLogout"
    />
  </div>
</template>

<style scoped lang="scss">
.account-menu {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
}

.account-menu--guest {
  gap: 10px;
}

.account-menu__entry {
  padding: 8px 14px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--bone);
  border: 1px solid transparent;
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    border-color 0.2s ease,
    background-color 0.2s ease;
}

.account-menu__entry:hover {
  border-color: var(--ash);
}

.account-menu__entry--accent {
  color: var(--night);
  background: var(--volt);
}

.account-menu__entry--accent:hover {
  background: var(--bone);
  border-color: var(--bone);
}

.account-menu__trigger {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  max-width: 180px;
  padding: 8px 14px;
  overflow: hidden;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.06em;
  color: var(--bone);
  text-overflow: ellipsis;
  white-space: nowrap;
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
  transition:
    border-color 0.2s ease,
    color 0.2s ease;
}

.account-menu__avatar {
  width: 24px;
  height: 24px;
  flex: none;
  object-fit: cover;
  border-radius: 50%;
}

.account-menu__avatar--fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 600;
  color: var(--night);
  background: var(--volt);
}

.account-menu__avatar--banned {
  color: var(--night);
  background: var(--dusk);
}

.account-menu__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-menu__trigger:hover {
  color: var(--volt);
  border-color: var(--haze);
}

.account-menu__panel {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 184px;
  padding: 6px;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
  box-shadow: 0 20px 48px color-mix(in srgb, var(--night) 80%, transparent);
}

.account-menu__name-form {
  width: min(250px, 80vw);
  padding: 12px;
  color: var(--bone);

  label {
    display: grid;
    gap: 6px;
    font-size: 13px;
  }

  input {
    min-width: 0;
    padding: 8px 10px;
    color: var(--bone);
    background: var(--night);
    border: 1px solid var(--ash);
    border-radius: 6px;
  }
}

.account-menu__notice {
  max-width: 220px;
  padding: 8px 12px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--dusk);
}

.account-menu__item {
  padding: 10px 12px;
  font-size: 13px;
  color: var(--bone);
  text-align: left;
  background: transparent;
  border: 0;
  border-radius: 6px;
  transition:
    color 0.2s ease,
    background-color 0.2s ease;
}

.account-menu__item:hover {
  color: var(--volt);
  background: var(--ash);
}

.account-menu__item--danger {
  color: var(--dusk);
}

.account-menu__item--danger:hover {
  color: var(--dusk);
}

/* 390px 首页/公共头部：压缩入口间距，保证登录、注册与素材库 CTA 同排。 */
@media (max-width: 600px) {
  .account-menu--guest {
    gap: 6px;
  }

  .account-menu__entry {
    padding: 6px 9px;
    font-size: 10px;
    letter-spacing: 0.08em;
  }

  .account-menu__trigger {
    max-width: 148px;
    padding: 6px 10px;
    font-size: 11px;
  }

  .account-menu__avatar {
    width: 20px;
    height: 20px;
  }
}
</style>
