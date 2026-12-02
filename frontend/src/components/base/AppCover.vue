<script setup lang="ts">
import { ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    src: string
    alt: string
    ratio?: string
  }>(),
  { ratio: '4 / 3' }
)

const emit = defineEmits<{ error: [] }>()

const failed = ref(false)

watch(
  () => props.src,
  () => {
    failed.value = false
  }
)

function handleError(): void {
  if (failed.value) return
  failed.value = true
  emit('error')
}
</script>

<template>
  <div
    class="app-cover"
    :style="{ aspectRatio: ratio }"
  >
    <img
      v-if="!failed"
      class="app-cover__image"
      :src="src"
      :alt="alt"
      loading="lazy"
      @error="handleError"
    >
    <div
      v-else
      class="app-cover__fallback"
    >
      <slot name="fallback">
        {{ alt }}
      </slot>
    </div>
  </div>
</template>

<style scoped lang="scss">
.app-cover {
  position: relative;
  width: 100%;
  overflow: hidden;
  background: var(--ash);
  border-radius: var(--radius-card);
}

.app-cover__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.app-cover__fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding: 16px;
  font-size: 12px;
  line-height: 1.5;
  letter-spacing: 0.08em;
  text-align: center;
  color: var(--haze);
  background: color-mix(in srgb, var(--charcoal) 80%, var(--ash));
}
</style>
