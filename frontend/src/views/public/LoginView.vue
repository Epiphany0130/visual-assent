<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import { useUserStore } from '@/stores/user'

const route = useRoute()
const router = useRouter()
const store = useUserStore()

/** 查询参数可能是数组或 null，这里统一成单个字符串。 */
function queryString(value: unknown): string | null {
  const first = Array.isArray(value) ? value[0] : value
  return typeof first === 'string' && first !== '' ? first : null
}

/** 只接受站内路径，避免把 redirect 变成跨站跳板。 */
function redirectTarget(): string | null {
  const target = queryString(route.query.redirect)
  return target !== null && target.startsWith('/') && !target.startsWith('//') ? target : null
}

// 注册成功后登录页通过 ?account= 预填账号，并用 ?registered=1 显示成功提示；
// 密码永远只存在组件内存里。
const account = ref(queryString(route.query.account) ?? '')
const registered = computed(() => queryString(route.query.registered) === '1')
const password = ref('')
const errors = reactive({ account: '', password: '' })
const formError = ref('')
const bannedMessage = ref(
  store.isBanned ? '账号已封禁，无法进入工作空间。请联系管理员。' : ''
)
const submitting = ref(false)

function validate(): boolean {
  errors.account = account.value.trim() === '' ? '请输入账号' : ''
  errors.password = password.value === '' ? '请输入密码' : ''
  return errors.account === '' && errors.password === ''
}

async function submit(): Promise<void> {
  if (submitting.value) return
  formError.value = ''
  bannedMessage.value = ''
  if (!validate()) return

  submitting.value = true
  try {
    const session = await store.login({
      userAccount: account.value.trim(),
      userPassword: password.value
    })
    // 封禁账号登录成功但不算已登录：留在登录页并说明原因，不跳转工作台。
    if (session.userRole === 'ban') {
      bannedMessage.value = '账号已封禁，无法进入工作空间。请联系管理员。'
      return
    }
    await router.replace(redirectTarget() ?? { name: 'spaces' })
  } catch (error) {
    // 真实后端封禁账号返回 40300，与 mock 的“登录成功但 userRole=ban”不同。
    if (error instanceof ApiError && error.code === 40300) {
      bannedMessage.value = error.message || '账号已封禁，无法进入工作空间。请联系管理员。'
    } else {
      formError.value = error instanceof Error ? error.message : '登录失败，请稍后重试'
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="auth-card">
    <p class="eyebrow">
      ACCOUNT · LOGIN
    </p>
    <h1 class="auth-card__title">
      登录
    </h1>
    <p class="auth-card__intro">
      使用 LUMEN 账号进入你的空间。
    </p>

    <p
      v-if="registered"
      class="auth-card__success"
      role="status"
      data-test="register-success"
    >
      注册成功，请登录
    </p>

    <form
      class="auth-form"
      novalidate
      @submit.prevent="submit"
    >
      <p
        v-if="bannedMessage"
        class="auth-form__error"
        role="alert"
        data-test="banned-message"
      >
        {{ bannedMessage }}
      </p>

      <p
        v-if="formError"
        class="auth-form__error"
        role="alert"
        data-test="form-error"
      >
        {{ formError }}
      </p>

      <div class="auth-field">
        <label
          class="auth-field__label"
          for="login-account"
        >
          账号
        </label>
        <input
          id="login-account"
          v-model="account"
          class="auth-field__input"
          type="text"
          autocomplete="username"
          data-test="account"
          :aria-invalid="errors.account !== ''"
          :aria-describedby="errors.account !== '' ? 'login-account-error' : undefined"
        >
        <p
          v-if="errors.account"
          id="login-account-error"
          class="auth-field__error"
          role="alert"
          data-test="account-error"
        >
          {{ errors.account }}
        </p>
      </div>

      <div class="auth-field">
        <label
          class="auth-field__label"
          for="login-password"
        >
          密码
        </label>
        <input
          id="login-password"
          v-model="password"
          class="auth-field__input"
          type="password"
          autocomplete="current-password"
          data-test="password"
          :aria-invalid="errors.password !== ''"
          :aria-describedby="errors.password !== '' ? 'login-password-error' : undefined"
        >
        <p
          v-if="errors.password"
          id="login-password-error"
          class="auth-field__error"
          role="alert"
          data-test="password-error"
        >
          {{ errors.password }}
        </p>
      </div>

      <button
        type="submit"
        class="auth-form__submit"
        data-test="submit"
        :disabled="submitting"
      >
        {{ submitting ? '登录中…' : '登录' }}
      </button>
    </form>

    <p class="auth-card__switch">
      还没有账号？
      <RouterLink to="/register">
        注册
      </RouterLink>
    </p>
  </section>
</template>

<style scoped lang="scss" src="../../styles/auth-form.scss"></style>
