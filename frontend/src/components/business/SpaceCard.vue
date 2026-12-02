<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { SpaceRole, SpaceVO } from '@/api/types'

const props = defineProps<{
  space: SpaceVO
  levelLabel: string
  role?: SpaceRole
}>()

const typeLabel = computed(() => (props.space.spaceType === 1 ? '团队空间' : '私有空间'))

const roleLabel = computed(() => {
  switch (props.role) {
    case 'admin':
      return '管理员'
    case 'editor':
      return '编辑者'
    case 'viewer':
      return '查看者'
    default:
      return ''
  }
})
</script>

<template>
  <RouterLink
    class="space-card"
    data-test="space-card-link"
    :to="{ name: 'space-detail', params: { id: space.id } }"
    :aria-label="`进入空间：${space.spaceName}`"
  >
    <header class="space-card__head">
      <h2 class="space-card__name">
        {{ space.spaceName }}
      </h2>
      <span class="space-card__type">{{ typeLabel }}</span>
    </header>

    <p
      v-if="space.spaceDesc"
      class="space-card__desc"
    >
      {{ space.spaceDesc }}
    </p>

    <dl class="space-card__meta">
      <div class="space-card__meta-item">
        <dt class="space-card__meta-label">
          等级
        </dt>
        <dd
          class="space-card__meta-value"
          data-test="space-level-label"
        >
          {{ levelLabel }}
        </dd>
      </div>
      <div class="space-card__meta-item">
        <dt class="space-card__meta-label">
          图片
        </dt>
        <dd
          class="space-card__meta-value"
          data-test="space-count"
        >
          {{ space.totalCount ?? 0 }} 张
        </dd>
      </div>
      <div
        v-if="role"
        class="space-card__meta-item"
      >
        <dt class="space-card__meta-label">
          我的角色
        </dt>
        <dd
          class="space-card__meta-value space-card__meta-value--role"
          data-test="space-role"
        >
          {{ roleLabel }}
        </dd>
      </div>
    </dl>
    <span class="space-card__enter">进入空间 →</span>
  </RouterLink>
</template>

<style scoped lang="scss">
.space-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 20px;
  color: inherit;
  text-decoration: none;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
  transition:
    border-color 0.2s ease,
    transform 0.2s ease;
}

.space-card:hover {
  border-color: var(--dusk);
  transform: translateY(-2px);
}

.space-card__enter {
  margin-top: auto;
  padding-top: 4px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--volt);
}

.space-card__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.space-card__name {
  font-family: var(--font-display);
  font-size: 24px;
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: 0.02em;
  color: var(--bone);
}

.space-card__type {
  flex: none;
  padding: 3px 10px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--dusk);
  border: 1px solid color-mix(in srgb, var(--dusk) 45%, transparent);
  border-radius: var(--radius-pill);
}

.space-card__desc {
  font-size: 13px;
  line-height: 1.6;
  color: var(--haze);
}

.space-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 24px;
  margin: 0;
  padding-top: 12px;
  border-top: 1px solid var(--ash);
}

.space-card__meta-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.space-card__meta-label {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--haze);
}

.space-card__meta-value {
  margin: 0;
  font-size: 13px;
  color: var(--bone);
}

.space-card__meta-value--role {
  color: var(--volt);
}
</style>
