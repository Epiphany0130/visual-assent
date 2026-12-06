/** 统一响应信封。`code = 0` 表示成功。 */
export interface ApiEnvelope<T> {
  code: number
  data: T
  message: string
}

/** 分页响应 data 的公共形状。 */
export interface Page<T> {
  current: number
  pageSize: number
  total: number
  records: T[]
}

/** 分页请求的公共参数。 */
export interface PageQuery {
  current?: number
  pageSize?: number
}

export type UserRole = 'user' | 'admin' | 'ban'
export type SpaceRole = 'viewer' | 'editor' | 'admin'

export interface UserVO {
  id: string
  userAccount: string
  userName: string
  userAvatar?: string
  userProfile?: string
  userRole?: UserRole
  createTime?: string
  editTime?: string
  updateTime?: string
}

export interface LoginUserVO {
  id: string
  userAccount: string
  userName: string
  userAvatar?: string
  userProfile?: string
  userRole: UserRole
  editTime?: string
  createTime?: string
  updateTime?: string
}

export interface LoginRequest {
  userAccount: string
  userPassword: string
}

/** 协作房间支持的预览动作，不落盘。 */
export type EditAction = 'ZOOM_IN' | 'ZOOM_OUT' | 'ROTATE_LEFT' | 'ROTATE_RIGHT'

/** 客户端发往 `/api/ws/picture/edit` 的消息。 */
export interface CollabClientMessage {
  type: 'ENTER_EDIT' | 'EXIT_EDIT' | 'EDIT_ACTION'
  editAction?: EditAction
}

/** 协作服务端消息；`user` 用于确认编辑者和展示活动。 */
export interface CollabServerMessage {
  type: 'INFO' | 'ERROR' | 'ENTER_EDIT' | 'EXIT_EDIT' | 'EDIT_ACTION'
  message?: string
  editAction?: EditAction
  user?: UserVO
  pictureId?: string
}

export interface RegisterRequest {
  userAccount: string
  userPassword: string
  checkPassword: string
}

export interface UserQueryRequest extends PageQuery {
  id?: string
  userName?: string
  userAccount?: string
  userProfile?: string
  userRole?: UserRole
}

export interface UserAddRequest {
  userAccount: string
  userName?: string
  userAvatar?: string
  userProfile?: string
  userRole?: UserRole
}

export interface UserUpdateRequest {
  id: string
  userName?: string
  userAvatar?: string
  userProfile?: string
  userRole?: UserRole
}

export interface PictureVO {
  id: string
  url: string
  name: string
  introduction?: string
  tags?: string[]
  category?: string
  picSize?: number
  picWidth?: number
  picHeight?: number
  picScale?: number
  picFormat?: string
  userId?: string
  thumbnailUrl?: string
  ocrResult?: string
  dominantColor?: string
  dominantColorHex?: string
  colorInfo?: string
  aiAnalysis?: string
  reviewStatus?: number
  reviewMessage?: string
  spaceId?: string
  createTime?: string
  editTime?: string
  updateTime?: string
  user?: UserVO
  permissionList?: string[]
}

export interface PictureQueryRequest extends PageQuery {
  id?: string
  name?: string
  introduction?: string
  category?: string
  tags?: string[]
  searchText?: string
  userId?: string
  dominantColor?: string
  reviewStatus?: number
  /** 只看被 AI 审核标记、需要人工复核的图片。 */
  aiFlagged?: boolean
  spaceId?: string
}

/** URL 上传请求：`spaceId` 为字符串长整型 ID。 */
export interface PictureUploadUrlRequest {
  fileUrl: string
  picName?: string
  spaceId: string
}

/** 管理员修改图片基础信息。 */
export interface PictureAdminUpdateRequest {
  id: string
  name?: string
  introduction?: string
  category?: string
  tags?: string[]
}

/** 有编辑权限的用户修改图片基础信息。 */
export interface PictureEditRequest {
  id: string
  name?: string
  introduction?: string
  category?: string
  tags?: string[]
}

