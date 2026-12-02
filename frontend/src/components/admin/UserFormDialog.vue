<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { UserRole, UserVO } from '@/api/types'

export interface UserFormValues {
  userAccount: string
  userName: string
  userProfile: string
  userAvatar: string
  userRole: UserRole
}

const props = withDefaults(
  defineProps<{
    open: boolean
    mode: 'create' | 'edit'
    user?: UserVO | null
    submitting?: boolean
    error?: string | null
    isSelf?: boolean
  }>(),
  { user: null, submitting: false, error: null, isSelf: false }
)

const emit = defineEmits<{
  close: []
  submit: [values: UserFormValues]
}>()

const account = ref('')
const name = ref('')
const profile = ref('')
const avatar = ref('')
const role = ref<UserRole>('user')
const localError = ref('')
const accountInput = ref<HTMLInputElement | null>(null)

function resetFromProps(): void {
  account.value = props.user?.userAccount ?? ''
  name.value = props.user?.userName ?? ''
  profile.value = props.user?.userProfile ?? ''
  avatar.value = props.user?.userAvatar ?? ''
  role.value = props.user?.userRole ?? 'user'
  localError.value = ''
}

function close(): void {
  if (props.submitting) return
  emit('close')
}

function submit(): void {
  if (props.submitting) return
  if (props.mode === 'create' && account.value.trim().length < 4) {
    localError.value = '账号至少 4 个字符'
    return
  }
  localError.value = ''
  emit('submit', {
    userAccount: account.value.trim(),
    userName: name.value.trim(),
    userProfile: profile.value.trim(),
    userAvatar: avatar.value.trim(),
    userRole: role.value
  })
}

function handleKeydown(event: KeyboardEvent): void {
  if (!props.open) return
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
  }
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      resetFromProps()
      document.addEventListener('keydown', handleKeydown)
      await nextTick()
      accountInput.value?.focus()
      return
    }
    document.removeEventListener('keydown', handleKeydown)
  },
  { immediate: true }
)

watch(
  () => props.user,
  () => {
    if (props.open) resetFromProps()
  }
)

onBeforeUnmount(() => document.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="user-form"
      data-test="user-form"
    >
      <div
        class="user-form__overlay"
        @click="close"
      />
      <form
        class="user-form__panel"
        role="dialog"
        aria-modal="true"
        :aria-label="mode === 'create' ? '新建用户' : '编辑用户'"
        @submit.prevent="submit"
      >
        <header class="user-form__head">
          <p class="eyebrow">
            ADMIN / USERS
          </p>
          <h2 class="user-form__title">
            {{ mode === 'create' ? '新建用户' : '编辑用户' }}
          </h2>
          <button
            type="button"
            class="user-form__close"
            data-test="user-form-cancel"
            aria-label="关闭"
            :disabled="submitting"
            @click="close"
          >
            ×
          </button>
        </header>

        <label class="user-form__field">
          <span>账号</span>
          <input
            ref="accountInput"
            v-model="account"
            data-test="user-form-account"
            type="text"
            autocomplete="off"
            :readonly="mode === 'edit'"
            :disabled="submitting"
          >
        </label>

        <label class="user-form__field">
          <span>昵称</span>
          <input
            v-model="name"
            data-test="user-form-name"
            type="text"
            :disabled="submitting"
          >
        </label>

        <label class="user-form__field">
          <span>简介</span>
          <textarea
            v-model="profile"
            data-test="user-form-profile"
            rows="3"
            :disabled="submitting"
          />
        </label>

        <label class="user-form__field">
          <span>头像 URL</span>
          <input
            v-model="avatar"
            data-test="user-form-avatar"
            type="text"
            :disabled="submitting"
          >
        </label>

        <label class="user-form__field">
          <span>角色</span>
          <select
            v-model="role"
            data-test="user-form-role"
            :disabled="submitting || isSelf"
          >
            <option value="user">普通用户</option>
            <option value="admin">管理员</option>
            <option value="ban">封禁</option>
          </select>
        </label>
        <p
          v-if="isSelf"
          class="user-form__hint"
        >
          不能在这里修改自己的角色。
        </p>

        <p
          v-if="localError || error"
          class="user-form__error"
          role="alert"
          data-test="user-form-error"
        >
          {{ localError || error }}
        </p>

        <footer class="user-form__actions">
          <button
            type="button"
            class="user-form__button"
            data-test="user-form-cancel"
            :disabled="submitting"
            @click="close"
          >
            取消
          </button>
          <button
            type="submit"
            class="user-form__button user-form__button--primary"
            data-test="user-form-submit"
            :disabled="submitting"
          >
            {{ submitting ? '保存中…' : '保存' }}
          </button>
        </footer>
      </form>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.user-form {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  padding: 24px;
}

.user-form__overlay {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--night) 72%, transparent);
}

.user-form__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: min(520px, 100%);
  max-height: min(720px, 90vh);
  padding: 28px;
  overflow-y: auto;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
  box-shadow: 0 24px 64px color-mix(in srgb, var(--night) 80%, transparent);
}

.user-form__head {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-bottom: 4px;
}

.user-form__title {
  font-family: var(--font-display);
  font-size: 28px;
  font-weight: 700;
  color: var(--bone);
}

.user-form__close {
  position: absolute;
  top: -8px;
  right: -8px;
  width: 32px;
  height: 32px;
  font-size: 22px;
  line-height: 1;
  color: var(--haze);
  background: transparent;
  border: 0;
}

.user-form__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--dusk);
}

.user-form__field input,
.user-form__field textarea,
.user-form__field select {
  width: 100%;
  padding: 10px 12px;
  font-family: var(--font-body);
  font-size: 14px;
  letter-spacing: 0;
  text-transform: none;
  color: var(--bone);
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 6px;
}

.user-form__field input:focus-visible,
.user-form__field textarea:focus-visible,
.user-form__field select:focus-visible {
  outline: 2px solid var(--volt);
  outline-offset: 2px;
}

.user-form__field input:disabled,
.user-form__field textarea:disabled,
.user-form__field select:disabled {
  opacity: 0.55;
}

.user-form__hint {
  margin-top: -4px;
  font-size: 12px;
  color: var(--haze);
}

.user-form__error {
  padding: 10px 12px;
  font-size: 13px;
  color: var(--bone);
  background: color-mix(in srgb, var(--rust) 22%, transparent);
  border: 1px solid color-mix(in srgb, var(--rust) 55%, transparent);
  border-radius: 6px;
}

.user-form__actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 6px;
}

.user-form__button {
  padding: 10px 20px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--bone);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.user-form__button--primary {
  color: var(--night);
  background: var(--volt);
  border-color: var(--volt);
}

.user-form__button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
</style>
