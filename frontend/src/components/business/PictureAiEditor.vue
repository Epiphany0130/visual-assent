<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { aiApi } from '@/api/ai'
import type { PictureVO } from '@/api/types'

const props = defineProps<{ mode: 'edit' | 'expand'; picture: PictureVO; spaceId: string }>()
const emit = defineEmits<{ busy: [value: boolean]; saved: [picture: PictureVO] }>()

const ratios = ['1:1', '4:3', '3:4', '16:9', '9:16']
const ratio = ref('16:9')
const anchors = [
  ['top_left', '左上'], ['top_center', '上中'], ['top_right', '右上'],
  ['middle_left', '左中'], ['middle_center', '正中'], ['middle_right', '右中'],
  ['bottom_left', '左下'], ['bottom_center', '下中'], ['bottom_right', '右下']
] as const
const anchor = ref('middle_center')
const prompt = ref('')
const resultUrl = ref('')
const taskId = ref('')
const error = ref('')
const generating = ref(false)
const saving = ref(false)
const busy = computed(() => generating.value || saving.value)
let timer: ReturnType<typeof setTimeout> | undefined
let active = true
let pollUntil = 0

function discard(id: string): void {
  if (id) void aiApi.discard(id).catch(() => {})
}

function finish(): void {
  generating.value = false
  emit('busy', false)
}

async function poll(): Promise<void> {
  const id = taskId.value
  try {
    const result = await aiApi.getTask(id)
    if (!active) {
      if (result.status === 2 && !result.pictureId) discard(id)
      return
    }
    if (result.status === 0 || result.status === 1) {
      if (Date.now() < pollUntil) {
        timer = setTimeout(() => void poll(), 2000)
        return
      }
      error.value = '等待超时，可重新查询生成结果'
      finish()
      return
    }
    if (result.status === 2 && result.imageUrl) {
      resultUrl.value = result.imageUrl
    } else {
      error.value = result.errorMsg || '生成失败，请重试'
      taskId.value = ''
    }
  } catch (cause) {
    if (!active) return
    error.value = message(cause, '查询失败')
  }
  finish()
}

