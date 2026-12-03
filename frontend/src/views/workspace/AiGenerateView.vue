<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { aiApi } from '@/api/ai'
import { spaceApi, spaceUserApi } from '@/api/spaces'
import type { AiHistoryItem, AiTaskStatus, SpaceVO } from '@/api/types'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import { useUserStore } from '@/stores/user'
import {
  clearHistory,
  loadHistory,
  saveHistory,
  upsertHistory
} from '@/utils/aiHistory'

interface SizePreset {
  label: string
  width: number
  height: number
}

interface TaskParams {
  prompt: string
  width: number
  height: number
}

const MAX_PROMPT_LENGTH = 500
const POLL_INTERVAL = 3000

const SIZE_PRESETS: SizePreset[] = [
  { label: '1024×1024', width: 1024, height: 1024 },
  { label: '1024×768', width: 1024, height: 768 },
  { label: '768×1024', width: 768, height: 1024 },
  { label: '1280×720', width: 1280, height: 720 }
]

const STATUS_LABELS: Record<AiTaskStatus['status'], string> = {
  0: '待生成',
  1: '生成中',
  2: '成功',
  3: '失败',
  4: '已放弃'
}

const store = useUserStore()

const prompt = ref('')
const promptError = ref('')
const optimized = ref('')
const optimizing = ref(false)
const optimizeError = ref('')
const selectedSize = ref<SizePreset>(SIZE_PRESETS[0])

const submitting = ref(false)
const submitError = ref('')
const taskId = ref<string | null>(null)
const taskStatus = ref<AiTaskStatus | null>(null)
/** 最近一次终态结果；新任务创建/生成期间继续展示，避免结果闪烁消失。 */
const lastResult = ref<AiTaskStatus | null>(null)
const activeParams = ref<TaskParams | null>(null)
const pollError = ref('')

const history = ref<AiHistoryItem[]>(loadHistory())
const clearOpen = ref(false)

const spaces = ref<SpaceVO[]>([])
const targetsLoading = ref(false)
const selectedTargetId = ref('')
const saving = ref(false)
const discardOpen = ref(false)
const discarding = ref(false)
const saveError = ref('')

let pollTimer: ReturnType<typeof setTimeout> | null = null
/** 单调递增的任务令牌，防止迟到的创建请求覆盖后来打开的历史任务。 */
let taskToken = 0
let mounted = true

const promptLength = computed(() => prompt.value.length)
const overLimit = computed(() => promptLength.value > MAX_PROMPT_LENGTH)
const limitMessage = computed(
  () => `最多 ${MAX_PROMPT_LENGTH} 字，当前 ${promptLength.value} 字`
)
const isActive = computed(
  () =>
    taskId.value !== null &&
    taskStatus.value !== null &&
    (taskStatus.value.status === 0 || taskStatus.value.status === 1)
)
const submitDisabled = computed(() => submitting.value || isActive.value)
const displayResult = computed(() =>
  submitting.value || isActive.value ? lastResult.value : taskStatus.value
)
const showingPreviousResult = computed(
  () => (submitting.value || isActive.value) && lastResult.value !== null
)
const submitLabel = computed(() => {
  if (submitting.value) return '提交中…'
  if (isActive.value) return '生成中…'
  return '开始生成'
})

const saveButtonLabel = computed(() => {
  if (saving.value) return '保存中…'
  if (!selectedTargetId.value) return '请选择保存位置'
  if (selectedTargetId.value === 'public') return '保存到公共图库'
  return '保存到空间'
})

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function spaceTypeLabel(space: SpaceVO): string {
  return space.spaceType === 1 ? '团队' : '私有'
}

function savedLabel(status: AiTaskStatus): string {
  if (!status.pictureId) return ''
  if (status.savedSpaceName) return `已保存到「${status.savedSpaceName}」`
  if (status.savedReviewStatus === 0) return '已提交公共图库审核'
  return '已保存到公共图库'
}

