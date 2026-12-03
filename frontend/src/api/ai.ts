import { request } from './client'
import type { AiGenerateRequest, AiTaskStatus } from './types'

/** 后端任务字段为 Long；前端统一保持字符串 ID。 */
interface RawAiTaskStatus extends Omit<AiTaskStatus, 'taskId' | 'pictureId'> {
  taskId: string | number
  pictureId?: string | number
}

function normalizeTask(raw: RawAiTaskStatus): AiTaskStatus {
  const task: AiTaskStatus = { taskId: String(raw.taskId), status: raw.status }
  if (raw.imageUrl !== undefined) task.imageUrl = raw.imageUrl
  if (raw.errorMsg !== undefined) task.errorMsg = raw.errorMsg
  if (raw.pictureId != null) task.pictureId = String(raw.pictureId)
  return task
}

export const aiApi = {
  optimize(prompt: string): Promise<{ optimizedPrompt: string }> {
    return request<{ optimizedPrompt: string }>({
      url: '/ai/generate/prompt/optimize',
      method: 'post',
      data: { prompt }
    })
  },

  /** 创建异步生图任务，返回后端任务 id（字符串）。 */
  async generate(payload: AiGenerateRequest): Promise<string> {
    const taskId = await request<string | number>({
      url: '/ai/generate/image',
      method: 'post',
      data: payload
    })
    return String(taskId)
  },

  async getTask(taskId: string): Promise<AiTaskStatus> {
    const raw = await request<RawAiTaskStatus>({
      url: `/ai/generate/task/${taskId}`,
      method: 'get'
    })
    return normalizeTask(raw)
  }
}
