import { clampPageSize, request } from './client'
import { normalizePage, type RawPage } from './page'
import { normalizePicture } from './normalize'
import type {
  AiGenerateRequest,
  AiTaskLogQueryRequest,
  AiTaskLogVO,
  AiTaskStatus,
  Page,
  PictureVO
} from './types'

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

interface RawAiTaskLog extends Omit<AiTaskLogVO, 'id' | 'userId' | 'pictureId'> {
  id: string | number
  userId: string | number
  pictureId?: string | number
}

function normalizeTaskLog(raw: RawAiTaskLog): AiTaskLogVO {
  const { id, userId, pictureId, ...rest } = raw
  const task: AiTaskLogVO = {
    ...rest,
    id: String(id),
    userId: String(userId)
  }
  if (pictureId != null) task.pictureId = String(pictureId)
  return task
}

export type AiImageEditRequest = { pictureId: string } & (
  | { mode: 'edit'; prompt: string }
  | { mode: 'expand'; ratio: string; direction: string }
)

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

  async editImage(payload: AiImageEditRequest): Promise<string> {
    const taskId = await request<string | number>({
      url: '/ai/generate/image/edit',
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
  },

  /** 把生成结果保存到公共图库或指定空间；`spaceId` 为空表示公共图库。 */
  async save(taskId: string, spaceId?: string, picName?: string): Promise<PictureVO> {
    const picture = await request<PictureVO>({
      url: `/ai/generate/task/${taskId}/save`,
      method: 'post',
      data: { spaceId, picName }
    })
    return normalizePicture(picture)
  },

  /** 管理后台分页查询生图任务日志。 */
  async adminListTasks(query: AiTaskLogQueryRequest): Promise<Page<AiTaskLogVO>> {
    const raw = await request<RawPage<RawAiTaskLog>>({
      url: '/ai/generate/task/list/page',
      method: 'post',
      data: { ...query, pageSize: clampPageSize(query.pageSize) }
    })
    const page = normalizePage(raw)
    return { ...page, records: page.records.map(normalizeTaskLog) }
  },

  /** 放弃保存并清理临时图片。 */
  discard(taskId: string): Promise<boolean> {
    return request<boolean>({
      url: `/ai/generate/task/${taskId}/discard`,
      method: 'post'
    })
  }
}
