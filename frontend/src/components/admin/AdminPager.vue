<script setup lang="ts">
const props = defineProps<{
  current: number
  pageCount: number
}>()

const emit = defineEmits<{
  change: [page: number]
}>()

function go(page: number): void {
  if (page < 1 || page > props.pageCount || page === props.current) return
  emit('change', page)
}
</script>

<template>
  <nav
    class="admin-pager"
    aria-label="分页"
  >
    <button
      type="button"
      :disabled="current <= 1"
      aria-label="上一页"
      @click="go(current - 1)"
    >
      上一页
    </button>
    <span>第 {{ current }} / {{ pageCount }} 页</span>
    <button
      type="button"
      :disabled="current >= pageCount"
      aria-label="下一页"
      @click="go(current + 1)"
    >
      下一页
    </button>
  </nav>
</template>
