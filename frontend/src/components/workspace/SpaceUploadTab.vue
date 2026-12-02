<script setup lang="ts">
import { computed, ref } from 'vue'
import { pictureApi } from '@/api/pictures'
import type { PictureUploadUrlRequest, SpaceVO } from '@/api/types'
import { useUploadQueue, type UploadStatus } from '@/composables/useUploadQueue'

const props = defineProps<{ space: SpaceVO }>()
const emit = defineEmits<{ uploaded: [] }>()

const STATUS_LABELS: Record<UploadStatus, string> = {
  waiting: '等待上传',
  uploading: '上传中',
  success: '已上传',
  error: '上传失败'
}

const projectName = ref('')
const url = ref('')
const picName = ref('')
const urlError = ref('')
const urlSubmitting = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

const { items, running, enqueue, run } = useUploadQueue({
  upload: (file) => {
    const payload: { spaceId: string; projectName?: string } = { spaceId: props.space.id }
    const name = projectName.value.trim()
    if (name) payload.projectName = name
    return pictureApi.uploadBatch([file], payload)
  }
})

const quotaFull = computed(
  () =>
    (props.space.totalCount ?? 0) >= (props.space.maxCount ?? Number.POSITIVE_INFINITY) ||
    (props.space.totalSize ?? 0) >= (props.space.maxSize ?? Number.POSITIVE_INFINITY)
)
const uploadDisabled = computed(() => quotaFull.value || running.value)
const quotaText = computed(
  () =>
    `${props.space.totalCount ?? 0} / ${props.space.maxCount ?? '—'} 张 · ` +
    `${formatSize(props.space.totalSize)} / ${formatSize(props.space.maxSize)}`
)

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

/** 队列跑完后只清掉成功项，保留失败项供用户重试或排查。 */
function finishBatch(): void {
  if (!items.value.some((item) => item.status === 'success')) return
  emit('uploaded')
  items.value = items.value.filter((item) => item.status !== 'success')
}

async function handleFiles(files: File[]): Promise<void> {
  if (quotaFull.value || running.value || !props.space.id || files.length === 0) return
  enqueue(files)
  await run()
  finishBatch()
}

function handleFileInput(event: Event): void {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  void handleFiles(files)
}

function handleDrop(event: DragEvent): void {
  if (quotaFull.value) return
  void handleFiles(Array.from(event.dataTransfer?.files ?? []))
}

function openPicker(): void {
  if (uploadDisabled.value) return
  fileInput.value?.click()
}

async function submitUrl(): Promise<void> {
  urlError.value = ''
  const fileUrl = url.value.trim()
  if (!fileUrl) {
    urlError.value = '请输入图片 URL'
    return
  }
  if (quotaFull.value || urlSubmitting.value) return

  urlSubmitting.value = true
  try {
    const payload: PictureUploadUrlRequest = { fileUrl, spaceId: props.space.id }
    const name = picName.value.trim()
    if (name) payload.picName = name
    await pictureApi.uploadByUrl(payload)
    url.value = ''
    picName.value = ''
    emit('uploaded')
  } catch (cause) {
    urlError.value = toMessage(cause, 'URL 上传失败，请稍后重试')
  } finally {
    urlSubmitting.value = false
  }
}
</script>

