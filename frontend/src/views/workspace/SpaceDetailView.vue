<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { spaceApi } from '@/api/spaces'
import { pictureApi } from '@/api/pictures'
import type { PictureVO, SpaceVO } from '@/api/types'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import PictureCard from '@/components/business/PictureCard.vue'
import { useUserStore } from '@/stores/user'

const PAGE_SIZE = 20
const LEVEL_LABELS = ['免费版', '基础版', '专业版']

const route = useRoute()
const store = useUserStore()

const space = ref<SpaceVO | null>(null)
const pictures = ref<PictureVO[]>([])
const total = ref(0)
const current = ref(1)
const loading = ref(false)
const picturesLoading = ref(false)
const error = ref<string | null>(null)
const picturesError = ref<string | null>(null)

let requestId = 0
let picturesRequestId = 0

const spaceId = computed(() => String(route.params.id ?? ''))
const levelLabel = computed(() => {
  const value = space.value?.spaceLevel
  return value === undefined ? '未设置' : (LEVEL_LABELS[value] ?? `等级 ${value}`)
})
const typeLabel = computed(() => (space.value?.spaceType === 1 ? '团队空间' : '私有空间'))
const roleLabel = computed(() => {
  if (!space.value) return ''
  if (space.value.userId === store.user?.id) return '创建者'
  const permissions = space.value.permissionList ?? []
  if (permissions.includes('spaceUser:manage')) return '管理员'
  if (permissions.includes('picture:edit')) return '编辑者'
  return '查看者'
})
const pictureCount = computed(() => space.value?.totalCount ?? total.value)
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

async function loadPictures(): Promise<void> {
  const id = spaceId.value
  if (!id) return
  const request = ++picturesRequestId
  picturesLoading.value = true
  picturesError.value = null
  try {
    const page = await pictureApi.listPage({
      spaceId: id,
      current: current.value,
      pageSize: PAGE_SIZE
    })
    if (request !== picturesRequestId) return
    pictures.value = page.records
    total.value = page.total
    current.value = page.current
  } catch (cause) {
    if (request !== picturesRequestId) return
    picturesError.value = toMessage(cause, '空间图片加载失败，请稍后重试')
  } finally {
    if (request === picturesRequestId) picturesLoading.value = false
  }
}

async function load(): Promise<void> {
  const id = spaceId.value
  if (!id) return
  const request = ++requestId
  loading.value = true
  error.value = null
  try {
    const detail = await spaceApi.getVO(id)
    if (request !== requestId) return
    space.value = detail
    current.value = 1
    void loadPictures()
  } catch (cause) {
    if (request !== requestId) return
    error.value = toMessage(cause, '空间加载失败，请稍后重试')
  } finally {
    if (request === requestId) loading.value = false
  }
}

function goPage(page: number): void {
  if (page < 1 || page > pageCount.value || page === current.value) return
  current.value = page
  void loadPictures()
}

watch(spaceId, () => {
  space.value = null
  pictures.value = []
  total.value = 0
  current.value = 1
  void load()
}, { immediate: true })

onBeforeUnmount(() => {
  requestId += 1
  picturesRequestId += 1
})
</script>

