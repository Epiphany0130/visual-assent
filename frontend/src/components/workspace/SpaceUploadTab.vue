<script setup lang="ts">
import { computed, ref } from 'vue'
import { pictureApi } from '@/api/pictures'
import type { PictureUploadUrlRequest, PictureVO, SpaceVO } from '@/api/types'
import { useUploadQueue } from '@/composables/useUploadQueue'
import { parseTags } from '@/utils/tags'

const props = defineProps<{ space?: SpaceVO }>()
const emit = defineEmits<{ uploaded: [] }>()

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
  error: string
}

const url = ref('')
const urlError = ref('')
const urlSubmitting = ref(false)
const urlMode = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const drafts = ref<UploadDraft[]>([])
const activeId = ref('')
const submitting = ref(false)
const submitMessage = ref('')

const uploadTarget = computed(() => props.space ? { spaceId: props.space.id } : {})

const { items, running, enqueue, run } = useUploadQueue<PictureVO>({
  upload: (file) => pictureApi.upload(file, { ...uploadTarget.value, picName: defaultNameFor(file) }),
  onUploaded: (item, picture) => addDraft(picture, item.id)
})

const quotaFull = computed(
  () =>
    (props.space?.totalCount ?? 0) >= (props.space?.maxCount ?? Number.POSITIVE_INFINITY) ||
    (props.space?.totalSize ?? 0) >= (props.space?.maxSize ?? Number.POSITIVE_INFINITY)
)
const uploadDisabled = computed(() => quotaFull.value || running.value || submitting.value)
const uploading = computed(() =>
  items.value.filter((item) => item.status === 'waiting' || item.status === 'uploading')
)
const failedUploads = computed(() => items.value.filter((item) => item.status === 'error'))
const activeDraft = computed(
  () => drafts.value.find((draft) => draft.itemId === activeId.value) ?? drafts.value[0]
)
const dirtyDrafts = computed(() => drafts.value.filter(isDirty))
const dirtyCount = computed(() => dirtyDrafts.value.length)
const canSubmit = computed(() => drafts.value.length > 0 && !submitting.value && !running.value)

function mainName(fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  return dot > 0 ? fileName.slice(0, dot) : fileName
}