function message(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

async function generate(): Promise<void> {
  if (busy.value) return
  const instruction = prompt.value.trim()
  if (props.mode === 'edit' && !instruction) return
  if (resultUrl.value) discard(taskId.value)
  taskId.value = ''
  resultUrl.value = ''
  error.value = ''
  generating.value = true
  pollUntil = Date.now() + 6 * 60_000
  emit('busy', true)
  try {
    taskId.value = await aiApi.editImage(props.mode === 'edit'
      ? { pictureId: props.picture.id, mode: 'edit', prompt: instruction }
      : { pictureId: props.picture.id, mode: 'expand', ratio: ratio.value, direction: anchor.value })
    if (active) await poll()
  } catch (cause) {
    if (!active) return
    error.value = message(cause, '无法提交生成任务')
    finish()
  }
}

function resume(): void {
  error.value = ''
  generating.value = true
  pollUntil = Date.now() + 6 * 60_000
  emit('busy', true)
  void poll()
}

async function save(): Promise<void> {
  if (busy.value || !resultUrl.value) return
  saving.value = true
  error.value = ''
  emit('busy', true)
  try {
    const suffix = props.mode === 'expand' ? ' · 扩图' : ' · AI 编辑'
    const picture = await aiApi.save(taskId.value, props.spaceId, props.picture.name.slice(0, 128 - suffix.length) + suffix)
    taskId.value = ''
    emit('saved', picture)
  } catch (cause) {
    error.value = message(cause, '另存失败，请重试')
  } finally {
    saving.value = false
    if (active) emit('busy', false)
  }
}

onBeforeUnmount(() => {
  active = false
  clearTimeout(timer)
  if (resultUrl.value && !saving.value) discard(taskId.value)
})
</script>

<template>
  <div class="ai-editor">
    <label v-if="mode === 'edit'">
      <span>编辑指令</span>
      <textarea
        v-model="prompt"
        data-test="picture-ai-prompt"
        :disabled="busy"
        maxlength="500"
        rows="3"
        placeholder="例如：将背景换成浅灰色，保留主体和构图"
      />
    </label>
    <div
      v-else
      class="ai-editor__settings"
    >
      <label>
        <span>目标比例</span>
        <select
          v-model="ratio"
          data-test="picture-ai-ratio"
          :disabled="busy"
        >
          <option
            v-for="item in ratios"
            :key="item"
            :value="item"
          >
            {{ item }}
          </option>
        </select>
      </label>
      <fieldset>
        <legend>原图位置</legend>
        <div class="ai-editor__anchors" data-test="picture-ai-anchors">
          <button
            v-for="[value, label] in anchors"
            :key="value"
            type="button"
            :data-test="`picture-ai-anchor-${value}`"
            :aria-pressed="anchor === value"
            :disabled="busy"
            @click="anchor = value"
          >
            {{ label }}
          </button>
        </div>
      </fieldset>
    </div>

    <div
      class="ai-editor__preview"
      :class="{ 'ai-editor__preview--compare': resultUrl }"
    >
      <figure>
        <figcaption>原图</figcaption>
        <img
          :src="picture.url"
          alt="原图"
        >
      </figure>
      <figure v-if="resultUrl">
        <figcaption>生成结果</figcaption>
        <img
          :src="resultUrl"
          alt="生成结果"
        >
      </figure>
    </div>

    <p
      v-if="generating"
      role="status"
    >
      正在生成，请稍候…
    </p>
    <p
      v-if="error"
      role="alert"
    >
      {{ error }}
    </p>
    <div class="ai-editor__actions">
      <button
        v-if="taskId && !resultUrl && !busy"
        type="button"
        @click="resume"
      >
        重新查询
      </button>
      <button
        v-else
        type="button"
        data-test="picture-ai-generate"
        :disabled="busy || (mode === 'edit' && !prompt.trim())"
        @click="generate"
      >
        {{ resultUrl ? '重新生成' : '生成预览' }} · {{ mode === 'expand' ? 30 : 100 }} 分
      </button>
      <button
        v-if="resultUrl"
        class="ai-editor__save"
        type="button"
        data-test="picture-ai-save"
        :disabled="busy"
        @click="save"
      >
        {{ saving ? '另存中…' : '另存为新素材' }}
      </button>
    </div>
    <p v-if="resultUrl">另存时自动分析需 1 分，余额不足时跳过分析。</p>
  </div>
</template>

<style scoped>
.ai-editor, .ai-editor label {
  display: grid;
  gap: 12px;
  color: var(--bone);
}

.ai-editor__settings, .ai-editor__preview--compare {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.ai-editor textarea, .ai-editor select, .ai-editor button {
  padding: 9px 12px;
  color: var(--bone);
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 6px;
}

.ai-editor figure {
  display: grid;
  gap: 8px;
  min-width: 0;
  margin: 0;
}

.ai-editor img {
  width: 100%;
  height: clamp(140px, 32vh, 320px);
  object-fit: contain;
  background: var(--night);
  border-radius: 6px;
}

.ai-editor fieldset {
  margin: 0;
  padding: 0;
  min-width: 0;
  border: 0;
}

.ai-editor__settings {
  align-items: start;
}

.ai-editor__anchors {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  margin-top: 10px;
  max-width: 240px;
}

.ai-editor__anchors button {
  padding-inline: 2px;
}

.ai-editor__anchors button[aria-pressed='true'] {
  border-color: var(--volt);
  color: var(--night);
  background: var(--dusk);
}

.ai-editor figcaption {
  color: var(--haze);
  font-size: 13px;
}

.ai-editor__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.ai-editor .ai-editor__save {
  color: var(--night);
  background: var(--dusk);
}

.ai-editor button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
