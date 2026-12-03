<script setup lang="ts">
import { computed, ref } from 'vue'
import { pictureApi } from '@/api/pictures'
import type { PictureUploadFileRequest, PictureUploadUrlRequest, PictureVO, SpaceVO } from '@/api/types'
import { useUploadQueue, type UploadStatus } from '@/composables/useUploadQueue'
import { parseTags } from '@/utils/tags'

const props = defineProps<{ space: SpaceVO }>()
const emit = defineEmits<{ uploaded: [] }>()

const STATUS_LABELS: Record<UploadStatus, string> = {
  waiting: '等待上传',
  uploading: '上传中',
  success: '已上传',
  error: '上传失败'
}

const NAME_LIMIT = 128
const INTRODUCTION_LIMIT = 512
const CATEGORY_LIMIT = 64

interface UploadDraft {
  itemId: string
  picture: PictureVO
  name: string
  introduction: string
  category: string
  tags: string
  expanded: boolean
  saving: boolean
  error: string
}

const projectName = ref('')
const url = ref('')
const picName = ref('')
const urlError = ref('')
const urlSubmitting = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const drafts = ref<UploadDraft[]>([])
const submitting = ref(false)
const submitMessage = ref('')

const { items, running, enqueue, run } = useUploadQueue<PictureVO>({
  upload: (file) => pictureApi.upload(file, uploadPayload(file)),
  onUploaded: (item, picture) => {
    drafts.value.push({
      itemId: item.id,
      picture,
      name: picture.name,
      introduction: picture.introduction ?? '',
      category: picture.category ?? '',
      tags: (picture.tags ?? []).join(', '),
      expanded: false,
      saving: false,
      error: ''
    })
  }
})

const quotaFull = computed(
  () =>
    (props.space.totalCount ?? 0) >= (props.space.maxCount ?? Number.POSITIVE_INFINITY) ||
    (props.space.totalSize ?? 0) >= (props.space.maxSize ?? Number.POSITIVE_INFINITY)
)
const uploadDisabled = computed(() => quotaFull.value || running.value || submitting.value)
const quotaText = computed(
  () =>
    `${props.space.totalCount ?? 0} / ${props.space.maxCount ?? '—'} 张 · ` +
    `${formatSize(props.space.totalSize)} / ${formatSize(props.space.maxSize)}`
)
const activeUploads = computed(() => items.value.filter((item) => item.status !== 'success'))
const dirtyDrafts = computed(() => drafts.value.filter(isDirty))
const dirtyCount = computed(() => dirtyDrafts.value.length)
const canSubmit = computed(() => drafts.value.length > 0 && !submitting.value && !running.value)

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

function mainName(fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  return dot > 0 ? fileName.slice(0, dot) : fileName
}

function defaultNameFor(file: File): string {
  const base = mainName(file.name) || '未命名图片'
  const prefix = projectName.value.trim()
  return (prefix ? `${prefix}_${base}` : base).slice(0, NAME_LIMIT)
}

function uploadPayload(file: File): PictureUploadFileRequest {
  return { spaceId: props.space.id, picName: defaultNameFor(file) }
}

function tagsKey(value: string): string {
  return parseTags(value).join('\u0000')
}

function isDirty(draft: UploadDraft): boolean {
  const picture = draft.picture
  return (
    draft.name.trim() !== (picture.name ?? '') ||
    draft.introduction.trim() !== (picture.introduction ?? '') ||
    draft.category.trim() !== (picture.category ?? '') ||
    tagsKey(draft.tags) !== tagsKey((picture.tags ?? []).join(','))
  )
}

function validateDraft(draft: UploadDraft): string {
  const name = draft.name.trim()
  if (!name) return '图片名称不能为空'
  if (name.length > NAME_LIMIT) return `图片名称不能超过 ${NAME_LIMIT} 个字符`
  if (draft.introduction.trim().length > INTRODUCTION_LIMIT) {
    return `简介不能超过 ${INTRODUCTION_LIMIT} 个字符`
  }
  if (draft.category.trim().length > CATEGORY_LIMIT) {
    return `分类不能超过 ${CATEGORY_LIMIT} 个字符`
  }
  return ''
}