/** 可保存的目标：自己拥有的空间 + 作为 editor/admin 加入的空间。 */
async function loadSpaces(): Promise<void> {
  if (targetsLoading.value) return
  targetsLoading.value = true
  try {
    const userId = store.user?.id
    const [owned, memberships] = await Promise.all([
      userId ? spaceApi.listPage({ userId, current: 1, pageSize: 20 }) : Promise.resolve(null),
      spaceUserApi.listMy().catch(() => [])
    ])
    const map = new Map<string, SpaceVO>()
    for (const space of owned?.records ?? []) map.set(space.id, space)
    for (const membership of memberships) {
      const space = membership.space
      if (!space) continue
      if (membership.spaceRole !== 'admin' && membership.spaceRole !== 'editor') continue
      map.set(space.id, space)
    }
    spaces.value = [...map.values()]
    if (
      selectedTargetId.value !== 'public' &&
      !spaces.value.some((space) => space.id === selectedTargetId.value)
    ) {
      selectedTargetId.value = 'public'
    }
  } catch {
    spaces.value = []
  } finally {
    targetsLoading.value = false
  }
}

function patchStatus(taskId: string, patch: Partial<AiTaskStatus>): void {
  const apply = (status: AiTaskStatus | null): AiTaskStatus | null =>
    status && status.taskId === taskId ? { ...status, ...patch } : status
  taskStatus.value = apply(taskStatus.value)
  lastResult.value = apply(lastResult.value)
}

function patchHistory(taskId: string, patch: Partial<AiHistoryItem>): void {
  const existing = history.value.find((item) => item.taskId === taskId)
  if (!existing) return
  history.value = upsertHistory(history.value, { ...existing, ...patch })
  saveHistory(history.value)
}

async function saveResult(): Promise<void> {
  const result = displayResult.value
  if (!result || result.status !== 2 || result.pictureId || saving.value) return
  if (!selectedTargetId.value) return
  saving.value = true
  saveError.value = ''
  try {
    const space =
      selectedTargetId.value === 'public'
        ? undefined
        : spaces.value.find((item) => item.id === selectedTargetId.value)
    const picture = await aiApi.save(result.taskId, space?.id)
    const patch: Partial<AiTaskStatus> = {
      imageUrl: picture.url,
      pictureId: picture.id,
      savedSpaceId: picture.spaceId,
      savedSpaceName: space?.spaceName,
      savedReviewStatus: picture.reviewStatus
    }
    patchStatus(result.taskId, patch)
    patchHistory(result.taskId, patch)
  } catch (cause) {
    saveError.value = toMessage(cause, '保存失败，请稍后重试')
  } finally {
    saving.value = false
  }
}

function askDiscard(): void {
  if (saving.value || discarding.value) return
  discardOpen.value = true
}

async function confirmDiscard(): Promise<void> {
  const result = displayResult.value
  if (!result || result.pictureId || discarding.value) return
  discarding.value = true
  saveError.value = ''
  try {
    await aiApi.discard(result.taskId)
    const patch: Partial<AiTaskStatus> = {
      status: 4,
      imageUrl: undefined,
      pictureId: undefined,
      savedSpaceId: undefined,
      savedSpaceName: undefined,
      savedReviewStatus: undefined
    }
    patchStatus(result.taskId, patch)
    patchHistory(result.taskId, patch)
    discardOpen.value = false
  } catch (cause) {
    saveError.value = toMessage(cause, '放弃失败，请稍后重试')
  } finally {
    discarding.value = false
  }
}

function validatePrompt(value = prompt.value): boolean {
  promptError.value = ''
  if (!value.trim()) {
    promptError.value = '请输入 Prompt 描述'
    return false
  }
  if (value.length > MAX_PROMPT_LENGTH) {
    promptError.value = `Prompt 最多 ${MAX_PROMPT_LENGTH} 字，当前 ${value.length} 字`
    return false
  }
  return true
}

function currentParams(): TaskParams {
  return {
    prompt: prompt.value.trim(),
    width: selectedSize.value.width,
    height: selectedSize.value.height
  }
}