<template>
  <section class="space-upload">
    <div
      class="space-upload__quota"
      :class="{ 'space-upload__quota--full': quotaFull }"
    >
      <div class="space-upload__quota-head">
        <span class="space-upload__quota-label">空间额度</span>
        <span
          class="space-upload__quota-text"
          data-test="upload-quota-text"
        >{{ quotaText }}</span>
      </div>
      <p
        v-if="quotaFull"
        class="space-upload__quota-warning"
        data-test="upload-quota-warning"
        role="alert"
      >
        空间额度已满，暂时无法继续上传。请清理图片或升级空间后重试。
      </p>
    </div>

    <div class="space-upload__block">
      <label
        class="space-upload__label"
        for="upload-project-name"
      >项目名称（用于批量命名）</label>
      <input
        id="upload-project-name"
        v-model="projectName"
        class="space-upload__input-text"
        data-test="upload-project-name"
        type="text"
        maxlength="40"
        placeholder="例如：品牌项目"
        :disabled="quotaFull"
      >
    </div>

    <div class="space-upload__block">
      <span class="space-upload__label">本地文件</span>
      <div
        class="space-upload__dropzone"
        :class="{ 'space-upload__dropzone--disabled': uploadDisabled }"
        data-test="upload-dropzone"
        role="button"
        :tabindex="uploadDisabled ? -1 : 0"
        :aria-disabled="uploadDisabled"
        @click="openPicker"
        @keydown.enter.prevent="openPicker"
        @keydown.space.prevent="openPicker"
        @dragover.prevent
        @drop.prevent="handleDrop"
      >
        <p class="space-upload__dropzone-title">
          点击选择文件，或把图片拖到这里
        </p>
        <p class="space-upload__dropzone-hint">
          支持单个或多个文件，单个文件不超过 10 MB。
        </p>
        <input
          ref="fileInput"
          class="space-upload__file-input"
          data-test="upload-input"
          type="file"
          accept="image/*"
          multiple
          :disabled="uploadDisabled"
          @click.stop
          @change="handleFileInput"
        >
      </div>
    </div>

    <form
      class="space-upload__block"
      data-test="upload-url-form"
      @submit.prevent="submitUrl"
    >
      <label
        class="space-upload__label"
        for="upload-url"
      >通过图片 URL 上传</label>
      <div class="space-upload__url-row">
        <input
          id="upload-url"
          v-model="url"
          class="space-upload__input-text"
          data-test="upload-url"
          type="url"
          placeholder="https://example.com/image.jpg"
          :disabled="uploadDisabled"
        >
        <input
          v-model="picName"
          class="space-upload__input-text"
          data-test="upload-pic-name"
          type="text"
          maxlength="60"
          placeholder="图片名称（可选）"
          :disabled="uploadDisabled"
        >
        <button
          type="submit"
          class="space-upload__button"
          data-test="upload-url-submit"
          :disabled="uploadDisabled || urlSubmitting"
        >
          {{ urlSubmitting ? '上传中…' : '上传 URL' }}
        </button>
      </div>
      <p
        v-if="urlError"
        class="space-upload__error"
        role="alert"
      >
        {{ urlError }}
      </p>
    </form>

    <ul
      v-if="items.length"
      class="space-upload__items"
      data-test="upload-items"
    >
      <li
        v-for="item in items"
        :key="item.id"
        class="space-upload__item"
        data-test="upload-item"
      >
        <span class="space-upload__item-name">{{ item.name }}</span>
        <span
          class="space-upload__item-status"
          :class="`space-upload__item-status--${item.status}`"
        >{{ STATUS_LABELS[item.status] }}</span>
        <span
          v-if="item.status === 'error'"
          class="space-upload__item-error"
          data-test="upload-item-error"
        >{{ item.error }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
.space-upload {
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: 100%;
}

.space-upload__quota {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.space-upload__quota--full {
  border-color: color-mix(in srgb, var(--ember) 55%, transparent);
}

.space-upload__quota-head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: baseline;
  justify-content: space-between;
}

.space-upload__quota-label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--dusk);
}

.space-upload__quota-text {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--haze);
}

.space-upload__quota-warning {
  font-size: 13px;
  line-height: 1.6;
  color: var(--ember);
}

.space-upload__block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.space-upload__label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--haze);
}

.space-upload__input-text {
  width: 100%;
  min-width: 0;
  padding: 10px 14px;
  font-family: var(--font-body);
  font-size: 14px;
  color: var(--bone);
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: 8px;
}

.space-upload__input-text:focus {
  border-color: color-mix(in srgb, var(--volt) 55%, transparent);
  outline: none;
}

.space-upload__input-text:disabled {
  opacity: 0.5;
}

.space-upload__dropzone {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: center;
  padding: 36px 20px;
  text-align: center;
  cursor: pointer;
  background: color-mix(in srgb, var(--charcoal) 60%, transparent);
  border: 1px dashed var(--ash);
  border-radius: var(--radius-card);
  transition: border-color 0.2s ease;
}

.space-upload__dropzone:hover,
.space-upload__dropzone:focus-visible {
  border-color: color-mix(in srgb, var(--volt) 55%, transparent);
  outline: none;
}

.space-upload__dropzone--disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.space-upload__dropzone-title {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--bone);
}

.space-upload__dropzone-hint {
  font-size: 13px;
  color: var(--haze);
}

.space-upload__file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}

.space-upload__url-row {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
}

@media (max-width: 640px) {
  .space-upload__url-row {
    grid-template-columns: minmax(0, 1fr);
  }
}

.space-upload__button {
  padding: 10px 18px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--night);
  background: var(--dusk);
  border: 1px solid var(--dusk);
  border-radius: var(--radius-pill);
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.space-upload__button:hover:not(:disabled) {
  background: var(--ember);
  border-color: var(--ember);
}

.space-upload__button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.space-upload__error {
  padding: 10px 14px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--ember);
  background: color-mix(in srgb, var(--ember) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--ember) 35%, transparent);
  border-radius: 8px;
}

.space-upload__items {
  display: flex;
  flex-direction: column;
  gap: 1px;
  overflow: hidden;
  background: var(--ash);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.space-upload__item {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: var(--charcoal);
}

.space-upload__item-name {
  min-width: 0;
  overflow: hidden;
  font-size: 13px;
  color: var(--bone);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.space-upload__item-status {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--haze);
}

.space-upload__item-status--uploading {
  color: var(--dusk);
}

.space-upload__item-status--success {
  color: var(--volt);
}

.space-upload__item-status--error {
  color: var(--ember);
}

.space-upload__item-error {
  width: 100%;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--ember);
}
</style>
