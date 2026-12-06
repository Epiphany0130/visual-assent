<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import PictureAiEditor from './PictureAiEditor.vue'
import { pictureApi } from '@/api/pictures'
import type { PictureEditRequest, PictureVO } from '@/api/types'
import { parseTags } from '@/utils/tags'

const props = withDefaults(defineProps<{ open: boolean; picture: PictureVO; spaceId?: string; allowAi?: boolean }>(), { allowAi: true, spaceId: undefined })
const emit = defineEmits<{ close: []; saved: [payload: PictureEditRequest]; assetSaved: [picture: PictureVO] }>()

const NAME_LIMIT = 128
const INTRODUCTION_LIMIT = 512
const CATEGORY_LIMIT = 64

const targetSpaceId = computed(() => props.spaceId || props.picture.spaceId)
const mode = ref<'metadata' | 'edit' | 'expand'>('metadata')
const aiBusy = ref(false)
const name = ref('')
const introduction = ref('')
const category = ref('')
const tags = ref('')
const error = ref('')
const submitting = ref(false)

watch(
  () => props.open,
  (open) => {
    mode.value = 'metadata'
    aiBusy.value = false
    if (!open) return
    name.value = props.picture.name
    introduction.value = props.picture.introduction ?? ''
    category.value = props.picture.category ?? ''
    tags.value = (props.picture.tags ?? []).join(', ')
    error.value = ''
    submitting.value = false
  },
  { immediate: true }
)

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function close(): void {
  if (submitting.value || aiBusy.value) return
  emit('close')
}

