<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    content?: string
    confirmText?: string
    cancelText?: string
  }>(),
  { content: '', confirmText: '确认', cancelText: '取消' }
)

const emit = defineEmits<{ confirm: []; cancel: [] }>()

const panel = ref<HTMLElement | null>(null)
const cancelButton = ref<HTMLButtonElement | null>(null)
let previouslyFocused: HTMLElement | null = null

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function focusables(): HTMLElement[] {
  return Array.from(panel.value?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
}

/** 打开时把焦点移入面板；Escape 取消；Tab / Shift+Tab 只在面板内循环。 */
function handleKeydown(event: KeyboardEvent): void {
  if (!props.open) return
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('cancel')
    return
  }
  if (event.key !== 'Tab') return

  // 自己驱动焦点顺序：macOS WebKit 默认 Tab 会跳过按钮，交给浏览器会跑出弹窗。
  const items = focusables()
  event.preventDefault()
  if (items.length === 0) {
    panel.value?.focus()
    return
  }
  const active = document.activeElement as HTMLElement | null
  const index = active ? items.indexOf(active) : -1
  const next = event.shiftKey
    ? items[index <= 0 ? items.length - 1 : index - 1]
    : items[index === -1 || index === items.length - 1 ? 0 : index + 1]
  next.focus()
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      previouslyFocused =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
      document.addEventListener('keydown', handleKeydown)
      await nextTick()
      ;(cancelButton.value ?? panel.value)?.focus()
      return
    }
    document.removeEventListener('keydown', handleKeydown)
    previouslyFocused?.focus()
    previouslyFocused = null
  },
  { immediate: true }
)

onBeforeUnmount(() => document.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="confirm-dialog"
    >
      <div class="confirm-dialog__overlay" />
      <div
        ref="panel"
        class="confirm-dialog__panel"
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        :aria-label="title"
      >
        <h2 class="confirm-dialog__title">
          {{ title }}
        </h2>
        <p
          v-if="content"
          class="confirm-dialog__content"
        >
          {{ content }}
        </p>
        <div class="confirm-dialog__actions">
          <button
            ref="cancelButton"
            type="button"
            class="confirm-dialog__button"
            data-test="cancel"
            @click="emit('cancel')"
          >
            {{ cancelText }}
          </button>
          <button
            type="button"
            class="confirm-dialog__button confirm-dialog__button--primary"
            data-test="confirm"
            @click="emit('confirm')"
          >
            {{ confirmText }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.confirm-dialog {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 24px;
}

.confirm-dialog__overlay {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--night) 72%, transparent);
}

.confirm-dialog__panel {
  position: relative;
  width: min(420px, 100%);
  padding: 28px;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
  box-shadow: 0 24px 64px color-mix(in srgb, var(--night) 80%, transparent);
}

.confirm-dialog__title {
  font-family: var(--font-display);
  font-size: 24px;
  font-weight: 700;
  letter-spacing: 0.01em;
  text-transform: uppercase;
  color: var(--bone);
}

.confirm-dialog__content {
  margin-top: 10px;
  font-size: 14px;
  line-height: 1.6;
  color: var(--haze);
}

.confirm-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 24px;
}

.confirm-dialog__button {
  padding: 10px 20px;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--bone);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.confirm-dialog__button:hover {
  border-color: var(--haze);
}

.confirm-dialog__button--primary {
  color: var(--night);
  background: var(--dusk);
  border-color: var(--dusk);
}

.confirm-dialog__button--primary:hover {
  background: var(--ember);
  border-color: var(--ember);
}
</style>
