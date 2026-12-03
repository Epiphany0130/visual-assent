<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{ modelValue: string; aiEnabled?: boolean; aiActive?: boolean }>()
const emit = defineEmits<{ search: [text: string]; aiSearch: [text: string]; clear: [] }>()

const draft = ref(props.modelValue)

watch(
  () => props.modelValue,
  (value) => {
    draft.value = value
  }
)

function submit(): void {
  emit('search', draft.value.trim())
}

function clear(): void {
  draft.value = ''
  emit('clear')
}
</script>

<template>
  <div
    class="search-bar"
    role="search"
  >
    <label
      class="search-bar__label"
      for="gallery-search"
    >搜索图库</label>
    <input
      id="gallery-search"
      v-model="draft"
      class="search-bar__input"
      data-test="search"
      type="search"
      placeholder="搜索名称、简介、标签…"
      autocomplete="off"
      :maxlength="aiEnabled ? 500 : undefined"
      @keyup.enter="submit"
    >
    <button
      type="button"
      class="search-bar__submit"
      :aria-pressed="aiEnabled ? !aiActive : undefined"
      @click="submit"
    >
      搜索
    </button>
    <button
      v-if="aiEnabled"
      type="button"
      class="search-bar__submit search-bar__ai"
      data-test="ai-search"
      :aria-pressed="!!aiActive"
      :disabled="!draft.trim()"
      title="用 AI 理解自然语言找图"
      @click="emit('aiSearch', draft.trim())"
    >
      AI 搜索
    </button>
    <button
      v-if="draft"
      type="button"
      class="search-bar__clear"
      data-test="clear-search"
      @click="clear"
    >
      清除
    </button>
  </div>
</template>

<style scoped lang="scss">
.search-bar {
  display: flex;
  flex: 1 1 320px;
  gap: 8px;
  align-items: center;
}

.search-bar__label {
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

.search-bar__input {
  flex: 1;
  min-width: 0;
  padding: 12px 18px;
  font: inherit;
  color: var(--bone);
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
  transition: border-color 0.2s ease;
}

.search-bar__input::placeholder {
  color: var(--haze);
}

.search-bar__input:focus {
  border-color: var(--volt);
  outline: none;
}

.search-bar__submit,
.search-bar__clear {
  padding: 11px 18px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--night);
  background: var(--volt);
  border: 1px solid var(--volt);
  border-radius: var(--radius-pill);
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.search-bar__submit:hover {
  background: var(--bone);
  border-color: var(--bone);
}

.search-bar__submit[aria-pressed='false'],
.search-bar__clear {
  white-space: nowrap;
  color: var(--haze);
  background: transparent;
  border-color: var(--ash);
}

.search-bar__ai[aria-pressed='true'] {
  color: var(--night);
  background: var(--volt);
}

.search-bar__ai:disabled {
  opacity: 0.5;
}

@media (max-width: 540px) {
  .search-bar:has(.search-bar__ai) {
    flex-wrap: wrap;
  }
  .search-bar:has(.search-bar__ai) .search-bar__input {
    flex: 1 0 100%;
    box-sizing: border-box;
  }
}

.search-bar__clear:hover {
  color: var(--bone);
  border-color: var(--haze);
}
</style>
