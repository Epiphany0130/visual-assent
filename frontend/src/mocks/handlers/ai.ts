import { http, HttpResponse } from 'msw'
import type { AiTaskStatus, LoginUserVO, PictureVO, SpaceVO } from '@/api/types'
import { mockPictures } from '../data/pictures'
import { mockSpaceMembers, mockSpaces } from '../data/spaces'
import { resolvePicturePermissions } from '../permissions'
import { getMockSession } from '../session'

interface MockAiTask {
  status: AiTaskStatus
  prompt: string
  queryCount: number
}

/** 任务存在内存 Map 中；首次查询返回生成中，第二次查询返回成功但尚未入库。 */
const tasks = new Map<string, MockAiTask>()
let taskSequence = 0

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, data, message: 'ok' })
}

function fail(code: number, message: string) {
  return HttpResponse.json({ code, data: null, message })
}

function findSpace(spaceId?: string): SpaceVO | undefined {
  return spaceId ? mockSpaces.find((space) => space.id === spaceId) : undefined
}

function canUploadToSpace(space: SpaceVO, session: LoginUserVO): boolean {
  if (space.userId === session.id) return true
  const membership = mockSpaceMembers.find(
    (member) => member.spaceId === space.id && member.userId === session.id
  )
  return membership?.spaceRole === 'admin' || membership?.spaceRole === 'editor'
}

function syncSpaceUsage(spaceId?: string): void {
  const space = findSpace(spaceId)
  if (!space) return
  const pictures = mockPictures.filter((picture) => picture.spaceId === spaceId)
  space.totalCount = pictures.length
  space.totalSize = pictures.reduce((sum, picture) => sum + (picture.picSize ?? 0), 0)
}

function quotaError(space: SpaceVO) {
  if ((space.totalCount ?? 0) >= (space.maxCount ?? Number.POSITIVE_INFINITY)) {
    return fail(40301, '空间额度已满')
  }
  if ((space.totalSize ?? 0) >= (space.maxSize ?? Number.POSITIVE_INFINITY)) {
    return fail(40301, '空间额度已满')
  }
  return null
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
    tasks.set(taskId, { status, prompt, queryCount: 0 })
    return ok(taskId)
  }),

  http.get('*/api/ai/generate/task/:taskId', ({ params }) => {
    const taskId = String(params.taskId)
    const task = tasks.get(taskId)
    if (!task) return fail(40400, '任务不存在')
    if (
      task.status.status === 2 ||
      task.status.status === 3 ||
      task.status.status === 4
    ) {
      return ok(task.status)
    }

    task.queryCount += 1
    if (task.queryCount >= 2) {
      task.status = {
        taskId,
        status: 2,
        imageUrl: '/mock/pictures/p01.jpg'
      }
    }
    return ok(task.status)
  }),

  http.post('*/api/ai/generate/task/:taskId/save', async ({ params, request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const taskId = String(params.taskId)
    const task = tasks.get(taskId)
    if (!task) return fail(40400, '任务不存在')
    if (task.status.status !== 2) return fail(40000, '任务尚未生成完成，无法保存')

    if (task.status.pictureId) {
      const existing = mockPictures.find((picture) => picture.id === task.status.pictureId)
      if (existing) {
        return ok({
          ...existing,
          permissionList: resolvePicturePermissions(
            existing,
            session,
            findSpace(existing.spaceId)
          )
        })
      }
    }

    const body = (await request.json().catch(() => ({}))) as {
      spaceId?: string | number
      picName?: string
    }
    const spaceId = body.spaceId === undefined ? undefined : String(body.spaceId)
    const space = findSpace(spaceId)
    if (spaceId && !space) return fail(40400, '空间不存在')
    if (space && !canUploadToSpace(space, session)) return fail(40100, '没有空间上传权限')
    if (space) {
      const quota = quotaError(space)
      if (quota) return quota
    }

    const pictureId = `p-ai-${taskId}`
    const name =
      body.picName?.trim() ||
      `AI生成_${task.prompt.trim().slice(0, 20) || '未命名图片'}`
    const picture: PictureVO = {
      id: pictureId,
      url: task.status.imageUrl ?? '/mock/pictures/p01.jpg',
      thumbnailUrl: task.status.imageUrl ?? '/mock/pictures/p01.jpg',
      name,
      spaceId,
      userId: session.id,
      reviewStatus: session.userRole === 'admin' ? 1 : 0,
      picSize: 0,
      picWidth: 1024,
      picHeight: 1024,
      picFormat: 'webp',
      createTime: new Date().toISOString(),
      editTime: new Date().toISOString(),
      updateTime: new Date().toISOString()
    }
    mockPictures.push(picture)
    syncSpaceUsage(spaceId)

    task.status = {
      ...task.status,
      pictureId,
      savedSpaceId: spaceId,
      savedSpaceName: space?.spaceName,
      savedReviewStatus: picture.reviewStatus
    }
    return ok({
      ...picture,
      permissionList: resolvePicturePermissions(picture, session, space)
    })
  }),

  http.post('*/api/ai/generate/task/:taskId/discard', ({ params }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const taskId = String(params.taskId)
    const task = tasks.get(taskId)
    if (!task) return fail(40400, '任务不存在')
    if (task.status.pictureId) return fail(40000, '图片已保存，不能放弃')
    if (task.status.status !== 2) return fail(40000, '任务尚未生成完成，无法放弃')

    task.status = {
      taskId,
      status: 4
    }
    return ok(true)
  })
]
