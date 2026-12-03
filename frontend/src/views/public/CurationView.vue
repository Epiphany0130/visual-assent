<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { aiApi } from '@/api/ai'
import { curationApi } from '@/api/curation'
import type { AiTaskStatus } from '@/api/types'
import { useUserStore } from '@/stores/user'
import { includeSimilar, type Board } from '@/utils/curation'
import { exportCuration } from '@/utils/exportCuration'

const examples = [
  '找 8 张冷色调、有建筑线条的横图，排成发布会主视觉看板',
  '挑 6 张暖色自然照片，做一组秋日活动灵感',
  '找 4 张适合放标题的极简横图'
]
const variantDirections = ['突出空间层次与线条', '用更有留白的构图突出主题', '用更简洁的主体和更鲜明的光影突出主题']
const route = useRoute()
const router = useRouter()
const user = useUserStore()
const prompt = ref('')
const board = ref<Board | null>(null)
const saved = ref<{ id: string; prompt: string }[]>([])
const busy = ref('')
const error = ref('')
const variantBusy = ref(false)
const variants = ref<{ result?: AiTaskStatus; error?: string }[]>([])
const generationKey = ref(0)
let active = true
let loadVersion = 0
let variantVersion = 0

const archive = computed(() => route.name === 'curation-boards' && !route.params.id)
const exactCount = computed(() => board.value?.matches.filter(tile => !tile.difference).length ?? 0)
const shortfall = computed(() => Math.max(0, (board.value?.count ?? 0) - (board.value?.matches.length ?? 0)))

watch(() => route.fullPath, async () => {
  const version = ++loadVersion
  variantVersion++
  variantBusy.value = false
  variants.value = []
  board.value = null
  busy.value = ''
  error.value = ''
  if (typeof route.query.brief === 'string') prompt.value = route.query.brief.slice(0, 500)
  if (route.name !== 'curation-boards') return
  busy.value = '正在打开…'
  try {
    const id = route.params.id
    if (typeof id === 'string') {
      const result = await curationApi.open(id)
      if (version === loadVersion) board.value = result
    } else {
      const items = await curationApi.list()
      if (version === loadVersion) saved.value = items
    }
  } catch (cause) {
    if (version === loadVersion) error.value = message(cause, '打开看板失败')
  } finally {
    if (version === loadVersion) busy.value = ''
  }
}, { immediate: true })

onUnmounted(() => {
  active = false
  loadVersion++
  variantVersion++
})

function message(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback
}

async function search() {
  const input = prompt.value.trim()
  if (!input || busy.value) return
  if (!user.isLoggedIn) {
    const redirect = router.resolve({ name: 'gallery', query: { brief: input } }).fullPath
    await router.push({ name: 'login', query: { redirect } })
    return
  }
  variantVersion++
  variantBusy.value = false
  variants.value = []
  error.value = ''
  busy.value = '正在查找素材并整理批注…'
  const version = loadVersion
  try {
    const result = await curationApi.search(input)
    if (version === loadVersion) {
      board.value = result
      generationKey.value++
    }
  } catch (cause) {
    if (version === loadVersion) error.value = message(cause, '策展失败，请重试')
  } finally {
    if (version === loadVersion) busy.value = ''
  }
}

async function save() {
  if (!board.value || busy.value) return
  busy.value = '正在保存…'
  error.value = ''
  const version = loadVersion
  try {
    const id = await curationApi.save(board.value)
    if (version === loadVersion) await router.push({ name: 'curation-boards', params: { id } })
  } catch (cause) {
    if (version === loadVersion) error.value = message(cause, '保存失败')
  } finally {
    if (version === loadVersion) busy.value = ''
  }
}

async function download() {
  if (!board.value || busy.value) return
  const version = loadVersion
  busy.value = '正在导出…'
  error.value = ''
  try {
    await exportCuration(board.value)
  } catch {
    if (version === loadVersion) error.value = '导出失败，请检查图片是否可加载以及素材存储是否允许跨域访问。'
  } finally {
    if (version === loadVersion) busy.value = ''
  }
}

async function generate() {
  if (!board.value || variantBusy.value) return
  const source = board.value
  const version = ++variantVersion
  variantBusy.value = true
  variants.value = variantDirections.map(() => ({}))
  await Promise.all(variantDirections.map(async (direction, index) => {
    try {
      const brief = source.matches.filter(tile => tile.imageUrl)
        .map(tile => tile.difference ? `${tile.note}（${tile.difference}）` : tile.note).join('；')
      const input = `为以下素材看板生成一张新图。${direction}。主题：${source.prompt}。风格参考：${brief}`
      const id = await aiApi.generate({ prompt: input.slice(0, 500), width: 1280, height: 720 })
      for (let tick = 0; tick < 90 && active && version === variantVersion; tick++) {
        const result = await aiApi.getTask(id)
        if (version !== variantVersion) return
        if (result.status >= 2) {
          variants.value[index] = { result }
          return
        }
        await new Promise(resolve => window.setTimeout(resolve, 2000))
      }
      if (version === variantVersion) variants.value[index] = { error: '生成超时，请稍后重试' }
    } catch (cause) {
      if (version === variantVersion) variants.value[index] = { error: message(cause, '生成失败') }
    }
  }))
  if (version === variantVersion) variantBusy.value = false
}
</script>