<template>
  <section class="space-detail">
    <RouterLink
      class="space-detail__back"
      :to="{ name: 'spaces' }"
    >
      ← 我的空间
    </RouterLink>

    <AppSkeleton
      v-if="loading && !space"
      variant="list"
    />
    <AppError
      v-else-if="error && !space"
      :message="error"
      @retry="load"
    />

    <template v-else-if="space">
      <header class="space-detail__head">
        <div class="space-detail__intro">
          <p class="eyebrow">
            SPACE / {{ typeLabel }}
          </p>
          <h1 class="space-detail__title display">
            {{ space.spaceName }}
          </h1>
          <p
            v-if="space.spaceDesc"
            class="space-detail__desc"
          >
            {{ space.spaceDesc }}
          </p>
        </div>
        <div class="space-detail__badges">
          <span class="space-detail__badge">{{ levelLabel }}</span>
          <span class="space-detail__badge space-detail__badge--role">{{ roleLabel }}</span>
        </div>
      </header>

      <dl class="space-detail__meta">
        <div class="space-detail__meta-item">
          <dt>图片</dt>
          <dd>{{ pictureCount }} 张</dd>
        </div>
        <div class="space-detail__meta-item">
          <dt>已用空间</dt>
          <dd>{{ formatSize(space.totalSize) }}</dd>
        </div>
        <div class="space-detail__meta-item">
          <dt>创建者</dt>
          <dd>{{ space.user?.userName || space.user?.userAccount || '未知' }}</dd>
        </div>
        <div class="space-detail__meta-item">
          <dt>容量</dt>
          <dd>{{ space.maxCount ?? 0 }} 张 / {{ formatSize(space.maxSize) }}</dd>
        </div>
      </dl>

      <section class="space-detail__pictures">
        <div class="space-detail__section-head">
          <h2 class="space-detail__section-title">
            空间图片
          </h2>
          <span class="space-detail__section-count">{{ total }} 张</span>
        </div>

        <AppSkeleton
          v-if="picturesLoading"
          variant="grid"
          :rows="2"
        />
        <AppError
          v-else-if="picturesError"
          :message="picturesError"
          @retry="loadPictures"
        />
        <div
          v-else-if="!pictures.length"
          data-test="space-pictures-empty"
        >
          <AppEmpty
            title="还没有图片"
            description="这个空间还没有入库素材；上传能力会在 P1 接入。"
          />
        </div>
        <div
          v-else
          class="space-detail__grid"
        >
          <div
            v-for="picture in pictures"
            :key="picture.id"
            data-test="space-detail-picture"
          >
            <PictureCard :picture="picture" />
          </div>
        </div>

        <nav
          v-if="pageCount > 1 && !picturesLoading && !picturesError"
          class="space-detail__pager"
          aria-label="空间图片分页"
        >
          <button
            type="button"
            :disabled="current <= 1"
            @click="goPage(current - 1)"
          >
            上一页
          </button>
          <span>第 {{ current }} / {{ pageCount }} 页</span>
          <button
            type="button"
            :disabled="current >= pageCount"
            @click="goPage(current + 1)"
          >
            下一页
          </button>
        </nav>
      </section>
    </template>
  </section>
</template>

<style scoped lang="scss">
.space-detail {
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
}

.space-detail__back {
  align-self: flex-start;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--haze);
}

.space-detail__back:hover {
  color: var(--bone);
}

.space-detail__head {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  align-items: flex-end;
  justify-content: space-between;
}

.space-detail__intro {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 720px;
}

.space-detail__title {
  font-size: clamp(38px, 6vw, 68px);
}

.space-detail__desc {
  max-width: 60ch;
  font-size: 14px;
  line-height: 1.7;
  color: var(--haze);
}

.space-detail__badges {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.space-detail__badge {
  padding: 5px 12px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--haze);
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.space-detail__badge--role {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 45%, transparent);
}

.space-detail__meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 1px;
  overflow: hidden;
  background: var(--ash);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.space-detail__meta-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 18px;
  background: var(--charcoal);
}

.space-detail__meta-item dt {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--dusk);
}

.space-detail__meta-item dd {
  font-size: 15px;
  color: var(--bone);
}

.space-detail__section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.space-detail__section-title {
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--bone);
}

.space-detail__section-count {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--haze);
}

.space-detail__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
  gap: 18px;
}

.space-detail__pager {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: center;
  padding-top: 20px;
}

.space-detail__pager button {
  padding: 8px 16px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.space-detail__pager button:hover:not(:disabled) {
  color: var(--bone);
  border-color: var(--haze);
}

.space-detail__pager button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.space-detail__pager span {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--haze);
}
</style>