/** 本地文件上传字段；文件本身走 multipart `file`。 */
export interface PictureUploadFileRequest {
  spaceId?: string
  picName?: string
}

/** 审核状态：1 通过、2 拒绝。 */
export type PictureReviewStatus = 1 | 2

/** 管理员审核；拒绝时 `reviewMessage` 必填。 */
export interface PictureReviewRequest {
  id: string
  reviewStatus: PictureReviewStatus
  reviewMessage?: string
}

/** 管理员批量审核；拒绝时 `reviewMessage` 必填。 */
export interface PictureReviewBatchRequest {
  ids: string[]
  reviewStatus: PictureReviewStatus
  reviewMessage?: string
}

/** 按关键词批量抓取图片；`count` 上限 20。 */
export interface PictureBatchFetchRequest {
  searchText: string
  count: number
  namePrefix?: string
  spaceId?: string
}

/** 本地文件批量上传请求字段；文件本身走 multipart `files`。 */
export interface PictureBatchUploadRequest {
  spaceId: string
  projectName?: string
}

/** 流转审核状态：0 待审核、1 已通过、2 已拒绝。 */
export type TransferReviewStatus = 0 | 1 | 2

/** 流转执行状态：0 未执行、1 已执行。 */
export type TransferExecutionStatus = 0 | 1

/** 图片流转申请详情。 */
export interface PictureTransferVO {
  id: string
  pictureId: string
  picture?: PictureVO
  sourceSpaceId?: string
  sourceSpace?: SpaceVO
  targetSpaceId?: string
  targetSpace?: SpaceVO
  userId: string
  user?: UserVO
  transferType: string
  reason?: string
  reviewStatus: TransferReviewStatus
  reviewMessage?: string
  status: TransferExecutionStatus
  createTime?: string
}

/** 发起流转；目标空间留空表示转入公共图库。 */
export interface TransferAddRequest {
  pictureId: string
  targetSpaceId?: string
  transferType?: string
  reason?: string
}

/** 管理员审核流转；拒绝时 `reviewMessage` 必填。 */
export interface TransferReviewRequest {
  transferId: string
  reviewStatus: 1 | 2
  reviewMessage?: string
}

/** 流转分页查询。 */
export interface TransferQueryRequest extends PageQuery {
  pictureId?: string
  sourceSpaceId?: string
  targetSpaceId?: string
  userId?: string
  reviewStatus?: TransferReviewStatus
}

/** 管理后台图片审核统计。 */
export interface PictureReviewStats {
  pendingCount: number
  aiFlaggedCount: number
}

export interface TagCategory {
  tagList: string[]
  categoryList: string[]
}

export interface SpaceVO {
  id: string
  spaceName: string
  spaceDesc?: string
  spaceLevel?: number
  maxSize?: number
  maxCount?: number
  totalSize?: number
  totalCount?: number
  userId?: string
  spaceType?: number
  createTime?: string
  user?: UserVO
  permissionList?: string[]
}

export interface SpaceQueryRequest extends PageQuery {
  id?: string
  userId?: string
  spaceName?: string
  spaceLevel?: number
  spaceType?: number
}

export interface SpaceAddRequest {
  spaceName: string
  spaceDesc?: string
  spaceLevel?: number
  spaceType?: number
}

/** 修改空间：只允许改名称与描述。 */
export interface SpaceUpdateRequest {
  id: string
  spaceName?: string
  spaceDesc?: string
}

/** 管理员修改空间：可同时调整等级与额度。 */
export interface SpaceAdminUpdateRequest {
  id: string
  spaceName?: string
  spaceDesc?: string
  spaceLevel?: number
  maxSize?: number
  maxCount?: number
}

export interface LevelInfo {
  value: number
  text: string
  maxCount: number
  maxSize: number
}

export interface SpaceUserVO {
  id: string
  spaceId: string
  userId: string
  spaceRole: SpaceRole
  createTime?: string
  user?: UserVO
  space?: SpaceVO
}

/** 添加空间成员：角色只能是 viewer / editor / admin。 */
export interface SpaceUserAddRequest {
  spaceId: string
  userId: string
  spaceRole: SpaceRole
}

