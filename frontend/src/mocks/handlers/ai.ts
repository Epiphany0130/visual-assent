import { http, HttpResponse } from 'msw'
import type { AiTaskLogVO, AiTaskStatus, LoginUserVO, Page, PictureVO, SpaceVO } from '@/api/types'
import { mockAiTasks } from '../data/ai'
import { mockPictures } from '../data/pictures'
import { mockSpaceMembers, mockSpaces } from '../data/spaces'
import { resolvePicturePermissions } from '../permissions'
import { getMockSession } from '../session'
import { mockUsers } from '../data/users'

interface MockAiTask {
  status: AiTaskStatus
  prompt: string
  queryCount: number
  userId: string
  sourceSpaceId?: string
}

/** 任务存在内存 Map 中；首次查询返回生成中，第二次查询返回成功但尚未入库。 */
const tasks = new Map<string, MockAiTask>()
let taskSequence = 100

function syncTaskLog(
  taskId: string,
  patch: Partial<AiTaskLogVO>
): void {
  const task = mockAiTasks.find((item) => item.id === taskId)
  if (task) Object.assign(task, patch)
}

function withUser(task: AiTaskLogVO): AiTaskLogVO {
  const user = mockUsers.find((item) => item.id === task.userId)
  return {
    ...task,
    userAccount: user?.userAccount,
    userName: user?.userName
  }
}

function isAdmin(): boolean {
  return getMockSession()?.userRole === 'admin'
}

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
  if (session.userRole === 'admin' || space.userId === session.id) return true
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

  http.post('*/api/ai/generate/image/:operation?', async ({ request, params }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const body = (await request.json()) as {
      prompt?: string
      width?: number
      height?: number
      pictureId?: string
      mode?: 'edit' | 'expand'
      ratio?: string
      direction?: string
    }
    let sourceSpaceId: string | undefined
    if (params.operation === 'edit') {
      const picture = mockPictures.find(({ id }) => id === body.pictureId)
      const space = findSpace(picture?.spaceId)
      if (!picture || !space) return fail(40400, '空间素材不存在')
      const permissions = resolvePicturePermissions(picture, session, space)
      if (!permissions.includes('picture:edit') || !canUploadToSpace(space, session)) {
        return fail(40100, '需要素材编辑和上传权限')
      }
      sourceSpaceId = space.id
      if (body.mode === 'expand') {
        if (!body.ratio || !body.direction) return fail(40000, '请选择扩图比例和方向')
        body.prompt = `扩图 ${body.ratio} ${body.direction}`
      } else if (body.mode !== 'edit') {
        return fail(40000, '请选择 AI 编辑或扩图')
      }
    } else if (params.operation) {
      return fail(40400, '接口不存在')
    }
    const prompt = body.prompt ?? ''
    if (!prompt.trim()) return fail(40000, 'prompt 不能为空')

    const taskId = `ai${String((taskSequence += 1)).padStart(3, '0')}`
    const failed = prompt.includes('失败')
    const status: AiTaskStatus = failed
      ? { taskId, status: 3, errorMsg: '生成失败，请稍后重试' }
      : { taskId, status: 1 }
    tasks.set(taskId, { status, prompt, queryCount: 0, userId: session.id, sourceSpaceId })
    mockAiTasks.unshift({
      id: taskId,
      userId: session.id,
      originalPrompt: prompt,
      optimizedPrompt: prompt,
      status: status.status === 3 ? 3 : 1,
      errorMsg: status.status === 3 ? status.errorMsg : undefined,
      createTime: new Date().toISOString(),
      updateTime: new Date().toISOString()
    })
    return ok(taskId)
  }),

  http.get('*/api/ai/generate/task/:taskId', ({ params }) => {
    const taskId = String(params.taskId)
    const task = tasks.get(taskId)
    if (!task) return fail(40400, '任务不存在')
    if (task.userId !== getMockSession()?.id) return fail(40100, '只能操作自己的生成任务')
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
      syncTaskLog(taskId, {
        status: 2,
        imageUrl: task.status.imageUrl,
        updateTime: new Date().toISOString()
      })
    }
    return ok(task.status)
  }),

  http.post('*/api/ai/generate/task/:taskId/save', async ({ params, request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const taskId = String(params.taskId)
    const task = tasks.get(taskId)
    if (!task) return fail(40400, '任务不存在')
    if (task.userId !== getMockSession()?.id) return fail(40100, '只能操作自己的生成任务')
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
    if (task.sourceSpaceId && task.sourceSpaceId !== spaceId) {
      return fail(40100, '编辑结果只能另存到原素材空间')
    }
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
    syncTaskLog(taskId, {
      status: 2,
      imageUrl: picture.url,
      pictureId,
      updateTime: new Date().toISOString()
    })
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
    if (task.userId !== getMockSession()?.id) return fail(40100, '只能操作自己的生成任务')
    if (task.status.pictureId) return fail(40000, '图片已保存，不能放弃')
    if (task.status.status !== 2) return fail(40000, '任务尚未生成完成，无法放弃')

    task.status = {
      taskId,
      status: 4
    }
    syncTaskLog(taskId, {
      status: 4,
      imageUrl: undefined,
      pictureId: undefined,
      updateTime: new Date().toISOString()
    })
    return ok(true)
  }),

  http.post('*/api/ai/generate/task/list/page', async ({ request }) => {
    if (!isAdmin()) return fail(40100, '无权限')
    const body = (await request.json()) as {
      current?: number
      pageSize?: number
      userId?: string | number
      status?: number
      searchText?: string
    }
    const current = Math.max(1, Number(body.current) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(body.pageSize) || 10))
    const userId = body.userId === undefined ? undefined : String(body.userId)
    const keyword = body.searchText?.trim().toLowerCase()
    const filtered = mockAiTasks.filter((task) => {
      if (userId && task.userId !== userId) return false
      if (body.status !== undefined && task.status !== Number(body.status)) return false
      if (keyword) {
        const haystack = [task.originalPrompt, task.optimizedPrompt, task.errorMsg]
          .filter((value): value is string => typeof value === 'string')
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(keyword)) return false
      }
      return true
    })
    const page: Page<AiTaskLogVO> = {
      current,
      pageSize,
      total: filtered.length,
      records: filtered
        .slice((current - 1) * pageSize, current * pageSize)
        .map(withUser)
    }
    return ok(page)
  }),
]