async function handleFiles(files: File[]): Promise<void> {
  if (uploadDisabled.value || !props.space.id || files.length === 0) return
  const before = drafts.value.length
  enqueue(files)
  await run()
  if (drafts.value.length > before) emit('uploaded')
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

function removeUpload(itemId: string): void {
  items.value = items.value.filter((item) => item.id !== itemId)
}

/** 只把改动过的行写给后端；未改动的行在提交时直接清出队列。 */
async function submit(): Promise<void> {
  if (!canSubmit.value) return
  let invalid = false
  for (const draft of drafts.value) {
    const message = validateDraft(draft)
    if (message) {
      draft.error = message
      draft.expanded = true
      invalid = true
    }
  }
  if (invalid) return

  const dirty = drafts.value.filter(isDirty)
  const clean = drafts.value.filter((draft) => !isDirty(draft))
  const removedIds = new Set<string>(clean.map((draft) => draft.itemId))
  let savedCount = 0

  submitting.value = true
  submitMessage.value = ''
  try {
    for (const draft of dirty) {
      draft.saving = true
      draft.error = ''
      try {
        await pictureApi.edit({
          id: draft.picture.id,
          name: draft.name.trim(),
          introduction: draft.introduction.trim(),
          category: draft.category.trim(),
          tags: parseTags(draft.tags)
        })
        removedIds.add(draft.itemId)
        savedCount += 1
      } catch (cause) {
        draft.error = toMessage(cause, '保存失败，请稍后重试')
      } finally {
        draft.saving = false
      }
    }
  } finally {
    submitting.value = false
  }

  if (removedIds.size > 0) {
    drafts.value = drafts.value.filter((draft) => !removedIds.has(draft.itemId))
    items.value = items.value.filter((item) => !removedIds.has(item.id))
    emit('uploaded')
  }
  if (savedCount > 0) {
    submitMessage.value = `已提交 ${savedCount} 张图片信息`
  } else if (removedIds.size > 0) {
    submitMessage.value = '已清空本次上传'
  } else {
    submitMessage.value = ''
  }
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
      >默认名称前缀（可选）</label>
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
      <p class="space-upload__hint">
        只用于生成默认名称，上传后仍可逐张修改。
      </p>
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
          支持单个或多个文件，单个文件不超过 10 MB。上传完成后可在下方逐张填写信息。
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
          :disabled="quotaFull"
        >
        <input
          v-model="picName"
          class="space-upload__input-text"
          data-test="upload-pic-name"
          type="text"
          maxlength="60"
          placeholder="图片名称（可选）"
          :disabled="quotaFull"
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
      v-if="activeUploads.length || drafts.length"
      class="space-upload__items"
      data-test="upload-items"
    >
      <li
        v-for="item in activeUploads"
        :key="item.id"
        class="space-upload__item"
        data-test="upload-failure"
      >
        <span class="space-upload__item-name">{{ item.name }}</span>
        <span
          class="space-upload__item-status"
          :class="`space-upload__item-status--${item.status}`"
        >{{ STATUS_LABELS[item.status] }}</span>
        <span
          v-if="item.error"
          class="space-upload__item-error"
          data-test="upload-item-error"
        >{{ item.error }}</span>
        <button
          v-if="item.status === 'error'"
          type="button"
          class="space-upload__link"
          @click="removeUpload(item.id)"
        >
          移除
        </button>
      </li>

      <li
        v-for="draft in drafts"
        :key="draft.itemId"
        class="space-upload__item space-upload__item--draft"
        data-test="upload-item"
      >
        <img
          class="space-upload__thumb"
          :src="draft.picture.thumbnailUrl || draft.picture.url"
          :alt="draft.name"
        >
        <div class="space-upload__draft-head">
          <input
            v-model="draft.name"
            class="space-upload__input-text space-upload__name-input"
            data-test="upload-item-name"
            type="text"
            :maxlength="NAME_LIMIT"
            :disabled="draft.saving || submitting"
          >
          <div class="space-upload__draft-meta">
            <span
              class="space-upload__item-status"
              :class="{
                'space-upload__item-status--error': Boolean(draft.error),
                'space-upload__item-status--uploading': draft.saving
              }"
            >{{ draft.saving ? '保存中…' : draft.error ? '保存失败' : isDirty(draft) ? '待同步' : '已上传' }}</span>
            <button
              type="button"
              class="space-upload__link"
              data-test="upload-item-more"
              :disabled="draft.saving || submitting"
              @click="draft.expanded = !draft.expanded"
            >
              {{ draft.expanded ? '收起' : '更多信息' }}
            </button>
          </div>
        </div>

        <div
          v-if="draft.expanded"
          class="space-upload__draft-extra"
        >
          <label class="space-upload__field">
            <span>简介</span>
            <textarea
              v-model="draft.introduction"
              data-test="upload-item-introduction"
              rows="2"
              :maxlength="INTRODUCTION_LIMIT"
              :disabled="draft.saving || submitting"
            />
          </label>
          <label class="space-upload__field">
            <span>分类</span>
            <input
              v-model="draft.category"
              data-test="upload-item-category"
              type="text"
              :maxlength="CATEGORY_LIMIT"
              :disabled="draft.saving || submitting"
            >
          </label>
          <label class="space-upload__field">
            <span>标签（逗号分隔）</span>
            <input
              v-model="draft.tags"
              data-test="upload-item-tags"
              type="text"
              :disabled="draft.saving || submitting"
            >
          </label>
        </div>

        <p
          v-if="draft.error"
          class="space-upload__item-error"
          data-test="upload-save-error"
        >
          {{ draft.error }}
        </p>
      </li>
    </ul>

    <div
      v-if="drafts.length"
      class="space-upload__submit"
    >
      <span
        class="space-upload__submit-count"
        data-test="upload-pending-count"
      >共 {{ drafts.length }} 张已上传，{{ dirtyCount }} 张待同步</span>
      <button
        type="button"
        class="space-upload__button"
        data-test="upload-submit"
        :disabled="!canSubmit"
        @click="submit"
      >
        {{ submitting ? '提交中…' : '提交' }}
      </button>
    </div>

    <p
      v-if="submitMessage"
      class="space-upload__success"
      data-test="upload-submit-message"
      role="status"
    >
      {{ submitMessage }}
    </p>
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

.space-upload__hint {
  font-size: 12px;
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

.space-upload__success {
  padding: 10px 14px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--volt);
  background: color-mix(in srgb, var(--volt) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--volt) 35%, transparent);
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

.space-upload__item--draft {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  align-items: start;
}

.space-upload__thumb {
  width: 72px;
  height: 54px;
  object-fit: cover;
  border-radius: 6px;
  background: var(--night);
}

.space-upload__draft-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.space-upload__name-input {
  padding: 8px 12px;
  font-size: 13px;
}

.space-upload__draft-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.space-upload__draft-extra {
  display: grid;
  grid-column: 1 / -1;
  gap: 10px;
  width: 100%;
}

.space-upload__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--haze);
}

.space-upload__field input,
.space-upload__field textarea {
  width: 100%;
  padding: 8px 12px;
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

.space-upload__field input:focus-visible,
.space-upload__field textarea:focus-visible {
  border-color: var(--volt);
  outline: none;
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

.space-upload__item-status--error {
  color: var(--ember);
}

.space-upload__item-error {
  width: 100%;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--ember);
}

.space-upload__link {
  padding: 0;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--haze);
  text-decoration: underline;
  background: transparent;
  border: 0;
}

.space-upload__link:hover:not(:disabled) {
  color: var(--volt);
}

.space-upload__link:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.space-upload__submit {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 18px;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.space-upload__submit-count {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--haze);
}
</style>