/** 修改空间成员角色。 */
export interface SpaceUserUpdateRequest {
  id: string
  spaceRole: SpaceRole
}

/** 分享 / 下载日志载荷。 */
export interface LogAddRequest {
  targetType?: string
  targetId?: string
  targetName?: string
  spaceId?: string
}

/** 操作日志状态：0 失败、1 成功、2 待审批。 */
export type LogStatus = 0 | 1 | 2

/** 操作日志视图，`operationDetail` 为后端保存的 JSON 字符串。 */
export interface LogVO {
  id: string
  userId?: string
  userName?: string
  operationType?: string
  targetType?: string
  targetId?: string
  targetName?: string
  ipAddress?: string
  operationDetail?: string
  status?: LogStatus
  operationTime?: string
}

/** 操作日志分页查询。 */
export interface LogQueryRequest extends PageQuery {
  userId?: string
  userName?: string
  operationType?: string
  targetType?: string
  targetName?: string
  spaceId?: string
  status?: LogStatus
  searchText?: string
}

/** 空间分析通用请求；`spaceId` 保持字符串长整型。 */
export interface SpaceAnalysisRequest {
  spaceId: string
  queryPublic?: boolean
  queryAll?: boolean
}

/** 上传行为时间维度。 */
export type TimeDimension = 'day' | 'week' | 'month'

/** 用户上传行为分析请求。 */
export interface UserAnalysisRequest extends SpaceAnalysisRequest {
  userId?: string
  timeDimension?: TimeDimension
}

/** 空间使用状态。 */
export interface UsageAnalysis {
  usedSize: number
  /** 全站分析没有固定上限，后端会返回 null。 */
  maxSize?: number
  sizeUsageRatio?: number
  usedCount: number
  maxCount?: number
  countUsageRatio?: number
}

/** 图片分类分析。 */
export interface CategoryAnalysis {
  category: string
  count: number
  totalSize: number
}

/** 图片标签分析。 */
export interface TagAnalysis {
  tag: string
  count: number
}

/** 图片大小分布分析。 */
export interface SizeAnalysis {
  sizeRange: string
  count: number
}

/** 用户上传行为分析。 */
export interface UserAnalysis {
  period: string
  count: number
}

/** AI 生图任务状态：0 待生成、1 生成中、2 成功、3 失败、4 已放弃保存。 */
export interface AiTaskStatus {
  taskId: string
  status: 0 | 1 | 2 | 3 | 4
  imageUrl?: string
  pictureId?: string
  errorMsg?: string
  /** 保存后的目标空间信息，用于结果区展示。 */
  savedSpaceId?: string
  savedSpaceName?: string
  /** 保存后的审核状态：1 已通过、0 待审核。 */
  savedReviewStatus?: number
}

/** AI 生图提交参数。 */
export interface AiGenerateRequest {
  prompt: string
  width: number
  height: number
}

/** 管理后台 AI 生图任务日志。 */
export interface AiTaskLogVO {
  id: string
  userId: string
  userAccount?: string
  userName?: string
  originalPrompt: string
  optimizedPrompt?: string
  /** 0-待生成; 1-生成中; 2-成功; 3-失败; 4-已放弃 */
  status: 0 | 1 | 2 | 3 | 4
  imageUrl?: string
  pictureId?: string
  errorMsg?: string
  costTime?: number
  createTime?: string
  updateTime?: string
}

/** 管理后台 AI 生图任务日志查询。 */
export interface AiTaskLogQueryRequest extends PageQuery {
  userId?: string
  status?: number
  searchText?: string
}

/** 首页「06 数据」场景使用的站点统计（后端 Long 已归一化为数字）。 */
export interface SiteStats {
  /** 已通过审核的视觉素材数 */
  pictureCount: number
  /** 协作空间数 */
  spaceCount: number
  /** 累计成功下载次数 */
  downloadCount: number
  /** AI 成功生成次数 */
  aiGeneratedCount: number
}
