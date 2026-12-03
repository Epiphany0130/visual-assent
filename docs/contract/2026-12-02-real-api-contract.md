# 6.2 真接口契约对照记录

- 日期：2026-12-02
- 后端：`http://localhost:8123/api`（真实运行实例），修复验证使用临时实例 `http://localhost:8124/api`
- 前端：`VITE_USE_MOCK=false`，`VITE_API_BASE=/api`（使用 `frontend/.env.real` / `pnpm dev --mode real`）
- 账号：`demo` / `team` / `admin` / `banned`，密码均为 `12345678`
- 数据：通过真实接口创建团队空间、成员、流转与日志；图片记录直接写入数据库模拟已上传素材（COS 凭证失效，无法走真实上传）

## 1. 全局契约

| 项目 | 实际行为 | 前端适配 |
| --- | --- | --- |
| 信封 | `{ code, data, message }`，成功 `code=0`，成功 message 为 `"ok"` | 统一解包，非信封响应抛 `ApiError(-1)` |
| Long | `id`、`userId`、`spaceId`、`total`、`current`、`size`、`maxSize`、`maxCount`、分析 `count` 等全部序列化为字符串 | 保留 ID 字符串；计数/额度在 API 层归一化为 `number` |
| 分页 | `data = { records, total, size, current, pages }`；没有 `pageSize`；`total/current/pages` 为字符串 | `normalizePage` 兼容 `size`/`pageSize` 并转数字 |
| 日期 | REST 与修复后的 WebSocket 均为 ISO-8601，如 `2026-12-02T15:47:55.000+00:00` | 直接交给 `Date` 解析 |
| 权限键 | `picture:view`、`picture:upload`、`picture:edit`、`picture:delete`、`picture:transfer`、`spaceUser:manage` | 与前端权限判断一致 |
| 错误码 | `40000` 参数、`40100` 未登录/会话过期、`40101` 无权限、`40300` 禁止访问、`40400` 不存在、`50000` 系统异常、`50001` 操作失败 | 展示后端 `message`；40100 触发登录跳转；40300 封禁提示 |
| 未知路由 | 修复前返回 Spring 默认 404 JSON（无信封）；修复后 `{ code:40400 }` | 不再出现“响应格式异常” |

## 2. 认证

| 场景 | 实际返回 |
| --- | --- |
| 登录成功 | `code=0`，`LoginUserVO`，`Set-Cookie: SESSION=...; Path=/api; HttpOnly; SameSite=Lax` |
| `/user/get/login` | 未登录/会话过期：`40100`；有效会话返回同一 `LoginUserVO` |
| 登出 | `code=0, data=true`；之后 `/user/get/login` 返回 `40100` |
| 会话过期 | 伪造/失效 SESSION 返回 `40100`（message 可能是“未登录”或“未能读取到有效 token”） |
| 封禁登录 | `40300` + 封禁文案（真实后端不返回 200 用户体） |
| 密码错误 | `40000` + “密码错误” |
| 注册重复/不一致/过短 | 均为 `40000` + 可读文案 |

## 3. 用户

| 接口 | 实际结果 |
| --- | --- |
| `POST /user/list/page/vo` | 管理员可用；分页字段 `records/total/size/current/pages`；`id` 字符串 |
| `POST /user/add` | 返回新用户 ID 字符串；重复账号修复前 `50000`，修复后 `40000` + “账号重复” |
| `POST /user/update` | `data=true`；封禁用户时服务端吊销空间会话 |
| `POST /user/delete` | 逻辑删除，`data=true`；再查 `40400` |
| `GET /user/search?account=` | 修复前 404；现已实现：需登录，账号模糊匹配，最多 10 条，返回 `UserVO[]` |
| `GET /user/get` | 管理员返回完整 `User`（含密码哈希），仅管理端使用；普通用户走 `/user/get/vo` |

## 4. 图片

