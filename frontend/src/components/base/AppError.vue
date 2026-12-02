<script setup lang="ts">
withDefaults(
  defineProps<{
    message?: string
  }>(),
  { message: '加载失败，请稍后重试' }
)

const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <div
    class="app-error"
    role="alert"
  >
    <p class="app-error__message">
      {{ message }}
    </p>
    <button
      type="button"
      class="app-error__retry"
      @click="emit('retry')"
    >
      重试
    </button>
  </div>
</template>

<style scoped lang="scss">
.app-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 40px 24px;
  text-align: center;
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.app-error__message {
  max-width: 42ch;
  font-size: 14px;
  line-height: 1.6;
  color: var(--haze);
}

.app-error__retry {
  padding: 10px 20px;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--dusk);
  background: transparent;
  border: 1px solid var(--dusk);
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    background-color 0.2s ease;
}

.app-error__retry:hover {
  color: var(--night);
  background: var(--dusk);
}
</style>