async function optimize(): Promise<void> {
  if (optimizing.value || !validatePrompt()) return
  optimizing.value = true
  optimizeError.value = ''
  optimized.value = ''
  try {
    const result = await aiApi.optimize(prompt.value.trim())
    if (!mounted) return
    optimized.value = result.optimizedPrompt
  } catch (cause) {
    if (!mounted) return
    optimizeError.value = toMessage(cause, 'Prompt 优化失败，请稍后重试')
  } finally {
    optimizing.value = false
  }
}

function useOptimized(): void {
  if (!optimized.value) return
  prompt.value = optimized.value
  promptError.value = ''
  optimized.value = ''
}

function stopPoll(): void {
  if (pollTimer !== null) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

function schedulePoll(): void {
  stopPoll()
  pollTimer = setTimeout(() => {
    pollTimer = null
    void pollTask()
  }, POLL_INTERVAL)
}

/** 任务参数与状态写入本地历史；同 taskId 的记录更新而不重复。 */
function saveToHistory(status: AiTaskStatus): void {
  if (!taskId.value || !activeParams.value) return
  const existing = history.value.find((item) => item.taskId === taskId.value)
  const item: AiHistoryItem = {
    ...existing,
    taskId: taskId.value,
    prompt: activeParams.value.prompt,
    width: activeParams.value.width,
    height: activeParams.value.height,
    status: status.status,
    createTime: existing?.createTime ?? new Date().toISOString(),
    imageUrl: status.imageUrl,
    pictureId: status.pictureId,
    errorMsg: status.errorMsg,
    savedSpaceId: status.savedSpaceId,
    savedSpaceName: status.savedSpaceName,
    savedReviewStatus: status.savedReviewStatus
  }
  history.value = upsertHistory(history.value, item)
  saveHistory(history.value)
}

async function pollTask(): Promise<void> {
  const id = taskId.value
  const token = taskToken
  if (!id || !mounted) return
  try {
    const status = await aiApi.getTask(id)
    if (!mounted || token !== taskToken || taskId.value !== id) return
    pollError.value = ''
    taskStatus.value = status
    if (status.status === 2 || status.status === 3) {
      lastResult.value = status
      saveToHistory(status)
      return
    }
    schedulePoll()
  } catch (cause) {
    if (!mounted || token !== taskToken || taskId.value !== id) return
    pollError.value = toMessage(cause, '任务状态查询失败，正在重试')
    schedulePoll()
  }
}

async function submit(next?: TaskParams): Promise<void> {
  if (submitting.value || isActive.value) return
  const params = next ?? currentParams()
  if (!validatePrompt(params.prompt)) return

  stopPoll()
  const token = (taskToken += 1)
  submitting.value = true
  submitError.value = ''
  pollError.value = ''
  saveError.value = ''
  discardOpen.value = false
  selectedTargetId.value = ''
  try {
    const id = await aiApi.generate(params)
    if (!mounted || token !== taskToken) return
    taskId.value = id
    activeParams.value = params
    taskStatus.value = { taskId: id, status: 1 }
    saveToHistory(taskStatus.value)
    schedulePoll()
  } catch (cause) {
    if (!mounted || token !== taskToken) return
    submitError.value = toMessage(cause, '任务创建失败，请稍后重试')
  } finally {
    if (token === taskToken) submitting.value = false
  }
}

function retry(): void {
  void submit(activeParams.value ?? undefined)
}

function generateAgain(): void {
  void submit(activeParams.value ?? undefined)
}

function reopenHistory(item: AiHistoryItem): void {
  stopPoll()
  taskToken += 1
  submitting.value = false
  submitError.value = ''
  pollError.value = ''
  promptError.value = ''
  optimizeError.value = ''
  optimized.value = ''
  prompt.value = item.prompt
  selectedSize.value =
    SIZE_PRESETS.find(
      (preset) => preset.width === item.width && preset.height === item.height
    ) ?? { label: `${item.width}×${item.height}`, width: item.width, height: item.height }
  taskId.value = item.taskId
  activeParams.value = { prompt: item.prompt, width: item.width, height: item.height }
  taskStatus.value = {
    taskId: item.taskId,
    status: item.status,
    imageUrl: item.imageUrl,
    pictureId: item.pictureId,
    errorMsg: item.errorMsg,
    savedSpaceId: item.savedSpaceId,
    savedSpaceName: item.savedSpaceName,
    savedReviewStatus: item.savedReviewStatus
  }
  saveError.value = ''
  discardOpen.value = false
  lastResult.value = item.status === 2 || item.status === 3 ? taskStatus.value : null
  if (item.status === 0 || item.status === 1) schedulePoll()
}

function statusLabel(status: AiTaskStatus['status']): string {
  return STATUS_LABELS[status]
}

function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function confirmClear(): void {
  clearHistory()
  history.value = []
  clearOpen.value = false
}

onMounted(() => {
  void loadSpaces()
})

watch(
  () => store.user?.id,
  (id, previous) => {
    if (id && id !== previous) void loadSpaces()
  }
)

onBeforeUnmount(() => {
  mounted = false
  stopPoll()
})
</script>

<template>
  <section class="ai">
    <header class="ai__head">
      <p class="eyebrow">
        WORKSPACE / AI
      </p>
      <h1 class="ai__title display">
        AI 生图
      </h1>
      <p class="ai__lead">
        用一句描述生成视觉素材，生成后可选择保存到公共图库或空间，也可以放弃。
      </p>
    </header>

    <div class="ai__grid">
      <form
        class="ai__panel ai__form"
        data-test="generator-form"
        @submit.prevent="submit()"
      >
        <div class="ai__field">
          <label
            class="ai__label"
            for="ai-prompt"
          >画面描述</label>
          <textarea
            id="ai-prompt"
            v-model="prompt"
            class="ai__textarea"
            data-test="ai-prompt"
            rows="6"
            placeholder="例如：黄昏天台上的霓虹招牌，暖橙与青柠对比，电影感光线。"
          />
          <div class="ai__meta">
            <span
              class="ai__count"
              data-test="prompt-count"
            >{{ promptLength }} / {{ MAX_PROMPT_LENGTH }}</span>
            <span
              v-if="overLimit"
              class="ai__error"
              data-test="prompt-limit"
              role="alert"
            >{{ limitMessage }}</span>
          </div>
          <p
            v-if="promptError"
            class="ai__error"
            data-test="form-error"
            role="alert"
          >
            {{ promptError }}
          </p>
        </div>

        <div class="ai__optimize">
          <button
            type="button"
            class="ai__ghost"
            data-test="optimize"
            :disabled="optimizing"
            @click="optimize"
          >
            {{ optimizing ? '优化中…' : '优化描述' }}
          </button>
          <p
            v-if="optimizeError"
            class="ai__error"
            data-test="optimize-error"
            role="alert"
          >
            {{ optimizeError }}
          </p>
        </div>

        <div
          v-if="optimized"
          class="ai__optimized"
          data-test="optimized-prompt"
        >
          <p class="ai__optimized-label">
            优化结果
          </p>
          <p class="ai__optimized-text">
            {{ optimized }}
          </p>
          <button
            type="button"
            class="ai__ghost"
            data-test="use-optimized"
            @click="useOptimized"
          >
            采用
          </button>
        </div>

        <fieldset class="ai__sizes">
          <legend class="ai__label">
            输出尺寸
          </legend>
          <div class="ai__size-options">
            <button
              v-for="preset in SIZE_PRESETS"
              :key="preset.label"
              type="button"
              class="ai__size"
              :class="{
                'ai__size--active':
                  preset.width === selectedSize.width && preset.height === selectedSize.height
              }"
              :aria-pressed="
                preset.width === selectedSize.width && preset.height === selectedSize.height
              "
              :data-test="`size-${preset.width}x${preset.height}`"
              @click="selectedSize = preset"
            >
              {{ preset.label }}
            </button>
          </div>
        </fieldset>

        <p
          v-if="submitError"
          class="ai__error"
          data-test="submit-error"
          role="alert"
        >
          {{ submitError }}
        </p>

        <button
          type="button"
          class="ai__primary"
          data-test="generate"
          :disabled="submitDisabled"
          @click="submit()"
        >
          {{ submitLabel }}
        </button>
        <p class="ai__hint">
          生成完成后可自由选择保存位置。
        </p>
      </form>

      <section
        class="ai__panel ai__result"
        data-test="result"
        aria-live="polite"
      >
        <h2 class="ai__panel-title">
          生成结果
        </h2>

        <p
          v-if="!taskId && !submitting"
          class="ai__placeholder"
          data-test="result-empty"
        >
          提交描述后，生成结果会显示在这里。
        </p>
        <template v-else>
          <p
            v-if="submitting"
            class="ai__placeholder"
            data-test="result-submitting"
          >
            正在提交任务…
          </p>
          <div
            v-else-if="isActive"
            class="ai__generating"
            data-test="generating"
          >
            <span class="ai__spinner" />
            <p>正在生成，请稍候。离开页面会停止查询任务状态。</p>
          </div>

          <template v-if="displayResult">
            <p
              v-if="showingPreviousResult"
              class="ai__previous"
              data-test="previous-result"
            >
              上一次生成结果
            </p>
            <div
              v-if="displayResult.status === 2"
              class="ai__success"
              data-test="result-success"
            >
              <img
                v-if="displayResult.imageUrl"
                class="ai__image"
                data-test="result-image"
                :src="displayResult.imageUrl"
                :alt="activeParams?.prompt ?? 'AI 生成图片'"
              >
              <template v-if="displayResult.pictureId">
                <p
                  class="ai__success-copy"
                  data-test="result-saved"
                >
                  {{ savedLabel(displayResult) }}
                </p>
                <RouterLink
                  class="ai__link"
                  data-test="picture-link"
                  :to="`/p/${displayResult.pictureId}`"
                >
                  查看图片详情
                </RouterLink>
              </template>

              <div
                v-else
                class="ai__save"
                data-test="save-panel"
              >
                <p class="ai__save-title">
                  生成完成，选择保存位置
                </p>
                <p class="ai__note">
                  选择后点击下方按钮才会入库；不选择不会进入任何图库。
                </p>
                <select
                  v-model="selectedTargetId"
                  class="ai__select"
                  data-test="save-target"
                  :disabled="saving || targetsLoading"
                >
                  <option
                    value=""
                    disabled
                  >
                    请选择保存位置
                  </option>
                  <option value="public">
                    公共图库
                  </option>
                  <option
                    v-for="space in spaces"
                    :key="space.id"
                    :value="space.id"
                  >
                    {{ spaceTypeLabel(space) }} · {{ space.spaceName }}
                  </option>
                </select>
                <p
                  v-if="targetsLoading"
                  class="ai__note"
                >
                  空间加载中…
                </p>
                <p
                  v-else-if="!spaces.length"
                  class="ai__note"
                  data-test="no-spaces"
                >
                  暂无可保存的空间，仍可存入公共图库。
                </p>
                <p
                  v-if="selectedTargetId === 'public'"
                  class="ai__note"
                >
                  公共图库中的图片可能需要管理员审核。
                </p>
                <p
                  v-if="saveError"
                  class="ai__error"
                  data-test="save-error"
                  role="alert"
                >
                  {{ saveError }}
                </p>
                <div class="ai__save-actions">
                  <button
                    type="button"
                    class="ai__primary"
                    data-test="save-result"
                    :disabled="saving || discarding || !selectedTargetId"
                    @click="saveResult"
                  >
                    {{ saveButtonLabel }}
                  </button>
                  <button
                    type="button"
                    class="ai__ghost"
                    data-test="discard-result"
                    :disabled="saving || discarding"
                    @click="askDiscard"
                  >
                    放弃保存
                  </button>
                </div>
              </div>

              <button
                type="button"
                class="ai__ghost"
                data-test="generate-again"
                :disabled="submitting || isActive"
                @click="generateAgain"
              >
                再次生成
              </button>
            </div>
            <div
              v-else-if="displayResult.status === 4"
              class="ai__discarded"
              data-test="result-discarded"
            >
              <p class="ai__success-copy">
                已放弃保存
              </p>
              <p class="ai__note">
                这张生成图不会进入任何图库。
              </p>
              <button
                type="button"
                class="ai__ghost"
                data-test="generate-again"
                :disabled="submitting || isActive"
                @click="generateAgain"
              >
                再次生成
              </button>
            </div>
            <div
              v-else-if="displayResult.status === 3"
              class="ai__failure"
              data-test="result-error"
              role="alert"
            >
              <p class="ai__failure-title">
                生成失败
              </p>
              <p class="ai__error">
                {{ displayResult.errorMsg || '生成失败，请稍后重试' }}
              </p>
              <button
                type="button"
                class="ai__primary"
                data-test="retry"
                :disabled="submitting || isActive"
                @click="retry"
              >
                重试
              </button>
            </div>
          </template>
        </template>
        <p
          v-if="pollError"
          class="ai__error"
          data-test="poll-error"
        >
          {{ pollError }}
        </p>
      </section>
    </div>

    <section class="ai__history">
      <header class="ai__history-head">
        <h2 class="ai__panel-title">
          最近任务
        </h2>
        <button
          v-if="history.length"
          type="button"
          class="ai__ghost"
          data-test="clear-history"
          @click="clearOpen = true"
        >
          清除历史
        </button>
      </header>

      <p
        v-if="!history.length"
        class="ai__placeholder"
        data-test="history-empty"
      >
        还没有生成记录，提交第一个任务后会保存在这里。
      </p>
      <ul
        v-else
        class="ai__history-list"
        data-test="history"
      >
        <li
          v-for="item in history"
          :key="item.taskId"
          class="ai__history-entry"
        >
          <button
            type="button"
            class="ai__history-item"
            data-test="history-item"
            @click="reopenHistory(item)"
          >
            <span class="ai__history-prompt">{{ item.prompt }}</span>
            <span class="ai__history-meta">
              {{ item.width }}×{{ item.height }} · {{ statusLabel(item.status) }}
            </span>
            <span class="ai__history-time">{{ formatTime(item.createTime) }}</span>
          </button>
        </li>
      </ul>
    </section>

    <ConfirmDialog
      :open="clearOpen"
      title="清除历史"
      content="只会删除本地任务记录，不影响已生成的任务与图片。"
      confirm-text="清除"
      @confirm="confirmClear"
      @cancel="clearOpen = false"
    />

    <ConfirmDialog
      :open="discardOpen"
      title="放弃保存"
      content="放弃后这张生成图会从临时存储中删除，且无法恢复。"
      confirm-text="放弃"
      @confirm="confirmDiscard"
      @cancel="discardOpen = false"
    />
  </section>