| 接口 | 实际结果 |
| --- | --- |
| `POST /picture/list/page/vo` | 公共图库强制 `reviewStatus=1` 且 `spaceId=null`；空间列表需 `picture:view`；返回 `Page<PictureVO>` |
| `POST /picture/list/page` | 修复前强制覆盖为已通过且返回实体；修复后返回 `Page<PictureVO>`，可按待审/拒绝/空间筛选 |
| `GET /picture/get/vo` | 返回主图、标签数组、`user`、`permissionList`；团队空间返回完整权限，公共图库非管理员权限为空 |
| `POST /picture/review` | `data=true`；重复审核同一流转/图片有业务错误 |
| `POST /picture/update` | 名称/简介/分类/标签更新成功；`tags` 以数组返回 |
| `POST /picture/delete` | 逻辑删除；已删记录再查 `40400`；COS 清理失败不再影响删除结果 |
| `POST /picture/upload` | COS 返回 `InvalidAccessKeyId`；代码已给出可操作错误“对象存储访问被拒绝，请检查 COS 凭证配置” |
| `POST /picture/upload/url` | 同上，失败信息来自 COS |
| `POST /picture/upload/batch` | 依赖 COS，本环境不可完成 |
| `GET /picture/search/image` | 需登录；仅 http/https 公网图片；COS 返回 JSON，已修复原按 XML 解析导致永远空结果的问题 |
| `POST /picture/search/color` | 公共图库可匿名；使用 CIEDE2000 色差阈值 22；非法颜色返回 `40000` |
| 批量上传边界 | Spring multipart 上限 10 MB；前端同样按 10 MB 校验 |

## 5. 空间与成员

| 接口 | 实际结果 |
| --- | --- |
| `POST /space/add` | 普通用户只能创建免费版；付费等级返回 `40101` “无权限创建指定级别的空间” |
| `GET /space/get/vo` | 返回 `maxSize/maxCount/totalSize/totalCount` 字符串；团队空间权限列表完整 |
| `POST /space/list/page/vo` | 分页结构同上；`permissionList` 为空数组（详情页才有权限） |
| `POST /space/list/page` | 管理员可用；返回空间字段，额度为字符串 |
| `POST /space/edit` | owner/管理员可改名称/描述，`data=true` |
| `POST /space/update` | 仅管理员；普通 owner 返回 `40101`。前端 owner 编辑已改走 `/space/edit` |
| `DELETE /space/delete` | owner/管理员可删；级联删除空间、图片、成员 |
| `GET /space/list/level` | `maxSize/maxCount` 字符串；三个等级实际为 2000/20000/100000 张 |
| `POST /spaceUser/list` | 需要 `spaceUser:manage`；返回成员与嵌套 `user/space` |
| `POST /spaceUser/add` | 返回成员记录 ID 字符串（不是 boolean） |
| `POST /spaceUser/edit` / `delete` | `data=true`；最后一位管理员保护由前端提示，后端未单独限制 |
| `POST /spaceUser/list/my` | 返回我加入的团队空间成员记录 |

## 6. 流转

| 场景 | 实际结果 |
| --- | --- |
| 发起流转 | 返回流转记录 ID 字符串；源图片会被自动审核通过（`管理员自动过审`） |
| `GET /picture/transfer/get/vo` | 返回嵌套 `picture/sourceSpace/targetSpace/user`，全部 Long 为字符串 |
| 待审队列 | `/picture/transfer/review/list/page/vo` 强制 `reviewStatus=0`，管理员可用 |
| 全部记录 | `/picture/transfer/list/page/vo` 支持筛选，分页结构同上 |
| 通过/拒绝 | `data=true`；拒绝时写入 `reviewMessage` |
| 重复审核 | `50001` + “该记录已审核” |
| 失败原因 | 前端直接展示后端 `message`；拒绝时前端强制填写意见 |

## 7. 日志

| 场景 | 实际结果 |
| --- | --- |
| `POST /log/list/page/vo` | 管理员可用；多条件（operationType/status/searchText 等）生效 |
| `GET /log/get/vo` | 返回 `operationDetail` 原始 JSON 字符串或 `null`；不存在 `40400` |
| 分享/下载埋点 | `data=true`；操作类型由后端强制 |
| 操作对象 | 登录、创建空间、成员变更、编辑、审核、流转等均落日志 |

## 8. 分析

