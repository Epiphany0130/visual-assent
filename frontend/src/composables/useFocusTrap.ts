import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'

/** 弹窗内可聚焦元素：与浏览器默认 Tab 顺序保持一致的子集。 */
const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export interface UseFocusTrapOptions {
  /** 弹窗面板元素；调用方在模板里用 `ref="panel"` 绑定。 */
  panel: Ref<HTMLElement | null>
  /** 弹窗是否打开；通常传入 `() => props.open`。 */
  open: () => boolean
  /** Escape 按下时调用，是否真正关闭由调用方决定（例如提交中忽略）。 */
  onEscape: () => void
  /** 打开后的初始焦点；返回 null 时退回面板本身。 */
  initialFocus?: () => HTMLElement | null | undefined
}

/**
 * 模态弹窗焦点管理：打开时把焦点移入面板，Tab / Shift+Tab 在面板内循环，
 * Escape 交给调用方处理，关闭时把焦点还给打开前的元素。
 */
export function useFocusTrap(options: UseFocusTrapOptions): void {
  let previouslyFocused: HTMLElement | null = null

  function focusables(): HTMLElement[] {
    return Array.from(options.panel.value?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (!options.open()) return
    if (event.key === 'Escape') {
      event.preventDefault()
      options.onEscape()
      return
    }
    if (event.key !== 'Tab') return

    // 自己驱动焦点顺序：macOS WebKit 默认 Tab 会跳过按钮，交给浏览器会跑出弹窗。
    const items = focusables()
    event.preventDefault()
    if (items.length === 0) {
      options.panel.value?.focus()
      return
    }
    const active = document.activeElement as HTMLElement | null
    const index = active ? items.indexOf(active) : -1
    const next = event.shiftKey
      ? items[index <= 0 ? items.length - 1 : index - 1]
      : items[index === -1 || index === items.length - 1 ? 0 : index + 1]
    next.focus()
  }

  watch(
    options.open,
    async (open) => {
      if (!open) {
        document.removeEventListener('keydown', handleKeydown)
        previouslyFocused?.focus()
        previouslyFocused = null
        return
      }
      previouslyFocused =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
      document.addEventListener('keydown', handleKeydown)
      await nextTick()
      ;(options.initialFocus?.() ?? options.panel.value)?.focus()
    },
    { immediate: true }
  )

  onBeforeUnmount(() => document.removeEventListener('keydown', handleKeydown))
}
