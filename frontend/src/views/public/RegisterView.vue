<script setup lang="ts">
import { reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { authApi } from '@/api/auth'

const router = useRouter()

const account = ref('')
const password = ref('')
const passwordConfirm = ref('')
const errors = reactive({ account: '', password: '', passwordConfirm: '' })
const formError = ref('')
const submitting = ref(false)

function passwordError(): string {
  if (password.value === '') return '请输入密码'
  if (password.value.length < 8) return '密码至少 8 位'
  return ''
}

function confirmationError(): string {
  if (passwordConfirm.value === '') return '请再次输入密码'
  return passwordConfirm.value === password.value ? '' : '两次输入的密码不一致'
}

function validate(): boolean {
  errors.account = account.value.trim() === '' ? '请输入账号' : ''
  errors.password = passwordError()
  errors.passwordConfirm = confirmationError()
  return errors.account === '' && errors.password === '' && errors.passwordConfirm === ''
}

async function submit(): Promise<void> {
  if (submitting.value) return
  formError.value = ''
  if (!validate()) return

  submitting.value = true
  try {
    const userAccount = account.value.trim()
    await authApi.register({
      userAccount,
      userPassword: password.value,
      checkPassword: passwordConfirm.value
    })
    await router.push({ name: 'login', query: { account: userAccount, registered: '1' } })
  } catch (error) {
    // 账号重复等后端错误保留已填内容，并把消息放在表单顶部。
    formError.value = error instanceof Error ? error.message : '注册失败，请稍后重试'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="auth-card">
    <p class="eyebrow">
      ACCOUNT · REGISTER
    </p>
    <h1 class="auth-card__title">
      注册
    </h1>
    <p class="auth-card__intro">
      创建 LUMEN 账号，开始整理你的视觉素材。
    </p>

    <form
      class="auth-form"
      novalidate
      @submit.prevent="submit"
    >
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
          for="register-account"
        >
          账号
        </label>
        <input
          id="register-account"
          v-model="account"
          class="auth-field__input"
          type="text"
          autocomplete="username"
          data-test="account"
          :aria-invalid="errors.account !== ''"
          :aria-describedby="errors.account !== '' ? 'register-account-error' : undefined"
        >
        <p
          v-if="errors.account"
          id="register-account-error"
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
          for="register-password"
        >
          密码
        </label>
        <input
          id="register-password"
          v-model="password"
          class="auth-field__input"
          type="password"
          autocomplete="new-password"
          data-test="password"
          :aria-invalid="errors.password !== ''"
          :aria-describedby="errors.password !== '' ? 'register-password-error' : undefined"
        >
        <p
          v-if="errors.password"
          id="register-password-error"
          class="auth-field__error"
          role="alert"
          data-test="password-error"
        >
          {{ errors.password }}
        </p>
      </div>

      <div class="auth-field">
        <label
          class="auth-field__label"
          for="register-password-confirm"
        >
          确认密码
        </label>
        <input
          id="register-password-confirm"
          v-model="passwordConfirm"
          class="auth-field__input"
          type="password"
          autocomplete="new-password"
          data-test="password-confirm"
          :aria-invalid="errors.passwordConfirm !== ''"
          :aria-describedby="errors.passwordConfirm !== '' ? 'register-password-confirm-error' : undefined"
        >
        <p
          v-if="errors.passwordConfirm"
          id="register-password-confirm-error"
          class="auth-field__error"
          role="alert"
          data-test="password-confirm-error"
        >
          {{ errors.passwordConfirm }}
        </p>
      </div>

      <button
        type="submit"
        class="auth-form__submit"
        data-test="submit"
        :disabled="submitting"
      >
        {{ submitting ? '注册中…' : '注册' }}
      </button>
    </form>

    <p class="auth-card__switch">
      已有账号？
      <RouterLink to="/login">
        登录
      </RouterLink>
    </p>
  </section>
</template>

<style scoped lang="scss" src="../../styles/auth-form.scss"></style>
