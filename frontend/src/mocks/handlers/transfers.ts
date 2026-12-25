import { http, HttpResponse } from 'msw'
import type {
  LoginUserVO,
  Page,
  PictureTransferVO,
  PictureVO,
  SpaceVO,
  TransferAddRequest,
  TransferQueryRequest,
  TransferReviewRequest
} from '@/api/types'
import { mockPictures } from '../data/pictures'
import { mockSpaces } from '../data/spaces'
import { mockTransfers } from '../data/transfers'
import { mockUsers, toUserVO } from '../data/users'
import { canUploadToTeam, resolvePicturePermissions } from '../permissions'
import { getMockSession } from '../session'

const MAX_PAGE_SIZE = 20

function ok<T>(data: T) {
  return HttpResponse.json({ code: 0, data, message: 'ok' })
}

function fail(code: number, message: string) {
  return HttpResponse.json({ code, data: null, message })
}

/** 流转审批属于管理端能力，仅管理员可调用。 */
function adminSession(): LoginUserVO | null {
  const session = getMockSession()
  return session?.userRole === 'admin' ? session : null
}

/** 列表返回时补齐图片、源/目标空间与发起人。 */
function toTransferVO(record: PictureTransferVO): PictureTransferVO {
  const picture = mockPictures.find((item) => item.id === record.pictureId)
  const sourceSpace = record.sourceSpaceId
    ? mockSpaces.find((item) => item.id === record.sourceSpaceId)
    : undefined
  const targetSpace = record.targetSpaceId
    ? mockSpaces.find((item) => item.id === record.targetSpaceId)
    : undefined
  const user = mockUsers.find((item) => item.id === record.userId)
  return {
    ...record,
    picture,
    sourceSpace,
    targetSpace,
    user: user ? toUserVO(user) : undefined
  }
}

/** 审核通过/图片移动后按空间内图片重新汇总用量。 */
function recalcSpaceUsage(spaceId?: string): void {
  if (!spaceId) return
  const space = mockSpaces.find((item) => item.id === spaceId)
  if (!space) return
  const pictures = mockPictures.filter((item) => item.spaceId === spaceId)
  space.totalCount = pictures.length
  space.totalSize = pictures.reduce((sum, item) => sum + (item.picSize ?? 0), 0)
}

function movePicture(picture: PictureVO, transfer: PictureTransferVO): void {
  const sourceSpaceId = picture.spaceId
  picture.spaceId = transfer.targetSpaceId
  picture.editTime = new Date().toISOString()
  picture.updateTime = picture.editTime
  transfer.status = 1
  recalcSpaceUsage(sourceSpaceId)
  recalcSpaceUsage(transfer.targetSpaceId)
}

function filterTransfers(body: TransferQueryRequest): PictureTransferVO[] {
  return mockTransfers.filter((transfer) => {
    if (body.pictureId && transfer.pictureId !== body.pictureId) return false
    if (body.sourceSpaceId && transfer.sourceSpaceId !== body.sourceSpaceId) return false
    if (body.targetSpaceId && transfer.targetSpaceId !== body.targetSpaceId) return false
    if (body.userId && transfer.userId !== body.userId) return false
    if (
      body.reviewStatus !== undefined &&
      Number(body.reviewStatus) !== transfer.reviewStatus
    ) {
      return false
    }
    return true
  })
}

function pageTransfers(
  records: PictureTransferVO[],
  body: TransferQueryRequest
): Page<PictureTransferVO> {
  const current = Math.max(1, Number(body.current) || 1)
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(body.pageSize) || MAX_PAGE_SIZE))
  const sorted = [...records].sort((left, right) =>
    (right.createTime ?? '').localeCompare(left.createTime ?? '')
  )
  return {
    current,
    pageSize,
    total: sorted.length,
    records: sorted.slice((current - 1) * pageSize, current * pageSize).map(toTransferVO)
  }
}

/** 目标空间条数/容量已满时，流转不能落入。 */
function targetQuotaError(picture: PictureVO, target: SpaceVO) {
  if (picture.spaceId === target.id) return null
  if ((target.totalCount ?? 0) >= (target.maxCount ?? Infinity)) {
    return fail(40301, '空间额度已满')
  }
  if ((target.totalSize ?? 0) + (picture.picSize ?? 0) > (target.maxSize ?? Infinity)) {
    return fail(40301, '空间额度已满')
  }
  return null
}

function nextTransferId(): string {
  const max = mockTransfers.reduce((value, transfer) => {
    const numeric = Number(transfer.id.replace(/^t/, ''))
    return Number.isFinite(numeric) ? Math.max(value, numeric) : value
  }, 0)
  return `t${String(max + 1).padStart(2, '0')}`
}

