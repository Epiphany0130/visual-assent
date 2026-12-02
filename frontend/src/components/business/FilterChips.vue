<script setup lang="ts">
defineProps<{
  categories: string[]
  tags: string[]
  activeCategory?: string
  activeTags: string[]
  hasFilters: boolean
}>()

const emit = defineEmits<{
  selectCategory: [category?: string]
  toggleTag: [tag: string]
  clear: []
}>()

function selectCategory(category: string, active: boolean): void {
  emit('selectCategory', active ? undefined : category)
}
</script>

<template>
  <div
    v-if="categories.length || tags.length || hasFilters"
    class="filter-chips"
  >
    <div
      v-if="categories.length"
      class="filter-chips__group"
      role="group"
      aria-label="按分类筛选"
    >
      <span class="filter-chips__label">分类</span>
      <button
        v-for="category in categories"
        :key="category"
        type="button"
        class="filter-chips__chip"
        :class="{ 'filter-chips__chip--active': category === activeCategory }"
        :aria-pressed="category === activeCategory"
        data-test="category-chip"
        @click="selectCategory(category, category === activeCategory)"
      >
        {{ category }}
      </button>
    </div>

    <div
      v-if="tags.length"
      class="filter-chips__group"
      role="group"
      aria-label="按标签筛选"
    >
      <span class="filter-chips__label">标签</span>
      <button
        v-for="tag in tags"
        :key="tag"
        type="button"
        class="filter-chips__chip"
        :class="{ 'filter-chips__chip--active': activeTags.includes(tag) }"
        :aria-pressed="activeTags.includes(tag)"
        data-test="tag-chip"
        @click="emit('toggleTag', tag)"
      >
        #{{ tag }}
      </button>
    </div>

    <button
      v-if="hasFilters"
      type="button"
      class="filter-chips__clear"
      data-test="clear-filters"
      @click="emit('clear')"
    >
      清除全部筛选
    </button>
  </div>
</template>

<style scoped lang="scss">
.filter-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 20px;
  align-items: center;
}

.filter-chips__group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.filter-chips__label {
  margin-right: 2px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--haze);
}

.filter-chips__chip {
  padding: 6px 12px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.06em;
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    border-color 0.2s ease,
    background-color 0.2s ease;
}

.filter-chips__chip:hover {
  color: var(--bone);
  border-color: var(--haze);
}

.filter-chips__chip--active {
  color: var(--night);
  background: var(--volt);
  border-color: var(--volt);
}

.filter-chips__clear {
  margin-left: auto;
  padding: 6px 0;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--dusk);
  background: transparent;
  border: 0;
}

.filter-chips__clear:hover {
  color: var(--bone);
}
</style>