</template>

<style scoped lang="scss">
.ai {
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
}

.ai__head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 640px;
}

.ai__title {
  font-size: clamp(40px, 6vw, 72px);
}

.ai__lead {
  max-width: 52ch;
  font-size: 14px;
  line-height: 1.7;
  color: var(--haze);
}

.ai__grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.ai__panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 24px;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.ai__form {
  min-width: 0;
}

.ai__panel-title {
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--bone);
}

.ai__field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ai__label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--haze);
}

.ai__textarea {
  width: 100%;
  padding: 14px 16px;
  font-family: var(--font-body);
  font-size: 14px;
  line-height: 1.7;
  color: var(--bone);
  resize: vertical;
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 8px;
  transition: border-color 0.2s ease;
}

.ai__textarea:focus {
  border-color: var(--volt);
  outline: none;
}

.ai__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.ai__count {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--haze);
}

.ai__error {
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.5;
  letter-spacing: 0.04em;
  color: var(--dusk);
}

.ai__optimize {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.ai__ghost,
.ai__primary,
.ai__size {
  padding: 10px 18px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  border-radius: var(--radius-pill);
  transition:
    color 0.2s ease,
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.ai__ghost {
  color: var(--haze);
  background: transparent;
  border: 1px solid var(--ash);
}

.ai__ghost:hover:not(:disabled) {
  color: var(--bone);
  border-color: var(--haze);
}

.ai__ghost:disabled,
.ai__primary:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.ai__primary {
  color: var(--night);
  background: var(--volt);
  border: 1px solid var(--volt);
}

.ai__primary:hover:not(:disabled) {
  background: color-mix(in srgb, var(--volt) 82%, var(--bone));
  border-color: color-mix(in srgb, var(--volt) 82%, var(--bone));
}

.ai__optimized {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  background: var(--night);
  border: 1px solid color-mix(in srgb, var(--volt) 30%, transparent);
  border-radius: 8px;
}

.ai__optimized-label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--volt);
}