| 接口 | 实际结果 |
| --- | --- |
| `/space/analyze/usage` | 空间分析返回额度与比例；全站 `queryAll=true` 时 `maxSize/maxCount/ratio` 为 `null` |
| `/space/analyze/category` | `count/totalSize` 为字符串 |
| `/space/analyze/tag` | `count` 为字符串 |
| `/space/analyze/size` | `count` 为字符串；固定四个区间 |
| `/space/analyze/user` | `count` 为字符串，支持 day/week/month |
| `/space/analyze/rank` | 管理员可用；返回 `Space[]`（`totalSize` 字符串），未排序时前端自行按容量排序 |
| 权限 | 未登录 `40100`；普通用户访问他人空间 `40101`；全站分析仅管理员 |

## 9. 协作 WebSocket

- 地址：`ws://host/api/ws/picture/edit?pictureId=...`，握手校验 Cookie 会话、图片存在、团队空间与 `picture:edit`。
- 客户端 `ENTER_EDIT` / `EXIT_EDIT` / `EDIT_ACTION` 与后端枚举一致；`ZOOM_IN/ZOOM_OUT/ROTATE_LEFT/ROTATE_RIGHT` 一致。
- 服务端消息 `type/message/editAction/user`；`user.id` 为字符串。
- 修复前 `user.createTime` 是数字时间戳（自建 ObjectMapper 未复用全局配置），修复后为 ISO-8601。
- 修复前未知 `type` 抛异常导致无响应/断连，修复后返回 `ERROR` 消息。
- 握手被拒绝（未登录/无权限/非团队空间）只触发 close 不触发 open；前端修复后进入 `unavailable`，不再无限重连。
- 修复前新加入者看不到当前编辑者、抢锁失败者也不知道谁在编辑；修复后新连接和抢锁失败都会收到当前编辑者的 `ENTER_EDIT` 状态。
- 实测双客户端：加入 INFO、抢锁失败回显、动作广播、退出、离开均符合预期；第二个客户端进入后显示“Demo 用户 正在编辑”。

## 10. AI

| 场景 | 实际结果 |
| --- | --- |
| `POST /ai/generate/prompt/optimize` | 正常返回 `optimizedPrompt`；模型已从不可用的 `mimo-v2.5` 切到 `mimo-v2.6-pro` |
| `POST /ai/generate/image` | 返回任务 ID 字符串，任务状态 0/1/2/3/4；成功后不自动入库 |
| `GET /ai/generate/task/{id}` | `taskId` 字符串；生成成功时 `imageUrl`（未入库），保存后返回 `pictureId`；失败时 `errorMsg` |
| 结果入库 | 依赖 COS；本环境上传失败，任务以 `status=3, errorMsg=上传失败` 结束 |

## 11. 发现并修复的问题

| # | 问题 | 修复 |
| --- | --- | --- |
| 1 | `/user/search` 不存在，成员邀请真接口 404 | 后端新增搜索接口；前端已有调用与 Mock |
| 2 | 管理员图片列表强制 `reviewStatus=已通过`，待审/拒绝筛选失效 | `/picture/list/page` 返回 `Page<PictureVO>` 且不再覆盖筛选；前端管理页改用该接口 |
| 3 | owner 编辑空间走管理员 `/space/update`，真接口 40101 | `spaceApi.update` 改走 `/space/edit`；Mock 拆分 update/edit |
| 4 | 分页 `size` 与 `pageSize`、字符串化计数/额度/分析值 | 新增 API 归一化层，页面拿到数字；ID 保持字符串 |
| 5 | 封禁登录真实返回 40300，前端只当作普通错误 | 登录页识别 40300 展示封禁提示 |
| 6 | 颜色搜索非法值抛 `NumberFormatException` → 50000 | 后端校验返回 40000；图片脏数据跳过 |
| 7 | 未知路由返回 Spring 默认 404（无信封） | 全局异常处理返回 `40400` 信封 |
| 8 | 重复创建用户触发数据库唯一索引 → 50000 | 创建前校验账号重复，返回 40000 |
| 9 | WS 自建 ObjectMapper 导致日期为时间戳 | 复用 Spring `ObjectMapper` |
| 10 | WS 未知消息类型抛异常，无 ERROR 响应 | 未知类型返回 ERROR，不断连 |
| 11 | WS 握手失败后前端无限重连 | 未 open 的 close 进入 `unavailable` |
| 12 | COS 凭证失效时上传只提示“上传失败” | 401/403 返回可操作提示 |
| 16 | 删除图片/空间时 COS 清理失败导致数据库已删除但接口返回 50000 | 对象存储清理失败改为告警日志，数据库删除结果正常返回 `true` |
| 13 | AI 模型 `mimo-v2.5` 已不被服务端支持，后端测试失败 | 配置切到 `mimo-v2.6-pro`，文本/视觉连接测试通过 |
| 14 | API 文档分页形状、权限键、`/user/search`、WS 协议与实现不一致 | 更新 `backend/API.md` |
| 15 | 协作新加入者/抢锁失败者不知道当前编辑者 | 服务端补发当前编辑者的 `ENTER_EDIT` 状态 |
| 17 | 后端 `editor` 角色多给了 `picture:transfer`，与 API 文档和前端 Mock 不一致 | 权限配置改为 editor 不含流转，流转仅 admin |