async function submit(): Promise<void> {
  if (submitting.value || mode.value !== 'metadata') return
  const trimmedName = name.value.trim()
  if (!trimmedName) {
    error.value = '图片名称不能为空'
    return
  }
  if (trimmedName.length > NAME_LIMIT) {
    error.value = `图片名称不能超过 ${NAME_LIMIT} 个字符`
    return
  }
  const trimmedIntroduction = introduction.value.trim()
  if (trimmedIntroduction.length > INTRODUCTION_LIMIT) {
    error.value = `简介不能超过 ${INTRODUCTION_LIMIT} 个字符`
    return
  }
  const trimmedCategory = category.value.trim()
  if (trimmedCategory.length > CATEGORY_LIMIT) {
    error.value = `分类不能超过 ${CATEGORY_LIMIT} 个字符`
    return
  }

  const payload: PictureEditRequest = {
    id: props.picture.id,
    name: trimmedName,
    introduction: trimmedIntroduction,
    category: trimmedCategory,
    tags: parseTags(tags.value)
  }

  submitting.value = true
  error.value = ''
  try {
    await pictureApi.edit(payload)
    emit('saved', payload)
  } catch (cause) {
    error.value = toMessage(cause, '保存失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div
    v-if="open"
    class="picture-edit"
    data-test="picture-edit-dialog"
  >
    <div
      class="picture-edit__overlay"
      @click="close"
    />
    <form
      class="picture-edit__panel"
      :class="{ 'picture-edit__panel--ai': mode !== 'metadata' }"
      data-test="picture-edit-form"
      role="dialog"
      aria-modal="true"
      aria-label="编辑图片信息"
      @submit.prevent="submit"
    >
      <header class="picture-edit__head">
        <h2 class="picture-edit__title">
          编辑图片
        </h2>
        <button
          type="button"
          class="picture-edit__close"
          data-test="picture-edit-close"
          aria-label="关闭编辑图片"
          :disabled="submitting || aiBusy"
          @click="close"
        >
          ×
        </button>
      </header>

      <div
        v-if="allowAi && targetSpaceId"
        class="picture-edit__modes"
        role="group"
        aria-label="编辑方式"
      >
        <button
          v-for="option in ([['metadata', '图片信息'], ['expand', '扩图'], ['edit', 'AI 编辑']] as const)"
          :key="option[0]"
          type="button"
          class="picture-edit__button"
          :data-test="`picture-ai-${option[0]}`"
          :aria-pressed="mode === option[0]"
          :disabled="submitting || aiBusy"
          @click="mode = option[0]"
        >
          {{ option[1] }}
        </button>
      </div>

      <PictureAiEditor
        v-if="mode !== 'metadata' && targetSpaceId"
        :key="mode"
        :mode="mode"
        :picture="picture"
        :space-id="targetSpaceId"
        @busy="aiBusy = $event"
        @saved="emit('assetSaved', $event)"
      />
      <template v-else>
        <label class="picture-edit__field">
          <span>名称</span>
          <input
            v-model="name"
            data-test="picture-edit-name"
            type="text"
            :maxlength="NAME_LIMIT"
            :disabled="submitting"
          >
        </label>
        <label class="picture-edit__field">
          <span>简介</span>
          <textarea
            v-model="introduction"
            data-test="picture-edit-introduction"
            rows="3"
            :maxlength="INTRODUCTION_LIMIT"
            :disabled="submitting"
          />
        </label>
        <label class="picture-edit__field">
          <span>分类</span>
          <input
            v-model="category"
            data-test="picture-edit-category"
            type="text"
            :maxlength="CATEGORY_LIMIT"
            :disabled="submitting"
          >
        </label>
        <label class="picture-edit__field">
          <span>标签（逗号分隔）</span>
          <input
            v-model="tags"
            data-test="picture-edit-tags"
            type="text"
            :disabled="submitting"
          >
        </label>

        <p
          v-if="error"
          class="picture-edit__error"
          role="alert"
          data-test="picture-edit-error"
        >
          {{ error }}
        </p>

        <footer class="picture-edit__actions">
          <button
            type="button"
            class="picture-edit__button"
            data-test="picture-edit-cancel"
            :disabled="submitting"
            @click="close"
          >
            取消
          </button>
          <button
            type="submit"
            class="picture-edit__button picture-edit__button--primary"
            data-test="picture-edit-submit"
            :disabled="submitting"
          >
            {{ submitting ? '保存中…' : '保存' }}
          </button>
        </footer>
      </template>
    </form>
  </div>
</template>

<style scoped lang="scss">
.picture-edit {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  padding: 24px;
}

.picture-edit__overlay {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--night) 72%, transparent);
}

.picture-edit__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: min(520px, 100%);
  max-height: min(760px, 92vh);
  padding: 28px;
  overflow-y: auto;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
  box-shadow: 0 24px 64px color-mix(in srgb, var(--night) 80%, transparent);
}

.picture-edit__panel--ai {
  width: min(780px, 100%);
}

.picture-edit__modes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.picture-edit__button[aria-pressed='true'] {
  color: var(--bone);
  border-color: var(--volt);
}

.picture-edit__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.picture-edit__title {
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 700;
  color: var(--bone);
}

.picture-edit__close {
  width: 32px;
  height: 32px;
  font-size: 22px;
  line-height: 1;
  color: var(--haze);
  background: transparent;
  border: 0;
}

.picture-edit__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--haze);
}

.picture-edit__field input,
.picture-edit__field textarea {
  width: 100%;
  padding: 10px 12px;
  font-family: var(--font-body);
  font-size: 13px;
  letter-spacing: normal;
  text-transform: none;
  color: var(--bone);
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 6px;
  resize: vertical;
}

.picture-edit__field input:focus-visible,
.picture-edit__field textarea:focus-visible {
  border-color: var(--volt);
  outline: none;
}

.picture-edit__error {
  padding: 10px 12px;
  font-size: 13px;
  color: var(--bone);
  background: color-mix(in srgb, var(--rust) 22%, transparent);
  border: 1px solid color-mix(in srgb, var(--rust) 55%, transparent);
  border-radius: 6px;
}

.picture-edit__actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 6px;
}

.picture-edit__button {
  padding: 9px 18px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.picture-edit__button--primary {
  color: var(--night);
  background: var(--dusk);
  border-color: var(--dusk);
}

.picture-edit__button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
</style>
