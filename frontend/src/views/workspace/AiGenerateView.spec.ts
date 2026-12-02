import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AiGenerateView from './AiGenerateView.vue'
import { aiApi } from '@/api/ai'
import type { AiHistoryItem, AiTaskStatus } from '@/api/types'

vi.mock('@/api/ai', () => ({
  aiApi: {
    optimize: vi.fn(),
    generate: vi.fn(),
    getTask: vi.fn()
  }
}))

const HISTORY_KEY = 'lumen-ai-history'

let wrapper: ReturnType<typeof mount> | null = null

function taskStatus(
  taskId: string,
  status: AiTaskStatus['status'],
  extra: Partial<AiTaskStatus> = {}
): AiTaskStatus {
  return { taskId, status, ...extra }
}

function historyItem(taskId: string, overrides: Partial<AiHistoryItem> = {}): AiHistoryItem {
  return {
    taskId,
    prompt: '山间晨雾',
    width: 1024,
    height: 1024,
    status: 2,
    createTime: '2026-12-02T00:00:00.000Z',
    ...overrides
  }
}

async function mountView() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/ai', name: 'ai', component: { template: '<div />' } },
      { path: '/p/:id', name: 'picture', component: { template: '<div />' } }
    ]
  })
  await router.push('/ai')
  await router.isReady()
  wrapper = mount(AiGenerateView, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

async function submitPrompt(view: Awaited<ReturnType<typeof mountView>>, prompt: string) {
  await view.get('[data-test="ai-prompt"]').setValue(prompt)
  await view.get('[data-test="generate"]').trigger('click')
  await flushPromises()
}

beforeEach(() => {
  // 只伪造 setTimeout/clearTimeout，让 flushPromises 的 setImmediate 仍能正常调度。
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.resetAllMocks()
  localStorage.clear()
  vi.mocked(aiApi.optimize).mockResolvedValue({ optimizedPrompt: '优化后的描述' })
  vi.mocked(aiApi.generate).mockResolvedValue('t1')
  vi.mocked(aiApi.getTask).mockResolvedValue(taskStatus('t1', 1))
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.clearAllTimers()
  vi.useRealTimers()
  localStorage.clear()
})

describe('AiGenerateView prompt', () => {
  it('blocks submission and shows the limit when the prompt exceeds 500 characters', async () => {
    const view = await mountView()
    await view.get('[data-test="ai-prompt"]').setValue('长'.repeat(501))

    expect(view.get('[data-test="prompt-limit"]').text()).toContain('最多 500 字')

    await view.get('[data-test="generate"]').trigger('click')
    await flushPromises()

    expect(aiApi.generate).not.toHaveBeenCalled()
    expect(view.get('[data-test="form-error"]').text()).toContain('最多 500 字')
  })

  it('blocks submission when the prompt is empty', async () => {
    const view = await mountView()

    await view.get('[data-test="generate"]').trigger('click')
    await flushPromises()

    expect(aiApi.generate).not.toHaveBeenCalled()
    expect(view.get('[data-test="form-error"]').text()).toContain('请输入')
  })

  it('adopts the optimized prompt into the editable textarea', async () => {
    const view = await mountView()
    await view.get('[data-test="ai-prompt"]').setValue('原始描述')

    await view.get('[data-test="optimize"]').trigger('click')
    await flushPromises()

    expect(aiApi.optimize).toHaveBeenCalledWith('原始描述')
    expect(view.get('[data-test="optimized-prompt"]').text()).toContain('优化后的描述')

    await view.get('[data-test="use-optimized"]').trigger('click')
    await flushPromises()

    const textarea = view.get('[data-test="ai-prompt"]').element as HTMLTextAreaElement
    expect(textarea.value).toBe('优化后的描述')
  })
})

describe('AiGenerateView generation', () => {
  it('disables submit while creating and polls the task after 3000ms', async () => {
    let resolveGenerate!: (taskId: string) => void
    vi.mocked(aiApi.generate).mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          resolveGenerate = resolve
        })
    )
    const view = await mountView()
    await view.get('[data-test="ai-prompt"]').setValue('黄昏天台')

    await view.get('[data-test="generate"]').trigger('click')
    await flushPromises()

    expect(view.get('[data-test="generate"]').attributes('disabled')).toBeDefined()
    expect(aiApi.generate).toHaveBeenCalledWith({ prompt: '黄昏天台', width: 1024, height: 1024 })
    expect(aiApi.getTask).not.toHaveBeenCalled()

    resolveGenerate('t1')
    await flushPromises()
    expect(aiApi.getTask).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(2999)
    expect(aiApi.getTask).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(aiApi.getTask).toHaveBeenCalledWith('t1')
    expect(aiApi.getTask).toHaveBeenCalledTimes(1)
  })

  it('stops polling on success and shows the gallery copy with a picture link', async () => {
    vi.mocked(aiApi.getTask).mockResolvedValue(
      taskStatus('t1', 2, { imageUrl: '/mock/pictures/p01.jpg', pictureId: 'p01' })
    )
    const view = await mountView()

    await submitPrompt(view, '黄昏天台')
    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()

    expect(view.get('[data-test="result-success"]').text()).toContain('已存入公共图库')
    expect(view.get('[data-test="picture-link"]').attributes('href')).toBe('/p/p01')
    expect(aiApi.getTask).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(6000)
    expect(aiApi.getTask).toHaveBeenCalledTimes(1)

    const stored = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]') as AiHistoryItem[]
    expect(stored[0].status).toBe(2)
    expect(stored[0].pictureId).toBe('p01')
  })

  it('keeps the previous result visible while a new task is created and generating', async () => {
    let resolveRegenerate!: (taskId: string) => void
    vi.mocked(aiApi.getTask)
      .mockResolvedValueOnce(
        taskStatus('t1', 2, { imageUrl: '/mock/pictures/p01.jpg', pictureId: 'p01' })
      )
      .mockResolvedValue(
        taskStatus('t2', 2, { imageUrl: '/mock/pictures/p02.jpg', pictureId: 'p02' })
      )
    const view = await mountView()

    await submitPrompt(view, '黄昏天台')
    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()
    expect(view.get('[data-test="picture-link"]').attributes('href')).toBe('/p/p01')

    vi.mocked(aiApi.generate).mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          resolveRegenerate = resolve
        })
    )
    await view.get('[data-test="generate-again"]').trigger('click')
    await flushPromises()

    // 创建请求进行中：上一次的成功结果仍可见。
    expect(view.find('[data-test="result-submitting"]').exists()).toBe(true)
    expect(view.get('[data-test="result-success"]').text()).toContain('已存入公共图库')
    expect(view.get('[data-test="picture-link"]').attributes('href')).toBe('/p/p01')

    resolveRegenerate('t2')
    await flushPromises()

    // 新任务生成中：继续显示上一次结果，直到新任务到达终态。
    expect(view.find('[data-test="generating"]').exists()).toBe(true)
    expect(view.get('[data-test="result-success"]').text()).toContain('已存入公共图库')
    expect(view.get('[data-test="picture-link"]').attributes('href')).toBe('/p/p01')

    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()

    expect(view.get('[data-test="picture-link"]').attributes('href')).toBe('/p/p02')
    expect(view.get('[data-test="result-image"]').attributes('src')).toBe(
      '/mock/pictures/p02.jpg'
    )
    expect(view.find('[data-test="previous-result"]').exists()).toBe(false)
  })

  it('does not let a stale create overwrite a task reopened from history', async () => {
    let resolveGenerate!: (taskId: string) => void
    vi.mocked(aiApi.generate).mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          resolveGenerate = resolve
        })
    )
    localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify([
        historyItem('t9', {
          prompt: '历史描述',
          imageUrl: '/mock/pictures/p01.jpg',
          pictureId: 'p09'
        })
      ])
    )
    const view = await mountView()

    await view.get('[data-test="ai-prompt"]').setValue('新任务')
    await view.get('[data-test="generate"]').trigger('click')
    await flushPromises()

    await view.get('[data-test="history-item"]').trigger('click')
    await flushPromises()
    expect(view.get('[data-test="picture-link"]').attributes('href')).toBe('/p/p09')

    resolveGenerate('t-new')
    await flushPromises()
    await vi.advanceTimersByTimeAsync(3000)

    expect(view.get('[data-test="picture-link"]').attributes('href')).toBe('/p/p09')
    expect(aiApi.getTask).not.toHaveBeenCalled()
  })

  it('shows a still-storing note when success has no picture id', async () => {
    vi.mocked(aiApi.getTask).mockResolvedValue(
      taskStatus('t1', 2, { imageUrl: '/mock/pictures/p01.jpg' })
    )
    const view = await mountView()

    await submitPrompt(view, '黄昏天台')
    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()

    expect(view.get('[data-test="storing-note"]').text()).toContain('仍在入库')
    expect(view.find('[data-test="picture-link"]').exists()).toBe(false)
  })

  it('shows the failure message and retries with the same parameters', async () => {
    vi.mocked(aiApi.generate).mockResolvedValueOnce('t1').mockResolvedValueOnce('t2')
    vi.mocked(aiApi.getTask)
      .mockResolvedValueOnce(taskStatus('t1', 3, { errorMsg: '模型超时' }))
      .mockResolvedValue(taskStatus('t2', 1))
    const view = await mountView()

    await submitPrompt(view, '会失败的场景')
    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()

    expect(view.get('[data-test="result-error"]').text()).toContain('模型超时')

    await view.get('[data-test="retry"]').trigger('click')
    await flushPromises()

    expect(aiApi.generate).toHaveBeenCalledTimes(2)
    expect(aiApi.generate).toHaveBeenLastCalledWith({
      prompt: '会失败的场景',
      width: 1024,
      height: 1024
    })
  })

  it('stops polling after the component unmounts', async () => {
    const view = await mountView()

    await submitPrompt(view, '黄昏天台')
    await vi.advanceTimersByTimeAsync(3000)
    expect(aiApi.getTask).toHaveBeenCalledTimes(1)

    view.unmount()
    wrapper = null
    vi.mocked(aiApi.getTask).mockClear()

    await vi.advanceTimersByTimeAsync(6000)
    expect(aiApi.getTask).not.toHaveBeenCalled()
  })
})