function defaultNameFor(file: File): string {
  return (mainName(file.name) || '未命名图片').slice(0, NAME_LIMIT)
}

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function addDraft(picture: PictureVO, itemId: string): void {
  const draft: UploadDraft = {
    itemId,
    picture,
    name: picture.name,
    introduction: picture.introduction ?? '',
    category: picture.category ?? '',
    tags: (picture.tags ?? []).join(', '),
    error: ''
  }
  drafts.value.push(draft)
  if (!activeId.value) activeId.value = draft.itemId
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

function openPicker(): void {
  if (uploadDisabled.value) return
  fileInput.value?.click()
}

function toggleUrlMode(): void {
  urlMode.value = !urlMode.value
  urlError.value = ''
}

async function handleFiles(files: File[]): Promise<void> {
  if (uploadDisabled.value || props.space?.id === '' || files.length === 0) return
  const before = drafts.value.length
  enqueue(files)
  await run()
  items.value = items.value.filter((item) => item.status !== 'success')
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

function removeUpload(itemId: string): void {
  items.value = items.value.filter((item) => item.id !== itemId)
}

/** 只把改动过的行写给后端；未改动的行在提交时直接清出队列。 */
async function submit(): Promise<void> {
  if (!canSubmit.value) return
  let firstInvalidId = ''
  for (const draft of drafts.value) {
    const message = validateDraft(draft)
    if (message) {
      draft.error = message
      if (!firstInvalidId) firstInvalidId = draft.itemId
    }
  }
  if (firstInvalidId) {
    activeId.value = firstInvalidId
    return
  }

  const dirty = drafts.value.filter(isDirty)
  const clean = drafts.value.filter((draft) => !isDirty(draft))
  const removedIds = new Set<string>(clean.map((draft) => draft.itemId))
  let savedCount = 0

  submitting.value = true
  submitMessage.value = ''
  try {
    for (const draft of dirty) {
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
      }
    }
  } finally {
    submitting.value = false
  }

  if (removedIds.size > 0) {
    drafts.value = drafts.value.filter((draft) => !removedIds.has(draft.itemId))
    items.value = items.value.filter((item) => !removedIds.has(item.id))
    if (!drafts.value.some((draft) => draft.itemId === activeId.value)) {
      activeId.value = drafts.value[0]?.itemId ?? ''
    }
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
    const payload: PictureUploadUrlRequest = { fileUrl, ...uploadTarget.value }
    const picture = await pictureApi.uploadByUrl(payload)
    addDraft(picture, `url-${picture.id}`)
    url.value = ''
    urlMode.value = false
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
    <p class="space-upload__warning">
      上传自动分析、标签和 OCR 每张 1 分。余额不足时仍可上传。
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

    <p
      v-if="submitMessage"
      class="space-upload__success"
      data-test="upload-submit-message"
      role="status"
    >
      {{ submitMessage }}
    </p>

    <div
      v-if="!drafts.length"
      class="space-upload__start"
      data-test="upload-start"
      @dragover.prevent
      @drop.prevent="handleDrop"
    >
      <template v-if="!urlMode">
        <button
          type="button"
          class="space-upload__upload-button"
          data-test="upload-trigger"
          :disabled="uploadDisabled"
          @click="openPicker"
        >
          {{ running ? '上传中…' : '上传图片' }}
        </button>

        <p
          v-if="uploading.length"
          class="space-upload__progress"
          data-test="upload-progress"
          role="status"
        >
          正在上传 {{ uploading.length }} 张…
        </p>

        <ul
          v-if="failedUploads.length"
          class="space-upload__failures"
        >
          <li
            v-for="item in failedUploads"
            :key="item.id"
            class="space-upload__failure"
            data-test="upload-failure"
          >
            <span class="space-upload__failure-name">{{ item.name }}</span>
            <span
              class="space-upload__failure-error"
              data-test="upload-item-error"
            >{{ item.error }}</span>
            <button
              type="button"
              class="space-upload__link"
              @click="removeUpload(item.id)"
            >
              移除
            </button>
          </li>
        </ul>

        <p
          v-if="quotaFull"
          class="space-upload__warning"
          data-test="upload-quota-warning"
          role="alert"
        >
          空间额度已满，暂时无法继续上传。请清理图片或升级空间后重试。
        </p>
        <button
          v-else
          type="button"
          class="space-upload__url-toggle"
          data-test="upload-url-toggle"
          @click="toggleUrlMode"
        >
          或通过图片 URL 上传
        </button>
      </template>

      <template v-else>
        <form
          class="space-upload__url-form"
          data-test="upload-url-form"
          @submit.prevent="submitUrl"
        >
          <input
            v-model="url"
            class="space-upload__input"
            data-test="upload-url"
            type="url"
            placeholder="粘贴图片 URL"
            :disabled="urlSubmitting"
          >
          <button
            type="submit"
            class="space-upload__confirm"
            data-test="upload-url-submit"
            :disabled="urlSubmitting"
          >
            {{ urlSubmitting ? '添加中…' : '添加' }}
          </button>
        </form>

        <p
          v-if="urlError"
          class="space-upload__error"
          role="alert"
        >
          {{ urlError }}
        </p>

        <button
          type="button"
          class="space-upload__url-toggle"
          data-test="upload-url-toggle"
          @click="toggleUrlMode"
        >
          返回文件上传
        </button>
      </template>
    </div>

    <template v-else>
      <div class="space-upload__editor-head">
        <div
          v-if="drafts.length > 1"
          class="space-upload__thumbs"
        >
          <button
            v-for="draft in drafts"
            :key="draft.itemId"
            type="button"
            class="space-upload__thumb"
            :class="{ 'space-upload__thumb--active': draft.itemId === activeDraft?.itemId }"
            data-test="upload-thumb"
            :aria-label="`编辑图片：${draft.name}`"
            :aria-current="draft.itemId === activeDraft?.itemId"
            @click="activeId = draft.itemId"
          >
            <img
              :src="draft.picture.thumbnailUrl || draft.picture.url"
              alt=""
            >
            <span
              v-if="isDirty(draft)"
              class="space-upload__thumb-dot"
            />
          </button>
        </div>
        <button
          type="button"
          class="space-upload__add-more"
          data-test="upload-add-more"
          :disabled="uploadDisabled"
          @click="openPicker"
        >
          + 继续上传
        </button>
      </div>

      <article
        v-if="activeDraft"
        class="space-upload__editor"
        data-test="upload-editor"
      >
        <div class="space-upload__preview">
          <img
            data-test="upload-preview"
            :src="activeDraft.picture.thumbnailUrl || activeDraft.picture.url"
            :alt="activeDraft.name"
          >
        </div>

        <label class="space-upload__field">
          <span>名称</span>
          <input
            v-model="activeDraft.name"
            data-test="upload-item-name"
            type="text"
            :maxlength="NAME_LIMIT"
            :disabled="submitting"
          >
        </label>
        <label class="space-upload__field">
          <span>简介</span>
          <textarea
            v-model="activeDraft.introduction"
            data-test="upload-item-introduction"
            rows="3"
            :maxlength="INTRODUCTION_LIMIT"
            :disabled="submitting"
          />
        </label>
        <label class="space-upload__field">
          <span>分类</span>
          <input
            v-model="activeDraft.category"
            data-test="upload-item-category"
            type="text"
            :maxlength="CATEGORY_LIMIT"
            :disabled="submitting"
          >
        </label>
        <label class="space-upload__field">
          <span>标签（逗号分隔）</span>
          <input
            v-model="activeDraft.tags"
            data-test="upload-item-tags"
            type="text"
            :disabled="submitting"
          >
        </label>

        <p
          v-if="activeDraft.error"
          class="space-upload__error"
          data-test="upload-save-error"
        >
          {{ activeDraft.error }}
        </p>

        <div class="space-upload__submit">
          <span
            class="space-upload__submit-count"
            data-test="upload-pending-count"
          >共 {{ drafts.length }} 张，{{ dirtyCount }} 张待同步</span>
          <button
            type="button"
            class="space-upload__submit-button"
            data-test="upload-submit"
            :disabled="!canSubmit"
            @click="submit"
          >
            {{ submitting ? '提交中…' : '提交' }}
          </button>
        </div>
      </article>
    </template>
  </section>
</template>

<style scoped lang="scss">
.space-upload {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 100%;
}

.space-upload__file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}

.space-upload__start {
  display: flex;
  flex-direction: column;
  gap: 14px;
  align-items: center;
  padding: 64px 24px;
  text-align: center;
  background: color-mix(in srgb, var(--charcoal) 60%, transparent);
  border: 1px dashed var(--ash);
  border-radius: var(--radius-card);
}

.space-upload__upload-button {
  width: min(320px, 100%);
  padding: 16px 28px;
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--night);
  cursor: pointer;
  background: var(--dusk);
  border: 1px solid var(--dusk);
  border-radius: var(--radius-pill);
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.space-upload__upload-button:hover:not(:disabled) {
  background: var(--ember);
  border-color: var(--ember);
}

.space-upload__upload-button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.space-upload__url-toggle {
  padding: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--haze);
  text-decoration: underline;
  background: transparent;
  border: 0;
}

.space-upload__url-toggle:hover {
  color: var(--volt);
}

.space-upload__url-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  width: min(560px, 100%);
}

