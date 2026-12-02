<script setup lang="ts">
defineProps<{
  title: string
  description?: string
}>()
</script>

<template>
  <div class="app-empty">
    <p class="app-empty__title">
      {{ title }}
    </p>
    <p
      v-if="description"
      class="app-empty__description"
    >
      {{ description }}
    </p>
    <div
      v-if="$slots.action"
      class="app-empty__action"
    >
      <slot name="action" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.app-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 48px 24px;
  text-align: center;
  background: color-mix(in srgb, var(--charcoal) 60%, transparent);
  border: 1px dashed var(--ash);
  border-radius: var(--radius-card);
}

.app-empty__title {
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: var(--bone);
}

.app-empty__description {
  max-width: 42ch;
  font-size: 14px;
  line-height: 1.6;
  color: var(--haze);
}

.app-empty__action {
  margin-top: 8px;
}
</style>