## 12. 剩余已知缺口

| 缺口 | 原因/处理 |
| --- | --- |
| ~~文件/URL 上传、批量抓取、AI 结果入库不可用~~ | 2026-12-03 已配置有效 COS 凭证并实测通过 |
| AI 无取消、无服务端历史 | 后端未提供；前端按设计只存 localStorage |
| 批量上传无逐项进度 | 后端一次请求返回数组；前端按单文件并发调用 |
| 无普通用户个人流转历史列表 | 后端未提供；前端只保存最近一次流转 ID 并回查 |
| `/space/list/page` 仍返回实体而非 VO | 前端已归一化额度字段；owner 名称回退 userId，不影响功能 |

## 13. 验证

- 后端：`cd backend && mvn test`（8 个测试通过，含 MiMo 文本/视觉连接测试）
- 前端单测：`cd frontend && ./node_modules/.bin/vitest run`（50 个文件、315 个测试通过；新增归一化与 WS 握手测试）
- 前端类型检查：`./node_modules/.bin/vue-tsc -b` 通过
- 前端 Mock 模式全量 E2E：`playwright test`（desktop + mobile/WebKit），39 通过、5 个按设计跳过（P1/P2 仅桌面端、首页桌面几何）；包含 390px 无横向滚动、reduced-motion、键盘焦点
- 真接口 UI 冒烟（`VITE_USE_MOCK=false`，真实后端 8123）：登录、公共图库、空间列表、成员搜索、空间分析、管理端待审图片筛选、用户、日志、空间、全站分析全部通过，浏览器无 pageerror/console error。
- 真接口批量上传：两个文件分别显示独立失败原因，验证逐项结果。
- 真接口协作房间双客户端：连接、进入编辑、新加入者看到当前编辑者均通过。

## 14. 2026-12-03 优先级复核

### 必须修

| 项 | 结果 |
| --- | --- |
| 登录 | 有效会话 `200/0`；会话过期/伪造 `40100`；封禁登录 `40300`；登出后 `40100` |
| 权限 | 修复组合注解未生效问题：新增显式 `SpacePermissionInterceptor`，viewer 不能再查看成员列表、删除/编辑图片；editor 可上传/编辑/删除空间图片，但不能流转 |
| 分页 / Long ID | `/user/list/page/vo` 返回 `current="1"`、`size="2"`、`total="5"`，首个 `id="1"`；前端归一化为数字/字符串 |
| 图片核心 CRUD | 列表、详情、编辑、删除、上传权限边界通过；viewer `40101`，editor `0`；文件上传成功被 COS 外部凭证阻塞 |
| 空间核心 CRUD | 创建、owner 编辑 `/space/edit`、管理员额度 `/space/update`、详情、级联删除通过；额度字段为字符串，前端归一化；系统管理员可编辑/删除他人团队空间图片 |
| 流转审批 | 通过、拒绝、重复审核 `50001`、非法状态 `40000`、不存在 `40400`；执行失败（图片已删）返回 `40400` 且记录仍为待审核；空间 admin 可发起流转，editor 不可 |

### 后端补充

- `GET /user/search?account=`：登录后模糊搜索，最多 10 条，返回脱敏 `UserVO[]`。
- 批量上传 `POST /picture/upload/batch/files`：`projectName` 可省略（默认“未命名项目”）；`spaceId` 会继续传给单文件上传；全部失败时返回 `50001` + 首个失败原因，不再返回 200 空数组。
- 流转审核 `reviewTransfer` 增加事务：审核更新与执行流转同事务，执行失败回滚审核状态。
- 流转详情 `/picture/transfer/get/vo` 增加登录校验，匿名返回 `40100`。
- WS 拒绝握手显式返回 HTTP 403。