.ai__optimized-text {
  font-size: 14px;
  line-height: 1.7;
  color: var(--bone);
}

.ai__optimized .ai__ghost {
  align-self: flex-start;
}

.ai__sizes {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0;
  margin: 0;
  border: 0;
}

.ai__size-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.ai__size {
  padding: 10px 12px;
  color: var(--haze);
  background: var(--night);
  border: 1px solid var(--ash);
}

.ai__size:hover {
  color: var(--bone);
  border-color: var(--haze);
}

.ai__size--active {
  color: var(--volt);
  border-color: color-mix(in srgb, var(--volt) 55%, transparent);
}

.ai__hint {
  font-size: 12px;
  line-height: 1.6;
  color: var(--haze);
}

.ai__result {
  min-height: 280px;
}

.ai__placeholder {
  padding: 24px;
  font-size: 14px;
  line-height: 1.7;
  color: var(--haze);
  text-align: center;
  border: 1px dashed var(--ash);
  border-radius: 8px;
}

.ai__generating {
  display: flex;
  flex-direction: column;
  gap: 14px;
  align-items: center;
  padding: 40px 20px;
  font-size: 14px;
  line-height: 1.7;
  color: var(--haze);
  text-align: center;
}

.ai__spinner {
  width: 34px;
  height: 34px;
  border: 2px solid var(--ash);
  border-top-color: var(--volt);
  border-radius: 50%;
  animation: ai-spin 0.9s linear infinite;
}

