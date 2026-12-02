<script setup lang="ts">
import { useUserStore } from '@/stores/user'

const store = useUserStore()

/**
 * 会话恢复失败（网络/服务异常）时提供重试入口。
 * `fetchCurrentUser()` 进入时清空 sessionError，成功后用户恢复登录态，提示条随之消失；
 * 40100（游客）不会设置 sessionError，因此正常访客看不到它。
 */
async function retry(): Promise<void> {
  await store.fetchCurrentUser()
}
</script>

<template>
  <div
    v-if="store.sessionError"
    class="session-error"
    role="alert"
    data-test="session-error"
  >
    <p class="session-error__message">
      会话恢复失败：{{ store.sessionError }}。你仍可浏览公开内容。
    </p>
    <button
      type="button"
      class="session-error__retry"
      data-test="session-retry"
      :disabled="store.loading"
      @click="retry"
    >
      {{ store.loading ? '重试中…' : '重试' }}
    </button>
  </div>
</template>

<style scoped lang="scss">
.session-error {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  align-items: center;
  justify-content: space-between;
  padding: 8px clamp(20px, 5vw, 72px);
  background: color-mix(in srgb, var(--dusk) 14%, var(--charcoal));
  border-bottom: 1px solid color-mix(in srgb, var(--dusk) 40%, transparent);
}

.session-error__message {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
  line-height: 1.6;
  color: var(--bone);
}

.session-error__retry {
  flex: none;
  padding: 6px 14px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--night);
  background: var(--dusk);
  border: 1px solid var(--dusk);
  border-radius: var(--radius-pill);
  transition: background-color 0.2s ease;
}

.session-error__retry:hover:not(:disabled) {
  background: var(--bone);
  border-color: var(--bone);
}

.session-error__retry:disabled {
  cursor: wait;
  opacity: 0.6;
}
</style>
