<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { listPictureTargets } from '@/utils/pictureTargets'
import { transferApi } from '@/api/transfers'
import type { PictureTransferVO, PictureVO } from '@/api/types'
import { useUserStore } from '@/stores/user'

interface TransferTarget {
  id: string
  spaceName: string
  isPublic?: boolean
  spaceType?: number
}

const PUBLIC_TARGET: TransferTarget = { id: 'public', spaceName: '公共图库', isPublic: true }

const props = defineProps<{ open: boolean; picture: PictureVO }>()
const emit = defineEmits<{ close: []; submitted: [transferId: string, record?: PictureTransferVO] }>()

const store = useUserStore()

const targets = ref<TransferTarget[]>([])
const searchText = ref('')
const selectedId = ref('')
const loading = ref(false)
const loadError = ref('')
const submitting = ref(false)
const submitError = ref('')
const submittedId = ref('')
const submittedRecord = ref<PictureTransferVO>()
const ownPrivatePicture = ref(false)

const filteredTargets = computed(() => {
  const keyword = searchText.value.trim().toLowerCase()
  if (!keyword) return targets.value
  return targets.value.filter((target) => target.spaceName.toLowerCase().includes(keyword))
})

const selectedTarget = computed(() => filteredTargets.value.find((target) => target.id === selectedId.value))
const directMove = computed(() => ownPrivatePicture.value && selectedTarget.value?.spaceType === 1)

function toMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback
}

function resetState(): void {
  targets.value = []
  searchText.value = ''
  selectedId.value = ''
  loading.value = false
  loadError.value = ''
  submitting.value = false
  submitError.value = ''
  submittedId.value = ''
  submittedRecord.value = undefined
  ownPrivatePicture.value = false
}

async function loadTargets(): Promise<void> {
  loading.value = true
  loadError.value = ''
  const sourceSpaceId = props.picture.spaceId
  try {
    const userId = store.user?.id
    const spaces = userId ? await listPictureTargets(userId) : []
    ownPrivatePicture.value = props.picture.userId === userId
      && spaces.some((space) => space.id === sourceSpaceId && space.spaceType === 0)
    const candidates: TransferTarget[] = spaces.filter((space) => space.id !== sourceSpaceId)
    if (sourceSpaceId) candidates.unshift(PUBLIC_TARGET)
    targets.value = candidates
    selectedId.value = candidates[0]?.id ?? ''
  } catch (cause) {
    loadError.value = toMessage(cause, '可流转目标加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

function close(): void {
  if (submitting.value) return
  emit('close')
}

async function submit(): Promise<void> {
  const target = selectedTarget.value
  if (!target || submitting.value || submittedId.value) return
  submitting.value = true
  submitError.value = ''
  try {
    const transferId = await transferApi.add({
      pictureId: props.picture.id,
      // 公共图库用缺省 targetSpaceId 表达，不能传 'public'。
      targetSpaceId: target.isPublic ? undefined : target.id,
      transferType: 'MOVE'
    })
    submittedId.value = transferId
    // 申请已经创建。即使回查失败，也不能提示用户重复提交。
    submittedRecord.value = await transferApi.getVO(transferId).catch(() => undefined)
    emit('submitted', transferId, submittedRecord.value)
  } catch (cause) {
    submitError.value = toMessage(cause, '流转申请提交失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    resetState()
    void loadTargets()
  },
  { immediate: true }
)
</script>

<template>
  <div
    v-if="open"
    class="transfer-dialog"
    data-test="transfer-dialog"
  >
    <div
      class="transfer-dialog__overlay"
      @click="close"
    />
    <form
      class="transfer-dialog__panel"
      data-test="transfer-form"
      role="dialog"
      aria-modal="true"
      aria-label="发起流转"
      @submit.prevent="submit"
    >
      <header class="transfer-dialog__head">
        <div>
          <p class="eyebrow">
            TRANSFER / {{ picture.id }}
          </p>
          <h2 class="transfer-dialog__title">
            发起流转
          </h2>
        </div>
        <button
          type="button"
          class="transfer-dialog__close"
          data-test="transfer-close"
          aria-label="关闭流转弹窗"
          :disabled="submitting"
          @click="close"
        >
          ×
        </button>
      </header>

      <p
        v-if="!submittedId && selectedTarget"
        class="transfer-dialog__hint"
      >
        <template v-if="directMove">
          「{{ picture.name }}」将立即移入「{{ selectedTarget.spaceName }}」，个人空间不再保留此图。
        </template>
        <template v-else>
          「{{ picture.name }}」将在管理员审核通过后移入「{{ selectedTarget.spaceName }}」。
        </template>
      </p>

      <label class="transfer-dialog__field">
        <span>搜索目标空间</span>
        <input
          v-model="searchText"
          data-test="transfer-search"
          type="search"
          placeholder="按空间名称搜索"
          :disabled="submitting || Boolean(submittedId)"
        >
      </label>

      <p
        v-if="loadError"
        class="transfer-dialog__error"
        role="alert"
      >
        {{ loadError }}
      </p>

      <p
        v-else-if="loading"
        class="transfer-dialog__hint"
        data-test="transfer-targets-loading"
      >
        正在加载可流转空间…
      </p>

      <p
        v-else-if="!filteredTargets.length"
        class="transfer-dialog__hint"
        data-test="transfer-targets-empty"
      >
        没有匹配的可流转空间
      </p>

      <div
        v-else
        class="transfer-dialog__targets"
        role="listbox"
        aria-label="目标空间"
      >
        <button
          v-for="target in filteredTargets"
          :key="target.id"
          type="button"
          role="option"
          class="transfer-dialog__target"
          :class="{ 'transfer-dialog__target--active': selectedId === target.id }"
          :aria-selected="selectedId === target.id"
          :data-test="`transfer-target-${target.id}`"
          :disabled="submitting || Boolean(submittedId)"
          @click="selectedId = target.id"
        >
          <span class="transfer-dialog__target-name">{{ target.spaceName }}</span>
          <span class="transfer-dialog__target-id">{{ target.isPublic ? 'PUBLIC' : target.id }}</span>
        </button>
      </div>

      <p
        v-if="submitError"
        class="transfer-dialog__error"
        role="alert"
        data-test="transfer-error"
      >
        {{ submitError }}
      </p>

      <p
        v-if="submittedId"
        class="transfer-dialog__success"
        role="status"
        data-test="transfer-dialog-success"
      >
        <template v-if="submittedRecord?.status === 1">
          已移动到「{{ selectedTarget?.spaceName }}」
        </template>
        <template v-else-if="submittedRecord?.reviewStatus === 0">
          流转申请已提交，待审核
        </template>
        <template v-else>
          已提交，请在图片详情查看流转状态
        </template>
        · 记录 ID：{{ submittedId }}
      </p>

      <footer class="transfer-dialog__actions">
        <button
          type="button"
          class="transfer-dialog__button"
          data-test="transfer-cancel"
          :disabled="submitting"
          @click="close"
        >
          {{ submittedId ? '完成' : '取消' }}
        </button>
        <button
          v-if="!submittedId"
          type="submit"
          class="transfer-dialog__button transfer-dialog__button--primary"
          data-test="transfer-submit"
          :disabled="submitting || !selectedTarget || Boolean(submittedId)"
        >
          {{ submitting ? '提交中…' : directMove ? '确认移动' : '提交申请' }}
        </button>
      </footer>
    </form>
  </div>
</template>

<style scoped lang="scss">
.transfer-dialog {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  padding: 24px;
}

.transfer-dialog__overlay {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--night) 72%, transparent);
}

.transfer-dialog__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: min(520px, 100%);
  max-height: min(760px, 92vh);
  padding: 28px;
  overflow-y: auto;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
  box-shadow: 0 24px 64px color-mix(in srgb, var(--night) 80%, transparent);
}

.transfer-dialog__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.transfer-dialog__title {
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 700;
  color: var(--bone);
}

.transfer-dialog__close {
  width: 32px;
  height: 32px;
  font-size: 22px;
  line-height: 1;
  color: var(--haze);
  background: transparent;
  border: 0;
}

.transfer-dialog__hint {
  font-size: 13px;
  line-height: 1.6;
  color: var(--haze);
  overflow-wrap: anywhere;
}

.transfer-dialog__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--dusk);
}