.space-upload__input {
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

.space-upload__input:focus {
  border-color: color-mix(in srgb, var(--volt) 55%, transparent);
  outline: none;
}

.space-upload__confirm {
  padding: 10px 18px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--bone);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: 8px;
}

.space-upload__confirm:hover:not(:disabled) {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 55%, transparent);
}

.space-upload__confirm:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.space-upload__progress {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--dusk);
}

.space-upload__failures {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: min(560px, 100%);
  padding: 0;
  margin: 0;
  list-style: none;
}

.space-upload__failure {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  font-size: 12px;
  color: var(--ember);
  background: color-mix(in srgb, var(--ember) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--ember) 35%, transparent);
  border-radius: 8px;
}

.space-upload__failure-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.space-upload__failure-error {
  font-family: var(--font-mono);
  font-size: 11px;
}

.space-upload__warning {
  width: min(560px, 100%);
  padding: 12px 16px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ember);
  background: color-mix(in srgb, var(--ember) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--ember) 35%, transparent);
  border-radius: 8px;
}

.space-upload__error {
  width: 100%;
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

.space-upload__link:hover {
  color: var(--volt);
}

.space-upload__editor-head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.space-upload__thumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.space-upload__thumb {
  position: relative;
  width: 64px;
  height: 48px;
  padding: 0;
  overflow: hidden;
  cursor: pointer;
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 6px;
}

.space-upload__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.space-upload__thumb--active {
  border-color: var(--volt);
}

.space-upload__thumb-dot {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 6px;
  height: 6px;
  background: var(--volt);
  border-radius: 50%;
}

.space-upload__add-more {
  padding: 8px 14px;
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.space-upload__add-more:hover:not(:disabled) {
  color: var(--bone);
  border-color: var(--haze);
}

.space-upload__add-more:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.space-upload__editor {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
}

.space-upload__preview {
  width: 100%;
  overflow: hidden;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.space-upload__preview img {
  display: block;
  width: 100%;
  max-height: 560px;
  object-fit: contain;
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
  padding: 10px 14px;
  font-family: var(--font-body);
  font-size: 14px;
  letter-spacing: normal;
  text-transform: none;
  color: var(--bone);
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: 8px;
  resize: vertical;
}

.space-upload__field input:focus,
.space-upload__field textarea:focus {
  border-color: color-mix(in srgb, var(--volt) 55%, transparent);
  outline: none;
}

.space-upload__field input:disabled,
.space-upload__field textarea:disabled {
  opacity: 0.5;
}

.space-upload__submit {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 18px;
  align-items: center;
  justify-content: space-between;
  padding-top: 4px;
}

.space-upload__submit-count {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--haze);
}

.space-upload__submit-button {
  width: 100%;
  padding: 14px 24px;
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--night);
  cursor: pointer;
  background: var(--dusk);
  border: 1px solid var(--dusk);
  border-radius: 8px;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.space-upload__submit-button:hover:not(:disabled) {
  background: var(--ember);
  border-color: var(--ember);
}

.space-upload__submit-button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

@media (max-width: 640px) {
  .space-upload__start {
    padding: 44px 18px;
  }

  .space-upload__url-form {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