<template>
  <section class="curation">
    <nav class="curation-nav">
      <RouterLink :to="{ name: 'gallery-browse' }">浏览图库</RouterLink>
      <RouterLink
        v-if="route.name !== 'gallery'"
        :to="{ name: 'gallery' }"
      >策展台</RouterLink>
      <RouterLink
        v-if="!archive && user.isLoggedIn"
        :to="{ name: 'curation-boards' }"
      >我的看板</RouterLink>
    </nav>
    <template v-if="route.name === 'gallery'">
      <h1 class="display">
        策展台
      </h1>
      <form
        class="brief"
        @submit.prevent="search"
      >
        <label for="brief">你想找什么样的图？</label>
        <textarea
          id="brief"
          v-model="prompt"
          rows="3"
          maxlength="500"
          :placeholder="examples[0]"
        />
        <button
          class="primary"
          :disabled="!prompt.trim() || !!busy"
        >
          生成看板
        </button>
      </form>
      <div class="examples">
        <button
          v-for="example in examples"
          :key="example"
          type="button"
          @click="prompt = example"
        >
          {{ example }}
        </button>
      </div>
    </template>
    <template v-if="archive">
      <h1 class="display">
        我的看板
      </h1>
      <ul v-if="saved.length">
        <li
          v-for="item in saved"
          :key="item.id"
        >
          <RouterLink :to="{ name: 'curation-boards', params: { id: item.id } }">{{ item.prompt }}</RouterLink>
        </li>
      </ul>
      <p v-else-if="!busy && !error">
        还没有保存的看板。
      </p>
    </template>
    <p
      v-if="busy"
      role="status"
    >
      {{ busy }}
    </p>
    <p
      v-if="error"
      role="alert"
    >
      {{ error }}
    </p>
    <section
      v-if="board"
      class="board"
      aria-label="策展看板"
    >
      <h2>{{ board.prompt }}</h2>
      <p v-if="!board.id && shortfall">
        找到 {{ exactCount }} 张符合要求的图。还差 {{ shortfall }} 张。
        <button
          v-if="board.similar.length"
          type="button"
          :disabled="!!busy"
          @click="board = includeSimilar(board)"
        >
          补 {{ board.similar.length }} 张相似图
        </button>
      </p>
      <div
        :key="generationKey"
        class="tiles"
      >
        <article
          v-for="(tile, index) in board.matches"
          :key="tile.id"
          :style="{ animationDelay: `${index * 65}ms` }"
        >
          <RouterLink
            v-if="tile.imageUrl"
            :to="{ name: 'picture', params: { id: tile.id } }"
            :aria-label="tile.name"
          >
            <img
              :src="tile.imageUrl"
              :alt="tile.name"
            >
          </RouterLink>
          <div
            v-else
            class="missing"
          >
            图片已不可用
          </div>
          <div class="annotation">
            <p>{{ tile.note }}</p>
            <p v-if="tile.difference">
              相似图 · {{ tile.difference }}
            </p>
          </div>
        </article>
      </div>
      <div
        v-if="board.matches.length"
        class="actions"
      >
        <button
          v-if="!board.id"
          class="primary"
          type="button"
          :disabled="!!busy"
          @click="save"
        >
          保存看板
        </button>
        <button
          type="button"
          :disabled="variantBusy || !board.matches.some(tile => tile.imageUrl)"
          @click="generate"
        >
          生成 3 个变体
        </button>
        <button
          type="button"
          :disabled="!!busy"
          @click="download"
        >
          导出 PNG
        </button>
      </div>
      <div
        v-if="variants.length"
        class="tiles"
        aria-label="生图变体"
        aria-live="polite"
      >
        <article
          v-for="(variant, index) in variants"
          :key="index"
        >
          <img
            v-if="variant.result?.imageUrl"
            :src="variant.result.imageUrl"
            :alt="`变体 ${index + 1}`"
          >
          <p v-else>
            {{ variant.error || variant.result?.errorMsg || (variant.result ? '生成失败' : '正在生成…') }}
          </p>
        </article>
      </div>
    </section>
  </section>
</template>

<style scoped>
.curation { max-width: 1220px; margin: 0 auto; padding: 36px clamp(20px, 5vw, 72px) 80px; }
.curation-nav, .actions, .examples { display: flex; gap: 12px; flex-wrap: wrap; }
.curation-nav { justify-content: flex-end; }
.curation h1 { font-size: clamp(40px, 8vw, 84px); margin: 28px 0 20px; }
.brief { display: grid; gap: 12px; max-width: 780px; }
.brief textarea { box-sizing: border-box; width: 100%; padding: 16px; border-radius: 8px; font: inherit; color: inherit; background: transparent; border: 1px solid currentColor; resize: vertical; }
.curation button { cursor: pointer; color: inherit; background: transparent; font: inherit; border: 1px solid currentColor; border-radius: 6px; padding: 8px 12px; }
.curation button:disabled { opacity: .55; cursor: default; }
.curation button.primary { background: #d6f647; color: #171915; justify-self: start; border-color: transparent; }
.examples, .actions { margin: 18px 0; }
.board { margin-top: 40px; }
.tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.tiles article { position: relative; min-width: 0; border-radius: 8px; overflow: hidden; background: #252729; color: #fff; animation: enter 280ms both; }
.tiles img, .missing { width: 100%; aspect-ratio: 4 / 3; object-fit: contain; display: block; }
.missing { display: grid; place-items: center; }
.annotation { position: absolute; bottom: 8px; right: 8px; max-width: calc(100% - 16px); padding: 6px 8px; border-radius: 4px; background: #151719eb; pointer-events: none; }
.annotation p { margin: 0; font-size: 13px; overflow-wrap: anywhere; }
@keyframes enter { from { opacity: 0; transform: translateY(8px); } }
@media (max-width: 760px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 480px) { .tiles { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .tiles article { animation: none; } }
</style>