describe('AiGenerateView local history', () => {
  it('requires confirmation before clearing the local history', async () => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([historyItem('t1')]))
    const view = await mountView()

    expect(view.get('[data-test="history"]').text()).toContain('山间晨雾')

    await view.get('[data-test="clear-history"]').trigger('click')
    await flushPromises()

    expect(view.find('[data-test="confirm"]').exists()).toBe(true)
    expect(localStorage.getItem(HISTORY_KEY)).not.toBeNull()

    await view.get('[data-test="confirm"]').trigger('click')
    await flushPromises()

    expect(localStorage.getItem(HISTORY_KEY)).toBeNull()
    expect(view.find('[data-test="history-empty"]').exists()).toBe(true)
  })

  it('reopens a past result from history', async () => {
    localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify([
        historyItem('t9', {
          prompt: '历史描述',
          imageUrl: '/mock/pictures/p01.jpg',
          pictureId: 'p01'
        })
      ])
    )
    const view = await mountView()

    await view.get('[data-test="history-item"]').trigger('click')
    await flushPromises()

    const textarea = view.get('[data-test="ai-prompt"]').element as HTMLTextAreaElement
    expect(textarea.value).toBe('历史描述')
    expect(view.get('[data-test="picture-link"]').attributes('href')).toBe('/p/p01')
  })
})