@keyframes ai-spin {
  to {
    transform: rotate(360deg);
  }
}

.ai__previous {
  padding-top: 4px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--haze);
}

.ai__success,
.ai__failure {
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: flex-start;
}

.ai__image {
  width: 100%;
  max-height: 420px;
  object-fit: cover;
  border: 1px solid var(--ash);
  border-radius: 8px;
}

.ai__success-copy {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  color: var(--volt);
}

.ai__link {
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--dusk);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.ai__link:hover {
  color: var(--ember);
}

.ai__note {
  font-size: 13px;
  line-height: 1.6;
  color: var(--haze);
}

.ai__save {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  padding: 16px;
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 8px;
}

.ai__save-title {
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: var(--bone);
}

.ai__select {
  width: 100%;
  padding: 10px 12px;
  font-family: var(--font-body);
  font-size: 13px;
  color: var(--bone);
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: 6px;
}

.ai__select:focus-visible {
  border-color: var(--volt);
  outline: none;
}

.ai__save-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.ai__discarded {
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: flex-start;
}

.ai__failure-title {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--dusk);
}

.ai__history {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 24px;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.ai__history-head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.ai__history-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.ai__history-entry {
  min-width: 0;
}

.ai__history-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 14px;
  align-items: center;
  width: 100%;
  padding: 12px 14px;
  text-align: left;
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 8px;
  transition: border-color 0.2s ease;
}

.ai__history-item:hover {
  border-color: var(--haze);
}

.ai__history-prompt {
  overflow: hidden;
  font-size: 13px;
  color: var(--bone);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai__history-meta,
.ai__history-time {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--haze);
  white-space: nowrap;
}

@media (max-width: 980px) {
  .ai__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 560px) {
  .ai__panel,
  .ai__history {
    padding: 18px;
  }

  .ai__history-item {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
  }
}
</style>
