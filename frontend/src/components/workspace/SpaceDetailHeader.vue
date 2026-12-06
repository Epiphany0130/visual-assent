<script setup lang="ts">
import { computed } from 'vue'
import type { SpaceVO } from '@/api/types'
import { hasPermission } from '@/utils/permission'

const props = defineProps<{ space: SpaceVO }>()

const LEVEL_LABELS = ['免费版', '基础版', '专业版']

const levelLabel = computed(() => {
  const value = props.space.spaceLevel
  return value === undefined ? '未设置' : (LEVEL_LABELS[value] ?? `等级 ${value}`)
})
const typeLabel = computed(() => (props.space.spaceType === 1 ? '团队空间' : '私有空间'))
const roleLabel = computed(() => {
  if (hasPermission(props.space.permissionList, 'spaceUser:manage')) return '管理员'
  if (hasPermission(props.space.permissionList, 'picture:edit')) return '编辑者'
  return '查看者'
})
const ownerLabel = computed(
  () => props.space.user?.userName || props.space.user?.userAccount || props.space.userId || '未知'
)
const usedCount = computed(() => props.space.totalCount ?? 0)
const maxCount = computed(() => props.space.maxCount ?? 0)

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}
</script>

<template>
  <header class="space-header">
    <div class="space-header__head">
      <div class="space-header__intro">
        <p class="eyebrow">
          SPACE / {{ typeLabel }}
        </p>
        <h1 class="space-header__title display">
          {{ space.spaceName }}
        </h1>
        <p
          v-if="space.spaceDesc"
          class="space-header__desc"
        >
          {{ space.spaceDesc }}
        </p>
      </div>
      <div class="space-header__badges">
        <span class="space-header__badge">{{ levelLabel }}</span>
        <span class="space-header__badge space-header__badge--role">{{ roleLabel }}</span>
      </div>
    </div>

    <dl class="space-header__meta">
      <div class="space-header__meta-item">
        <dt>图片</dt>
        <dd>{{ usedCount }} / {{ maxCount }} 张</dd>
      </div>
      <div class="space-header__meta-item">
        <dt>已用空间</dt>
        <dd>{{ formatSize(space.totalSize) }} / {{ formatSize(space.maxSize) }}</dd>
      </div>
      <div class="space-header__meta-item">
        <dt>创建者</dt>
        <dd>{{ ownerLabel }}</dd>
      </div>
    </dl>
  </header>
</template>

<style scoped lang="scss">
.space-header {
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
}

.space-header__head {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  align-items: flex-end;
  justify-content: space-between;
}

.space-header__intro {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 720px;
}

.space-header__title {
  font-size: clamp(38px, 6vw, 68px);
}

.space-header__desc {
  max-width: 60ch;
  font-size: 14px;
  line-height: 1.7;
  color: var(--haze);
}

.space-header__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.space-header__badge {
  padding: 5px 12px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--haze);
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.space-header__badge--role {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 45%, transparent);
}

.space-header__meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 1px;
  overflow: hidden;
  background: var(--ash);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.space-header__meta-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 18px;
  background: var(--charcoal);
}

.space-header__meta-item dt {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--dusk);
}

.space-header__meta-item dd {
  font-size: 15px;
  color: var(--bone);
}
</style>
