<script setup lang="ts">
import { nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { spaceApi } from '@/api/spaces'
import type { SpaceVO } from '@/api/types'

const props = defineProps<{ open: boolean; space: SpaceVO }>()

const emit = defineEmits<{ close: []; saved: [] }>()

const name = ref('')
const description = ref('')
const errors = reactive({ name: '' })
const formError = ref('')
const submitting = ref(false)
const panel = ref<HTMLElement | null>(null)
const nameInput = ref<HTMLInputElement | null>(null)
let previouslyFocused: HTMLElement | null = null

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function resetForm(): void {
  name.value = props.space.spaceName
  description.value = props.space.spaceDesc ?? ''
  errors.name = ''
  formError.value = ''
}

function validate(): boolean {
  errors.name = name.value.trim() === '' ? '请输入空间名称' : ''
  return errors.name === ''
}

function close(): void {
  if (submitting.value) return
  emit('close')
}

function focusables(): HTMLElement[] {
  return Array.from(panel.value?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
}

/** 打开时聚焦名称输入；Escape 关闭；Tab / Shift+Tab 只在弹窗内循环。 */
function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }
  if (event.key !== 'Tab' || !props.open) return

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

async function submit(): Promise<void> {
  if (submitting.value) return
  formError.value = ''
  if (!validate()) return

  submitting.value = true
  try {
    await spaceApi.update({
      id: props.space.id,
      spaceName: name.value.trim(),
      spaceDesc: description.value.trim()
    })
    emit('saved')
  } catch (error) {
    formError.value = error instanceof Error ? error.message : '保存空间失败，请稍后重试'
  } finally {
    submitting.value = false
  }
}

watch(
  () => props.open,
  async (open) => {
    if (!open) {
      document.removeEventListener('keydown', handleKeydown)
      previouslyFocused?.focus()
      previouslyFocused = null
      return
    }
    resetForm()
    previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    document.addEventListener('keydown', handleKeydown)
    await nextTick()
    nameInput.value?.focus()
  },
  { immediate: true }
)

onBeforeUnmount(() => document.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <div
    v-if="open"
    class="space-edit"
    data-test="space-edit-dialog"
    @click.self="close"
  >
    <section
      ref="panel"
      class="space-edit__panel"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      aria-labelledby="space-edit-title"
    >
      <header class="space-edit__head">
        <div>
          <p class="eyebrow">
            WORKSPACE · EDIT SPACE
          </p>
          <h2
            id="space-edit-title"
            class="space-edit__title"
          >
            编辑空间
          </h2>
        </div>
        <button
          type="button"
          class="space-edit__close"
          aria-label="关闭编辑空间弹窗"
          data-test="space-edit-close"
          :disabled="submitting"
          @click="close"
        >
          ×
        </button>
      </header>

      <form
        class="space-edit__form"
        novalidate
        data-test="space-edit-form"
        @submit.prevent="submit"
      >
        <p
          v-if="formError"
          class="space-edit__error"
          role="alert"
          data-test="space-edit-form-error"
        >
          {{ formError }}
        </p>

        <div class="space-edit__field">
          <label
            class="space-edit__label"
            for="space-edit-name"
          >
            空间名称
          </label>
          <input
            id="space-edit-name"
            ref="nameInput"
            v-model="name"
            class="space-edit__input"
            type="text"
            maxlength="30"
            autocomplete="off"
            data-test="space-edit-name"
            :disabled="submitting"
            :aria-invalid="errors.name !== ''"
            :aria-describedby="errors.name !== '' ? 'space-edit-name-error' : undefined"
          >
          <p
            v-if="errors.name"
            id="space-edit-name-error"
            class="space-edit__field-error"
            role="alert"
            data-test="space-edit-name-error"
          >
            {{ errors.name }}
          </p>
        </div>

        <div class="space-edit__field">
          <label
            class="space-edit__label"
            for="space-edit-desc"
          >
            描述
            <span class="space-edit__optional">选填</span>
          </label>
          <textarea
            id="space-edit-desc"
            v-model="description"
            class="space-edit__input space-edit__textarea"
            rows="3"
            maxlength="200"
            data-test="space-edit-desc"
            :disabled="submitting"
          />
        </div>

        <footer class="space-edit__actions">
          <button
            type="button"
            class="space-edit__cancel"
            data-test="space-edit-cancel"
            :disabled="submitting"
            @click="close"
          >
            取消
          </button>
          <button
            type="submit"
            class="space-edit__submit"
            data-test="space-edit-submit"
            :disabled="submitting"
          >
            {{ submitting ? '保存中…' : '保存' }}
          </button>
        </footer>
      </form>
    </section>
  </div>
</template>

<style scoped lang="scss">
.space-edit {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: color-mix(in srgb, var(--night) 82%, transparent);
}

.space-edit__panel {
  width: min(520px, 100%);
  max-height: calc(100vh - 48px);
  padding: 24px;
  overflow-y: auto;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.space-edit__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

.space-edit__title {
  font-family: var(--font-display);
  font-size: 32px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--bone);
}

.space-edit__close {
  padding: 0 6px;
  font-size: 24px;
  line-height: 1;
  color: var(--haze);
  background: transparent;
  border: 0;
}

.space-edit__close:hover {
  color: var(--bone);
}

.space-edit__close:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.space-edit__form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.space-edit__field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.space-edit__label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--haze);
}

.space-edit__optional {
  margin-left: 6px;
  font-size: 9px;
  letter-spacing: 0.08em;
  color: var(--haze);
  text-transform: none;
}

.space-edit__input {
  width: 100%;
  padding: 10px 12px;
  font-family: var(--font-body);
  font-size: 14px;
  color: var(--bone);
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 6px;
}

.space-edit__input:focus-visible {
  border-color: var(--volt);
  outline: none;
}

.space-edit__input:disabled {
  opacity: 0.6;
}

.space-edit__textarea {
  resize: vertical;
}

.space-edit__error,
.space-edit__field-error {
  font-size: 12px;
  line-height: 1.5;
  color: var(--dusk);
}

.space-edit__actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 4px;
}

.space-edit__cancel,
.space-edit__submit {
  padding: 10px 20px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  border-radius: var(--radius-pill);
}

.space-edit__cancel {
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
}

.space-edit__submit {
  color: var(--night);
  background: var(--volt);
  border: 1px solid var(--volt);
}

.space-edit__submit:disabled,
.space-edit__cancel:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

@media (max-width: 560px) {
  .space-edit {
    padding: 12px;
  }

  .space-edit__panel {
    padding: 18px;
  }
}
</style>