### 实测

| 项 | 证据 |
| --- | --- |
| 协作 WS | 匿名/无权限握手 `403`；双客户端进入编辑，新加入者收到“Demo 用户正在编辑”；未知消息返回 `ERROR`；时间为 ISO-8601 |
| 批量上传逐项结果 | 真接口 UI 同时上传 `p01.jpg` 与 11 MB 文件：队列分别显示“对象存储访问被拒绝，请检查 COS 凭证配置”和“文件超过 10 MB”，互不影响；前端并发队列单测覆盖部分成功/失败 |
| 审批失败分支 | 图片在审核前被删除：`reviewStatus=1` 审核返回 `40400`，随后查询记录仍为 `reviewStatus=0`，未出现“已通过但未流转” |

### 修复清单增量

| # | 问题 | 修复 |
| --- | --- | --- |
| 18 | `@SaSpaceCheckPermission` 组合注解在 Sa-Token 1.39 下未生效，viewer 可删图片/查看成员 | 新增 `SpacePermissionInterceptor` 显式校验 |
| 19 | 团队 editor 有 `picture:upload` 但服务层只允许 owner 上传 | 上传改用 `SpaceUserAuthManager` 权限判断 |
| 20 | 批量上传忽略 `spaceId`、强制 `projectName`、全部失败仍返回 200 空数组 | 透传 spaceId、projectName 默认值、全失败抛业务错误 |
| 21 | 空间 admin 被硬编码 owner 判断挡住流转；审核失败会留下“已通过”记录 | 流转权限改用权限列表；审核加事务 |
| 22 | `/picture/edit` 硬编码 owner 判断，团队 editor 无法编辑 | 移除硬编码，按 `picture:edit` 权限判断 |
| 23 | WS 拒绝握手返回 200 而非文档约定的 403 | 显式设置 `HttpStatus.FORBIDDEN` |
| 24 | 重复创建同类型空间提示“私有空间”（团队空间也如此） | 按空间类型生成提示 |
| 25 | 系统管理员在他人团队空间没有权限，后台图片管理无法编辑/删除团队图片 | `StpInterfaceImpl` 与 `SpaceUserAuthManager` 对系统管理员直接返回全部空间权限 |

### 可记录后置

- 个人流转历史：后端无列表接口，前端仅保存最近一次流转 ID。
- AI 服务端历史 / 取消：后端未提供，前端只保留 localStorage。
- Arco 全量 CSS 已移除（页面未使用 Arco 组件）；ECharts 已拆为图表首次渲染时加载的异步 chunk。

## 15. 2026-12-03 后置优化

| 项 | 结果 |
| --- | --- |
| ECharts | `AnalysisChart` 的 ECharts 运行时拆为 `echarts-runtime` 异步 chunk（约 552 KB raw / 187 KB gzip），仅图表首次渲染时加载；分析页路由 chunk 约 7–9 KB |
| Arco CSS | 页面未使用任何 Arco 组件，移除 `@arco-design/web-vue/dist/arco.css` 与 `styles/arco.scss`（约 399 KB raw / 50 KB gzip） |
| 协作断线重连 | 真实后端进程重启后：房间显示断开 → 后端恢复 → 点击“重新连接”成功；另一客户端继续显示“Demo 用户 正在编辑”，锁身份未丢失 |

验证：前端 315 个单测、`vue-tsc -b`、`vite build`、全量 Playwright 39 passed / 5 个按设计跳过。


## 16. 2026-12-03 COS 凭证补齐

- 更新生产后端 `cos.client.secretId` / `cos.client.secretKey`，重启 `visual-assets.service`
- 实测文件上传：返回 `PictureVO`，COS 原图 `200`，缩略图、标签、主色、AI 分析均写入
- 实测批量上传：2 个文件带 `spaceId` / `projectName` 成功入库
- 实测 AI 生图：任务 `status=2` 只返回 COS 临时 `imageUrl`；调用 `/ai/generate/task/{id}/save` 后才生成 `pictureId`，`/discard` 会把状态置为 4 并清理临时图。
- 验证数据已清理，公共图库恢复为 120 张
