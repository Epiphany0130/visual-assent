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
  spaceId?: string
}

/** URL 上传请求：`spaceId` 为字符串长整型 ID。 */
export interface PictureUploadUrlRequest {
  fileUrl: string
  picName?: string
  spaceId: string
}

/** 本地文件批量上传请求字段；文件本身走 multipart `files`。 */
export interface PictureBatchUploadRequest {
  spaceId: string
  projectName?: string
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
