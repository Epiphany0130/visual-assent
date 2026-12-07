<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { pictureApi } from '@/api/pictures'
import type { PictureVO } from '@/api/types'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import PictureCard from './PictureCard.vue'
import { useUserStore } from '@/stores/user'

const emit = defineEmits<{ close: [] }>()
const route = useRoute()
const userStore = useUserStore()
const canSearch = computed(() => userStore.isLoggedIn)

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const ACCEPTED_LABEL = 'JPG、PNG、WebP、GIF'
const MAX_SIZE = 5 * 1024 * 1024

const previewUrl = ref('')
const validationError = ref('')
const results = ref<PictureVO[]>([])
const loading = ref(false)
const searched = ref(false)
const error = ref<string | null>(null)
let previewObjectUrl = ''
let requestId = 0
let lastFile: File | null = null

function toMessage(value: unknown): string {
  return value instanceof Error && value.message ? value.message : '图片搜索失败，请稍后重试'
}

function releasePreview(): void {
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl)
    previewObjectUrl = ''
  }
  previewUrl.value = ''
}

function showPreview(file: File): void {
  releasePreview()
  if (typeof URL.createObjectURL !== 'function') return
  previewObjectUrl = URL.createObjectURL(file)
  previewUrl.value = previewObjectUrl
}

function validate(file: File): string {
  const type = file.type.toLowerCase()
  const byExtension = /\.(jpe?g|png|webp|gif)$/i.test(file.name)
  if (!ACCEPTED_TYPES.includes(type) && !byExtension) {
    return `仅支持 ${ACCEPTED_LABEL} 格式的图片`
  }
  if (file.size > MAX_SIZE) {
    return '图片大小不能超过 5MB'
  }
  return ''
}

async function search(file: File): Promise<void> {
  const id = ++requestId
  loading.value = true
  error.value = null
  results.value = []
  searched.value = false
  try {
    const matches = await pictureApi.searchImage(file)
    if (id !== requestId) return
    results.value = matches
    searched.value = true
  } catch (cause) {
    if (id !== requestId) return
    error.value = toMessage(cause)
  } finally {
    if (id === requestId) loading.value = false
  }
}

function handleFile(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  validationError.value = ''
  const message = validate(file)
  if (message) {
    lastFile = null
    results.value = []
    searched.value = false
    error.value = null
    requestId += 1
    loading.value = false
    releasePreview()
    input.value = ''
    validationError.value = message
    return
  }

  lastFile = file
  showPreview(file)
  void search(file)
}

function retry(): void {
  if (lastFile) void search(lastFile)
}

function reset(): void {
  requestId += 1
  loading.value = false
  lastFile = null
  results.value = []
  searched.value = false
  error.value = null
  validationError.value = ''
  releasePreview()
}

function clearAndClose(): void {
  reset()
  emit('close')
}

onBeforeUnmount(releasePreview)
</script>

<template>
  <section
    class="image-panel"
    data-test="image-panel"
    aria-label="以图搜图"
  >
    <header class="image-panel__head">
      <div>
        <p class="eyebrow">
          VISUAL SEARCH
        </p>
        <h2 class="image-panel__title">
          以图搜图
        </h2>
      </div>
      <button
        type="button"
        class="image-panel__close"
        data-test="image-close"
        @click="emit('close')"
      >
        返回图库
      </button>
    </header>

    <div
      v-if="!canSearch"
      class="image-panel__auth"
      data-test="image-login-required"
    >
      <p class="image-panel__auth-text">
        以图搜图需要登录后使用，公共图库浏览不受影响。
      </p>
      <RouterLink
        class="image-panel__auth-link"
        :to="{ name: 'login', query: { redirect: route.fullPath } }"
      >
        去登录
      </RouterLink>
    </div>

    <template v-else>
      <div class="image-panel__picker">
        <label
          class="image-panel__select"
          for="gallery-image-input"
        >
          选择图片
        </label>
        <input
          id="gallery-image-input"
          class="image-panel__input"
          data-test="image-input"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          @change="handleFile"
        >
        <p class="image-panel__note">
          选择图片后开始搜索，每次 2 分。支持 {{ ACCEPTED_LABEL }}，单张不超过 5MB。
        </p>
      </div>

      <p
        v-if="validationError"
        class="image-panel__validation"
        data-test="image-error"
        role="alert"
      >
        {{ validationError }}
      </p>

      <div
        v-if="previewUrl"
        class="image-panel__preview"
      >
        <img
          :src="previewUrl"
          alt="待搜索的图片预览"
          data-test="image-preview"
        >
        <div class="image-panel__preview-meta">
          <span class="image-panel__preview-label">查询图片</span>
          <button
            type="button"
            class="image-panel__reset"
            data-test="image-clear"
            @click="clearAndClose"
          >
            清除图片条件
          </button>
        </div>
      </div>

      <AppSkeleton v-if="loading" />
      <AppError
        v-else-if="error"
        :message="error"
        @retry="retry"
      />
      <div
        v-else-if="searched && !results.length"
        data-test="image-empty"
      >
        <AppEmpty
          title="没有找到相似图片"
          description="换一张图片，或稍后再试。"
        />
      </div>
      <div
        v-else-if="results.length"
        class="image-panel__results"
        data-test="image-results"
      >
        <PictureCard
          v-for="picture in results"
          :key="picture.id"
          :picture="picture"
        />
      </div>
      <p
        v-else
        class="image-panel__placeholder"
      >
        上传一张图片，找到公共图库中视觉上相近的素材。
      </p>
    </template>
  </section>
</template>

<style scoped lang="scss">
.image-panel {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: clamp(20px, 3vw, 32px);
  background: color-mix(in srgb, var(--charcoal) 80%, transparent);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.image-panel__head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-start;
  justify-content: space-between;
}

.image-panel__title {
  font-family: var(--font-display);
  font-size: clamp(26px, 3vw, 36px);
  font-weight: 800;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: var(--bone);
}

.image-panel__close {
  padding: 8px 14px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.image-panel__close:hover {
  color: var(--bone);
  border-color: var(--haze);
}

.image-panel__picker {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.image-panel__select {
  padding: 10px 18px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--night);
  cursor: pointer;
  background: var(--volt);
  border: 1px solid var(--volt);
  border-radius: var(--radius-pill);
}

.image-panel__input {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.image-panel__note {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
  color: var(--haze);
}

.image-panel__validation {
  padding: 10px 14px;
  font-size: 13px;
  color: var(--dusk);
  border: 1px solid var(--ember);
  border-radius: var(--radius-card);
}

.image-panel__preview {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  align-items: flex-end;
}

.image-panel__preview img {
  width: min(240px, 100%);
  aspect-ratio: 4 / 3;
  object-fit: cover;
  background: var(--ash);
  border-radius: var(--radius-card);
}

.image-panel__preview-meta {
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: flex-start;
}

.image-panel__preview-label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--dusk);
}

.image-panel__reset {
  padding: 8px 14px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.image-panel__reset:hover {
  color: var(--bone);
  border-color: var(--haze);
}

.image-panel__results {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
  gap: 16px;
}

.image-panel__placeholder {
  padding: 20px 0;
  font-size: 13px;
  color: var(--haze);
}

.image-panel__auth {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  align-items: center;
  justify-content: space-between;
  padding: 18px 20px;
  border: 1px dashed var(--ash);
  border-radius: var(--radius-card);
}

.image-panel__auth-text {
  margin: 0;
  color: var(--haze);
}

.image-panel__auth-link {
  padding: 8px 14px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--bone);
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}
</style>
