<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    variant?: 'grid' | 'list'
    rows?: number
  }>(),
  { variant: 'grid', rows: 4 }
)

const items = computed(() => {
  const count = props.variant === 'grid' ? 8 : Math.max(0, Math.floor(props.rows))
  return Array.from({ length: count }, (_, index) => index)
})
</script>

<template>
  <div
    class="app-skeleton"
    :class="`app-skeleton--${variant}`"
    role="status"
    aria-label="内容加载中"
  >
    <div
      v-for="item in items"
      :key="item"
      class="app-skeleton__block"
    />
  </div>
</template>

<style scoped lang="scss">
.app-skeleton--grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 20px;
}

.app-skeleton--list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.app-skeleton__block {
  background: var(--ash);
  animation: app-skeleton-pulse 1.4s ease-in-out infinite alternate;
}

.app-skeleton--grid .app-skeleton__block {
  aspect-ratio: 4 / 3;
  border-radius: var(--radius-card);
}

.app-skeleton--list .app-skeleton__block {
  height: 68px;
  border-radius: 8px;
}

@keyframes app-skeleton-pulse {
  from {
    opacity: 0.45;
  }

  to {
    opacity: 0.9;
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-skeleton__block {
    animation: none;
    opacity: 0.6;
  }
}
</style>
