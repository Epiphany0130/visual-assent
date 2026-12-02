<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { spaceApi } from '@/api/spaces'
import type { LevelInfo } from '@/api/types'

const props = withDefaults(
  defineProps<{
    open: boolean
    levels: LevelInfo[]
    levelsLoading?: boolean
    levelsError?: string | null
  }>(),
  { levelsLoading: false, levelsError: null }
)

const emit = defineEmits<{ close: []; created: [id: string]; retryLevels: [] }>()

const name = ref('')
const description = ref('')
const level = ref<number | null>(null)
const spaceType = ref(0)
const errors = reactive({ name: '', level: '' })
const formError = ref('')
const submitting = ref(false)
const panel = ref<HTMLElement | null>(null)
const nameInput = ref<HTMLInputElement | null>(null)
let previouslyFocused: HTMLElement | null = null

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const selectedLevel = computed(
  () => props.levels.find((item) => item.value === level.value) ?? null
)

function formatSize(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`
  return `${bytes} B`
}

function resetForm(): void {
  name.value = ''
  description.value = ''
  level.value = props.levels[0]?.value ?? null
  spaceType.value = 0
  errors.name = ''
  errors.level = ''
  formError.value = ''
}

function validate(): boolean {
  errors.name = name.value.trim() === '' ? '请输入空间名称' : ''
  errors.level = level.value === null ? '请选择空间等级' : ''
  return errors.name === '' && errors.level === ''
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
  if (submitting.value || props.levels.length === 0) return
  formError.value = ''
  if (!validate()) return

  submitting.value = true
  try {
    const id = await spaceApi.add({
      spaceName: name.value.trim(),
      spaceDesc: description.value.trim() || undefined,
      spaceLevel: level.value ?? undefined,
      spaceType: spaceType.value
    })
    const createdId = id
    resetForm()
    emit('created', createdId)
  } catch (error) {
    formError.value = error instanceof Error ? error.message : '创建空间失败，请稍后重试'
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

// 等级列表异步到达（或重试成功）后补上默认等级；已选等级仍然有效时不覆盖。
watch(
  () => props.levels,
  (levels) => {
    if (level.value !== null && levels.some((item) => item.value === level.value)) return
    level.value = levels[0]?.value ?? null
  },
  { immediate: true }
)
</script>

<template>
  <div
    v-if="open"
    class="create-space"
    data-test="create-space-dialog"
    @click.self="close"
  >
    <section
      ref="panel"
      class="create-space__panel"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      aria-labelledby="create-space-title"
    >
      <header class="create-space__head">
        <div>
          <p class="eyebrow">
            WORKSPACE · NEW SPACE
          </p>
          <h2
            id="create-space-title"
            class="create-space__title"
          >
            创建空间
          </h2>
        </div>
        <button
          type="button"
          class="create-space__close"
          aria-label="关闭创建空间弹窗"
          data-test="space-close"
          :disabled="submitting"
          @click="close"
        >
          ×
        </button>
      </header>

      <form
        class="create-space__form"
        novalidate
        data-test="space-submit"
        @submit.prevent="submit"
      >
        <p
          v-if="formError"
          class="create-space__error"
          role="alert"
          data-test="space-form-error"
        >
          {{ formError }}
        </p>

        <div class="create-space__field">
          <label
            class="create-space__label"
            for="space-name"
          >
            空间名称
          </label>
          <input
            id="space-name"
            ref="nameInput"
            v-model="name"
            class="create-space__input"
            type="text"
            maxlength="30"
            autocomplete="off"
            data-test="space-name"
            :disabled="submitting"
            :aria-invalid="errors.name !== ''"
            :aria-describedby="errors.name !== '' ? 'space-name-error' : undefined"
          >
          <p
            v-if="errors.name"
            id="space-name-error"
            class="create-space__field-error"
            role="alert"
            data-test="space-name-error"
          >
            {{ errors.name }}
          </p>
        </div>

        <div class="create-space__field">
          <label
            class="create-space__label"
            for="space-desc"
          >
            描述
            <span class="create-space__optional">选填</span>
          </label>
          <textarea
            id="space-desc"
            v-model="description"
            class="create-space__input create-space__textarea"
            rows="3"
            maxlength="200"
            data-test="space-desc"
            :disabled="submitting"
          />
        </div>

        <div class="create-space__field">
          <label
            class="create-space__label"
            for="space-level"
          >
            空间等级
          </label>
          <select
            id="space-level"
            v-model.number="level"
            class="create-space__input"
            data-test="space-level"
            :disabled="submitting || levels.length === 0"
            :aria-invalid="errors.level !== ''"
            :aria-describedby="errors.level !== '' ? 'space-level-error' : undefined"
          >
            <option
              v-for="item in levels"
              :key="item.value"
              :value="item.value"
            >
              {{ item.text }}
            </option>
          </select>
          <p
            v-if="levelsLoading && levels.length === 0"
            class="create-space__hint"
            role="status"
            data-test="space-level-loading"
          >
            空间等级加载中…
          </p>
          <p
            v-else-if="levelsError"
            class="create-space__field-error"
            role="alert"
            data-test="space-level-error"
          >
            {{ levelsError }}
            <button
              type="button"
              class="create-space__retry"
              @click="emit('retryLevels')"
            >
              重试
            </button>
          </p>
          <p
            v-if="selectedLevel"
            class="create-space__hint"
            data-test="space-level-limits"
          >
            最多 {{ selectedLevel.maxCount }} 张图片 · {{ formatSize(selectedLevel.maxSize) }} 存储
          </p>
          <p
            v-if="errors.level"
            id="space-level-error"
            class="create-space__field-error"
            role="alert"
            data-test="space-level-required"
          >
            {{ errors.level }}
          </p>
        </div>

        <fieldset class="create-space__field create-space__types">
          <legend class="create-space__label">
            空间类型
          </legend>
          <label class="create-space__type">
            <input
              v-model="spaceType"
              type="radio"
              name="space-type"
              :value="0"
              data-test="space-type-private"
              :disabled="submitting"
            >
            <span>私有空间</span>
          </label>
          <label class="create-space__type">
            <input
              v-model="spaceType"
              type="radio"
              name="space-type"
              :value="1"
              data-test="space-type-team"
              :disabled="submitting"
            >
            <span>团队空间</span>
          </label>
        </fieldset>

        <footer class="create-space__actions">
          <button
            type="button"
            class="create-space__cancel"
            :disabled="submitting"
            @click="close"
          >
            取消
          </button>
          <button
            type="submit"
            class="create-space__submit"
            data-test="space-submit-button"
            :disabled="submitting || levels.length === 0"
          >
            {{ submitting ? '创建中…' : '创建空间' }}
          </button>
        </footer>
      </form>
    </section>
  </div>
</template>

<style scoped lang="scss">
.create-space {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: color-mix(in srgb, var(--night) 82%, transparent);
}

.create-space__panel {
  width: min(520px, 100%);
  max-height: calc(100vh - 48px);
  padding: 24px;
  overflow-y: auto;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.create-space__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

.create-space__title {
  font-family: var(--font-display);
  font-size: 32px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--bone);
}

.create-space__close {
  padding: 0 6px;
  font-size: 24px;
  line-height: 1;
  color: var(--haze);
  background: transparent;
  border: 0;
}

.create-space__close:hover {
  color: var(--bone);
}

.create-space__close:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.create-space__form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.create-space__field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.create-space__label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--haze);
}

.create-space__optional {
  margin-left: 6px;
  font-size: 9px;
  letter-spacing: 0.08em;
  color: var(--haze);
  text-transform: none;
}

.create-space__input {
  width: 100%;
  padding: 10px 12px;
  font-family: var(--font-body);
  font-size: 14px;
  color: var(--bone);
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 6px;
}

.create-space__input:focus-visible {
  border-color: var(--volt);
  outline: none;
}

.create-space__input:disabled {
  opacity: 0.6;
}

.create-space__textarea {
  resize: vertical;
}

.create-space__hint {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
  color: var(--haze);
}

.create-space__error,
.create-space__field-error {
  font-size: 12px;
  line-height: 1.5;
  color: var(--dusk);
}

.create-space__retry {
  margin-left: 6px;
  padding: 0;
  font-size: 12px;
  color: var(--dusk);
  text-decoration: underline;
  background: transparent;
  border: 0;
}

.create-space__types {
  flex-direction: row;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  border: 0;
}

.create-space__types legend {
  float: left;
  width: 100%;
  margin-bottom: 4px;
}

.create-space__type {
  display: flex;
  gap: 6px;
  align-items: center;
  font-size: 13px;
  color: var(--bone);
}

.create-space__actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 4px;
}

.create-space__cancel,
.create-space__submit {
  padding: 10px 20px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  border-radius: var(--radius-pill);
}

.create-space__cancel {
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
}

.create-space__submit {
  color: var(--night);
  background: var(--volt);
  border: 1px solid var(--volt);
}

.create-space__submit:disabled,
.create-space__cancel:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

@media (max-width: 560px) {
  .create-space {
    padding: 12px;
  }

  .create-space__panel {
    padding: 18px;
  }
}
</style>