export const transferHandlers = [
  /** 本人的个人空间图片移入可写团队时，直接执行并保留记录。 */
  http.post('*/api/picture/transfer/add', async ({ request }) => {
    const session = getMockSession()
    if (!session) return fail(40100, '未登录')
    const body = (await request.json()) as TransferAddRequest
    if (!body.pictureId) return fail(40000, '图片 ID 不能为空')
    const picture = mockPictures.find((item) => item.id === body.pictureId)
    if (!picture) return fail(40400, '图片不存在')

    const targetSpaceId =
      body.targetSpaceId === undefined || body.targetSpaceId === ''
        ? undefined
        : String(body.targetSpaceId)
    const source = mockSpaces.find((space) => space.id === picture.spaceId)
    const target = mockSpaces.find((space) => space.id === targetSpaceId)
    if (!resolvePicturePermissions(picture, session, source).includes('picture:transfer')) {
      return fail(40300, '没有源空间的权限')
    }
    if (targetSpaceId && !target) return fail(40400, '目标空间不存在')
    if (targetSpaceId === picture.spaceId) {
      return fail(40000, '目标空间不能与源空间相同')
    }

    if (target) {
      const canUpload = target.spaceType === 1
        ? canUploadToTeam(target, session)
        : target.userId === session.id || session.userRole === 'admin'
      if (!canUpload) return fail(40300, '没有目标空间的上传权限')
      const quota = targetQuotaError(picture, target)
      if (quota) return quota
    }
    const directMove = source?.spaceType === 0 && source.userId === session.id
      && picture.userId === session.id && target?.spaceType === 1
    const transfer: PictureTransferVO = {
      id: nextTransferId(),
      pictureId: picture.id,
      sourceSpaceId: picture.spaceId,
      targetSpaceId,
      userId: session.id,
      transferType: body.transferType?.trim() || 'MOVE',
      reason: body.reason?.trim() || undefined,
      reviewStatus: 0,
      status: 0,
      createTime: new Date().toISOString()
    }
    if (directMove) {
      transfer.reviewStatus = 1
      transfer.reviewMessage = '本人图片直接移入团队空间，无需审核'
      movePicture(picture, transfer)
    }
    mockTransfers.push(transfer)
    return ok(transfer.id)
  }),

  http.post('*/api/picture/transfer/list/page/vo', async ({ request }) => {
    if (!adminSession()) return fail(40100, '无权限')
    const body = (await request.json()) as TransferQueryRequest
    return ok(pageTransfers(filterTransfers(body), body))
  }),

  http.post('*/api/picture/transfer/review/list/page/vo', async ({ request }) => {
    if (!adminSession()) return fail(40100, '无权限')
    const body = (await request.json()) as TransferQueryRequest
    const pending = filterTransfers({ ...body, reviewStatus: 0 })
    return ok(pageTransfers(pending, body))
  }),

  http.get('*/api/picture/transfer/get/vo', ({ request }) => {
    const id = new URL(request.url).searchParams.get('id')
    if (!id) return fail(40000, 'id 不能为空')
    const transfer = mockTransfers.find((item) => item.id === id)
    if (!transfer) return fail(40400, '流转记录不存在')
    return ok(toTransferVO(transfer))
  }),

  http.post('*/api/picture/transfer/review', async ({ request }) => {
    if (!adminSession()) return fail(40100, '无权限')
    const body = (await request.json()) as TransferReviewRequest
    if (!body.transferId) return fail(40000, 'transferId 不能为空')
    if (body.reviewStatus !== 1 && body.reviewStatus !== 2) {
      return fail(40000, '审核状态不合法')
    }
    const transfer = mockTransfers.find((item) => item.id === body.transferId)
    if (!transfer) return fail(40400, '流转记录不存在')
    if (transfer.reviewStatus !== 0) return fail(40000, '该申请已审核')
    const message = body.reviewMessage?.trim()
    if (body.reviewStatus === 2 && !message) {
      return fail(40000, '拒绝时必须填写审核意见')
    }

    if (body.reviewStatus === 1) {
      const targetSpace = transfer.targetSpaceId
        ? mockSpaces.find((item) => item.id === transfer.targetSpaceId)
        : undefined
      if (transfer.targetSpaceId && !targetSpace) {
        return fail(40000, '目标空间不存在')
      }
      const picture = mockPictures.find((item) => item.id === transfer.pictureId)
      if (!picture) return fail(40400, '图片不存在')
      if (targetSpace) {
        const quota = targetQuotaError(picture, targetSpace)
        if (quota) return quota
      }
      movePicture(picture, transfer)
    }

    transfer.reviewStatus = body.reviewStatus
    transfer.reviewMessage = message || undefined
    return ok(true)
  })
]
