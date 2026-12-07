import { aiHandlers } from './ai'
import { authHandlers } from './auth'
import { collabHandlers } from './collab'
import { creditHandlers } from './credits'
import { curationHandlers } from './curation'
import { logHandlers } from './logs'
import { pictureHandlers } from './pictures'
import { siteHandlers } from './site'
import { spaceHandlers } from './spaces'
import { transferHandlers } from './transfers'
import { userHandlers } from './users'

/** 全部 P0/P1/P2 mock handler；测试与浏览器 worker 共用同一份。 */
export const handlers = [
  ...authHandlers,
  ...pictureHandlers,
  ...spaceHandlers,
  ...transferHandlers,
  ...userHandlers,
  ...logHandlers,
  ...aiHandlers,
  ...curationHandlers,
  ...creditHandlers,
  ...siteHandlers,
  ...collabHandlers
]
