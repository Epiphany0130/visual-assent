<script setup lang="ts">
import { computed, ref } from 'vue'
import { pictureApi } from '@/api/pictures'
import type { PictureVO } from '@/api/types'
import AppEmpty from '@/components/base/AppEmpty.vue'
import AppError from '@/components/base/AppError.vue'
import AppSkeleton from '@/components/base/AppSkeleton.vue'
import PictureCard from './PictureCard.vue'

const emit = defineEmits<{ close: [] }>()

interface PaletteColor {
  name: string
  hex: string
}

/** 与 mock 主色数据一致的固定色板。 */
const PALETTE: PaletteColor[] = [
  { name: '暖橙', hex: '#E8894A' },
  { name: '青柠', hex: '#C8FF2E' },
  { name: '冷灰', hex: '#9A958C' },
  { name: '铁锈', hex: '#B8532A' },
  { name: '炭黑', hex: '#24272D' },
  { name: '骨白', hex: '#ECE6DC' }
]

const selected = ref<PaletteColor | null>(null)
const results = ref<PictureVO[]>([])
const loading = ref(false)
const searched = ref(false)
const error = ref<string | null>(null)
const checked = ref(false)
let requestId = 0

const selectedHex = computed(() => selected.value?.hex ?? '')
const selectedName = computed(() => selected.value?.name ?? '')

function toMessage(value: unknown): string {
  return value instanceof Error && value.message ? value.message : '颜色搜索失败，请稍后重试'
}

async function search(): Promise<void> {
  if (!selected.value || loading.value) return
  const id = ++requestId
  loading.value = true
  error.value = null
  results.value = []
  searched.value = false
  try {
    const matches = await pictureApi.searchColor(selected.value.hex)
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

function select(color: PaletteColor): void {
  selected.value = color
  checked.value = true
  results.value = []
  searched.value = false
  error.value = null
  requestId += 1
  loading.value = false
}

function reset(): void {
  requestId += 1
  loading.value = false
  selected.value = null
  results.value = []
  searched.value = false
  error.value = null
}

function clearAndClose(): void {
  reset()
  emit('close')
}
</script>

<template>
  <section
    class="color-panel"
    data-test="color-panel"
    aria-label="按色搜图"
  >
    <header class="color-panel__head">
      <div>
        <p class="eyebrow">
          COLOR SEARCH
        </p>
        <h2 class="color-panel__title">
          按主色检索
        </h2>
      </div>
      <button
        type="button"
        class="color-panel__close"
        data-test="color-close"
        @click="emit('close')"
      >
        返回图库
      </button>
    </header>

    <div
      class="color-panel__palette"
      role="group"
      aria-label="选择主色"
    >
      <button
        v-for="color in PALETTE"
        :key="color.hex"
        type="button"
        class="color-panel__swatch"
        :class="{ 'color-panel__swatch--active': selectedHex === color.hex }"
        :aria-pressed="selectedHex === color.hex"
        :aria-label="`${color.name} ${color.hex}`"
        :style="{ '--swatch': color.hex }"
        data-test="color-option"
        @click="select(color)"
      >
        <span class="color-panel__dot" />
        <span class="color-panel__name">{{ color.name }}</span>
        <span class="color-panel__hex">{{ color.hex }}</span>
      </button>
    </div>

    <div class="color-panel__actions">
      <button
        type="button"
        class="color-panel__search"
        data-test="color-search"
        :disabled="!selected || loading"
        @click="search"
      >
        搜索这个颜色
      </button>
      <button
        v-if="checked"
        type="button"
        class="color-panel__reset"
        data-test="color-clear"
        @click="clearAndClose"
      >
        清除颜色条件
      </button>
      <p
        v-if="selected"
        class="color-panel__hint"
        role="status"
      >
        当前主色：{{ selectedName }} {{ selectedHex }}
      </p>
    </div>

    <AppSkeleton v-if="loading" />
    <AppError
      v-else-if="error"
      :message="error"
      @retry="search"
    />
    <div
      v-else-if="searched && !results.length"
      data-test="color-empty"
    >
      <AppEmpty
        title="没有匹配的颜色"
        description="换一个主色再试一次。"
      />
    </div>
    <div
      v-else-if="results.length"
      class="color-panel__results"
      data-test="color-results"
    >
      <PictureCard
        v-for="picture in results"
        :key="picture.id"
        :picture="picture"
      />
    </div>
    <p
      v-else
      class="color-panel__placeholder"
    >
      选择一个主色，找到相近色调的公共素材。
    </p>
  </section>
</template>

<style scoped lang="scss">
.color-panel {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: clamp(20px, 3vw, 32px);
  background: color-mix(in srgb, var(--charcoal) 80%, transparent);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.color-panel__head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-start;
  justify-content: space-between;
}

.color-panel__title {
  font-family: var(--font-display);
  font-size: clamp(26px, 3vw, 36px);
  font-weight: 800;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: var(--bone);
}

.color-panel__close,
.color-panel__reset {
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

.color-panel__close:hover,
.color-panel__reset:hover {
  color: var(--bone);
  border-color: var(--haze);
}

.color-panel__palette {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 10px;
}

.color-panel__swatch {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 10px 12px;
  text-align: left;
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
  transition: border-color 0.2s ease;
}

.color-panel__swatch:hover {
  border-color: var(--haze);
}

.color-panel__swatch--active {
  border-color: var(--volt);
  box-shadow: inset 0 0 0 1px var(--volt);
}

.color-panel__dot {
  width: 22px;
  height: 22px;
  background: var(--swatch);
  border: 1px solid color-mix(in srgb, var(--bone) 25%, transparent);
  border-radius: 50%;
}

.color-panel__name {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--bone);
}

.color-panel__hex {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--haze);
}

.color-panel__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.color-panel__search {
  padding: 10px 18px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--night);
  background: var(--volt);
  border: 1px solid var(--volt);
  border-radius: var(--radius-pill);
}

.color-panel__search:disabled {
  color: var(--haze);
  background: transparent;
  border-color: var(--ash);
  cursor: not-allowed;
}

.color-panel__hint {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--haze);
}

.color-panel__results {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
  gap: 16px;
}

.color-panel__placeholder {
  padding: 20px 0;
  font-size: 13px;
  color: var(--haze);
}
</style>
