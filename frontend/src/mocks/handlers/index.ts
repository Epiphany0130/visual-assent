import { authHandlers } from './auth'
import { logHandlers } from './logs'
import { pictureHandlers } from './pictures'
import { spaceHandlers } from './spaces'

/** 全部 P0 mock handler；测试与浏览器 worker 共用同一份。 */
export const handlers = [...authHandlers, ...pictureHandlers, ...spaceHandlers, ...logHandlers]