.transfer-dialog__field input {
  padding: 10px 12px;
  font-family: var(--font-body);
  font-size: 13px;
  letter-spacing: normal;
  text-transform: none;
  color: var(--bone);
  background: var(--night);
  border: 1px solid var(--ash);
  border-radius: 6px;
}

.transfer-dialog__field input:focus-visible {
  border-color: var(--volt);
  outline: none;
}

.transfer-dialog__targets {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 280px;
  overflow-y: auto;
}

.transfer-dialog__target {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  text-align: left;
  color: var(--bone);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: 8px;
}

.transfer-dialog__target:hover:not(:disabled) {
  border-color: var(--dusk);
}

.transfer-dialog__target--active {
  border-color: var(--volt);
  background: color-mix(in srgb, var(--volt) 10%, transparent);
}

.transfer-dialog__target-name {
  font-size: 13px;
}

.transfer-dialog__target-id {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.1em;
  color: var(--dusk);
}

.transfer-dialog__error {
  padding: 10px 12px;
  font-size: 13px;
  color: var(--bone);
  background: color-mix(in srgb, var(--rust) 22%, transparent);
  border: 1px solid color-mix(in srgb, var(--rust) 55%, transparent);
  border-radius: 6px;
}

.transfer-dialog__success {
  padding: 10px 12px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.06em;
  color: var(--volt);
  background: color-mix(in srgb, var(--volt) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--volt) 40%, transparent);
  border-radius: 6px;
}

.transfer-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 6px;
}

.transfer-dialog__button {
  padding: 10px 18px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--bone);
  background: transparent;
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.transfer-dialog__button--primary {
  color: var(--night);
  background: var(--volt);
  border-color: var(--volt);
}

.transfer-dialog__button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
</style>
