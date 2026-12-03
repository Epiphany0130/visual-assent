import { http, HttpResponse } from 'msw'
import type { AiTaskStatus } from '@/api/types'

interface MockAiTask {
  status: AiTaskStatus
  queryCount: number
}

/** 任务存在内存 Map 中；首次查询返回生成中，第二次查询返回成功。 */
const tasks = new Map<string, MockAiTask>()
let taskSequence = 0

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, data, message: 'ok' })
}

function fail(code: number, message: string) {
  return HttpResponse.json({ code, data: null, message })
}

export const aiHandlers = [
  http.post('*/api/ai/generate/prompt/optimize', async ({ request }) => {
    const body = (await request.json()) as { prompt?: string }
    const prompt = body.prompt ?? ''
    if (!prompt.trim()) return fail(40000, 'prompt 不能为空')
    if (prompt.length > 500) return fail(40000, 'prompt 过长')
    return ok({ optimizedPrompt: `优化：${prompt}` })
  }),

  http.post('*/api/ai/generate/image', async ({ request }) => {
    const body = (await request.json()) as {
      prompt?: string
      width?: number
      height?: number
    }
    const prompt = body.prompt ?? ''
    if (!prompt.trim()) return fail(40000, 'prompt 不能为空')

    const taskId = `ai${String((taskSequence += 1)).padStart(3, '0')}`
    const failed = prompt.includes('失败')
    const status: AiTaskStatus = failed
      ? { taskId, status: 3, errorMsg: '生成失败，请稍后重试' }
      : { taskId, status: 1 }
    tasks.set(taskId, { status, queryCount: 0 })
    return ok(taskId)
  }),

  http.get('*/api/ai/generate/task/:taskId', ({ params }) => {
    const taskId = String(params.taskId)
    const task = tasks.get(taskId)
    if (!task) return fail(40400, '任务不存在')
    if (task.status.status === 3) return ok(task.status)

    task.queryCount += 1
    if (task.queryCount >= 2) {
      task.status = {
        taskId,
        status: 2,
        imageUrl: '/mock/pictures/p01.jpg',
        pictureId: 'p01'
      }
    }
    return ok(task.status)
  })
]
