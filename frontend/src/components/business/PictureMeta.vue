<script setup lang="ts">
import { computed } from 'vue'
import type { PictureVO } from '@/api/types'

const props = defineProps<{ picture: PictureVO }>()

interface MetaRow {
  label: string
  value: string
  swatch?: string
}

interface AnalysisEntry {
  label: string
  value: string
}

const AI_LABELS: Record<string, string> = {
  scene: '场景',
  palette: '配色',
  style: '风格',
  description: '描述',
  tags: '标签'
}

const rows = computed<MetaRow[]>(() => {
  const picture = props.picture
  const result: MetaRow[] = []

  if (picture.category) result.push({ label: '分类', value: picture.category })
  if (picture.picWidth && picture.picHeight) {
    result.push({ label: '尺寸', value: `${picture.picWidth} × ${picture.picHeight} px` })
  }
  if (picture.picSize) result.push({ label: '体积', value: formatFileSize(picture.picSize) })
  if (picture.picFormat) result.push({ label: '格式', value: picture.picFormat.toUpperCase() })
  if (picture.dominantColor || picture.dominantColorHex) {
    result.push({
      label: '主色',
      value: [picture.dominantColor, picture.dominantColorHex].filter(Boolean).join(' · '),
      swatch: picture.dominantColorHex
    })
  }

  const uploader = picture.user?.userName || picture.user?.userAccount || picture.userId
  if (uploader) result.push({ label: '上传者', value: uploader })
  if (picture.createTime) result.push({ label: '上传时间', value: formatTime(picture.createTime) })

  return result
})

const ocr = computed<{ text: string; confidence: string } | null>(() => {
  const raw = props.picture.ocrResult
  if (!raw) return null
  const parsed = parseRecord(raw)
  const text = typeof parsed?.text === 'string' ? parsed.text : raw
  const confidence =
    typeof parsed?.confidence === 'number' ? `置信度 ${parsed.confidence}%` : ''
  return { text, confidence }
})

const aiEntries = computed<AnalysisEntry[]>(() => {
  const raw = props.picture.aiAnalysis
  if (!raw) return []
  const parsed = parseRecord(raw)
  if (!parsed) return [{ label: '分析', value: raw }]

  const entries = Object.entries(AI_LABELS).flatMap<AnalysisEntry>(([key, label]) => {
    const value = parsed[key]
    if (typeof value === 'string' && value) return [{ label, value }]
    if (Array.isArray(value)) {
      const values = value.filter((item): item is string => typeof item === 'string')
      if (values.length) return [{ label, value: values.join(' / ') }]
    }
    return []
  })

  return entries.length ? entries : [{ label: '分析', value: raw }]
})

function parseRecord(value: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(value)
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}

function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })
}
</script>

<template>
  <section
    class="picture-meta"
    aria-label="图片元数据"
  >
    <dl
      v-if="rows.length"
      class="picture-meta__list"
    >
      <div
        v-for="row in rows"
        :key="row.label"
        class="picture-meta__row"
      >
        <dt class="picture-meta__label">
          {{ row.label }}
        </dt>
        <dd class="picture-meta__value">
          <span
            v-if="row.swatch"
            class="picture-meta__swatch"
            :style="{ backgroundColor: row.swatch }"
            aria-hidden="true"
          />
          {{ row.value }}
        </dd>
      </div>
    </dl>

    <div
      v-if="picture.tags?.length"
      class="picture-meta__tags"
    >
      <span class="picture-meta__label">标签</span>
      <ul class="picture-meta__tag-list">
        <li
          v-for="tag in picture.tags"
          :key="tag"
          class="picture-meta__tag"
        >
          #{{ tag }}
        </li>
      </ul>
    </div>

    <details
      v-if="ocr"
      class="picture-meta__analysis"
      data-test="ocr"
    >
      <summary class="picture-meta__summary">
        OCR 文字识别
      </summary>
      <p class="picture-meta__analysis-text">
        {{ ocr.text }}
      </p>
      <p
        v-if="ocr.confidence"
        class="picture-meta__analysis-note"
      >
        {{ ocr.confidence }}
      </p>
    </details>

    <details
      v-if="aiEntries.length"
      class="picture-meta__analysis"
      data-test="ai"
    >
      <summary class="picture-meta__summary">
        AI 分析
      </summary>
      <dl class="picture-meta__analysis-list">
        <div
          v-for="entry in aiEntries"
          :key="entry.label"
          class="picture-meta__row"
        >
          <dt class="picture-meta__label">
            {{ entry.label }}
          </dt>
          <dd class="picture-meta__value">
            {{ entry.value }}
          </dd>
        </div>
      </dl>
    </details>
  </section>
</template>

<style scoped lang="scss">
.picture-meta {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding-top: 20px;
  border-top: 1px solid var(--ash);
}

.picture-meta__list,
.picture-meta__analysis-list {
  display: flex;
  flex-direction: column;
  margin: 0;
}

.picture-meta__row {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  gap: 16px;
  padding: 10px 0;
  border-bottom: 1px solid color-mix(in srgb, var(--ash) 60%, transparent);
}

.picture-meta__row:last-child {
  border-bottom: none;
}

.picture-meta__label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--haze);
}

.picture-meta__value {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--bone);
  overflow-wrap: anywhere;
}

.picture-meta__swatch {
  width: 12px;
  height: 12px;
  border: 1px solid var(--ash);
  border-radius: 50%;
}

.picture-meta__tags {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.picture-meta__tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.picture-meta__tag {
  padding: 4px 10px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--haze);
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.picture-meta__analysis {
  padding: 14px 16px;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
}

.picture-meta__summary {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--dusk);
  cursor: pointer;
}

.picture-meta__analysis-text {
  margin-top: 12px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--bone);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.picture-meta__analysis-note {
  margin-top: 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--haze);
}

.picture-meta__analysis-list {
  margin-top: 8px;
}
</style>
