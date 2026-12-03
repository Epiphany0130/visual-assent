# LUMEN Frontend

Vue 3 + Vite + TypeScript 前端。开发模式默认使用 MSW 本地 mock（`VITE_USE_MOCK=true`）；切换为 `false` 时请求 `/api`，由 Vite 代理到 `http://localhost:8123`。

## 开发

要求 Node.js `>=22.12`（Vite 8 的最低版本），包管理器使用 [corepack](https://nodejs.org/api/corepack.html)：

```bash
corepack enable pnpm
pnpm install
pnpm dev
```

开发服务器监听 `http://127.0.0.1:5173`，`/api` 代理到 `http://localhost:8123`（含 WebSocket）。

## Mock 与真接口切换

环境变量在 `frontend/.env.development` / `.env.production` / `.env.real` 中：

| 变量 | 作用 |
| --- | --- |
| `VITE_USE_MOCK` | 开发环境默认 `true`，启动 MSW；`.env.production` 设为 `false`，走真实 `/api` |
| `VITE_API_BASE` | 请求基础路径，默认 `/api` |

`vite dev` 使用 `.env.development`，首屏会注册 `public/mockServiceWorker.js`。切换为真接口时把 `.env.development` 的 `VITE_USE_MOCK` 改为 `false`，并确保后端运行在 `localhost:8123`。

注意：`pnpm build && pnpm preview` 使用 `.env.production`，因此**不会**启动 MSW，也**没有** Vite 的 `/api` 代理。预览真实构建时需要后端与前端同源（或由部署层反向代理 `/api`），否则接口请求会 404。

真接口模式下图片详情 `/p/:id` 需要登录：`GET /picture/get/vo` 与分享/下载日志接口都要求会话，访客请求会收到 40100 并被全局处理器带回登录页（登录后回跳原详情）。Mock 模式为演示保留公开详情；图库在两种模式下都公开。会话恢复遇到网络/服务异常时，公共布局与工作台顶部会显示可重试提示条，重试开始时清空错误并在成功后自动隐藏。

mock 账号（密码均为 `12345678`）：

| 账号 | 角色 | 说明 |
| --- | --- | --- |
| `demo` | 普通用户 | 有私人/团队空间与公共图库素材 |
| `team` | 普通用户 | 团队空间主理人 |
| `admin` | 管理员 | 可进入后台用户中心 `/admin/users` |
| `banned` | 封禁用户 | 验证封禁态：登录页显示封禁提示且不跳转，账户菜单只提供登出，无法进入 `/spaces` |

P1 验收可使用 `demo` 登录后进入「Demo 私人空间」：上传、成员邀请、分析三个 tab 均可用；邀请时搜索 `team`。AI 页 `/ai` 登录后直接访问，生成完成后选择保存到公共图库/私有空间/团队空间，或放弃保存。

## 验证

```bash
pnpm test        # Vitest 单元测试
pnpm lint        # ESLint
pnpm build       # vue-tsc + vite build
pnpm test:e2e    # Playwright
```

E2E 首次运行前执行 `pnpm test:e2e:install` 安装 Chromium 与 WebKit。Playwright 覆盖 P0 主路径（首页 → 图库 → 详情 → 登录 → 我的空间 → 创建空间 → 空间详情）、个人空间图片入口、admin 用户中心编辑，以及 390px 无横向滚动、reduced-motion 静态章节和键盘焦点可见性。P1 验收脚本为 `tests/e2e/p1.spec.ts`，运行 `pnpm test:e2e tests/e2e/p1.spec.ts --project=desktop`。

如果默认 Playwright 缓存不可写、装不上 Chromium，`playwright.config.ts` 会让 desktop 项目自动回退到系统 Google Chrome；mobile/WebKit 仍使用 Playwright 浏览器。P1 脚本会跳过 mobile 项目，仅在 desktop 运行。

## P0 范围

- 电影感首页（六幕、reduced-motion 静态回退、头部登录/账户入口）
- 公共图库：搜索、分类/标签筛选、排序、分页与 URL 回放、以图搜图、按色搜图
- 图片详情：完整主图、元数据/OCR/AI 信息、下载与分享、日志埋点（mock 公开；真接口模式需登录）
- 注册 / 登录 / 会话恢复 / 登出、路由守卫与 403/404
- 我的空间：我创建的 / 我加入的、分页、创建空间（成功后留在 `/spaces`，R2）
- 空间详情：只读空间图片列表、分页、用量与创建者信息（入口为空间卡片）
- 管理后台用户中心：`/admin/users` 查看/搜索用户、编辑昵称/简介/头像/角色、新建与删除（最后一名管理员保护）
- 响应式布局与键盘/焦点可访问性；Mock/真接口由 `VITE_USE_MOCK` 切换

## Bundle / 性能

- 页面全部使用原生元素与 LUMEN 样式，未使用 Arco 组件；已移除 `@arco-design/web-vue/dist/arco.css` 全量样式（约 399 KB raw / 50 KB gzip）及 `styles/arco.scss`。
- `AnalysisChart` 的 ECharts 运行时改为异步 chunk（`echarts-runtime`，约 552 KB raw / 187 KB gzip），只在图表首次渲染时加载；分析页入口 chunk 保持约 7–9 KB。
- 路由组件均为懒加载；首页独立 chunk。

## P1 范围

| 路由 | 功能 |
| --- | --- |
| `/spaces` | 我创建的 / 我加入的空间、创建、编辑、删除 |
| `/spaces/:id` | 空间详情四个 tab（按权限显隐）：图片、上传、成员、分析 |
| `/ai` | Prompt 生图：≤500 字、优化描述、尺寸预设、3 秒轮询、生成后选择保存位置或放弃；不展示任何用户历史 |

- 上传：本地文件/URL/拖拽，逐张上传后填写名称/简介/分类/标签，单文件 10 MB、额度提示，提交后刷新图片与用量。
- 成员：按账号搜索、邀请、角色（viewer/editor/admin）、移除，最后一位管理员保护。
- 分析：用量、分类、标签、大小、上传行为五类图表，支持 day/week/month 切换与空态。
- 编辑/删除仅 owner/admin 可见；删除空间会级联删除空间内图片。

## P2 后续

- 管理后台其余页面（空间/图片/流转/日志/分析/生图日志）、图片流转审批、协作房间已完成。
- 图片上传会先做 AI 内容安全审核：安全图片自动通过，AI 标记的图片保持待审核；后台顶部提醒与「图片管理」红点会显示待审数/AI 标记数。图片管理支持勾选多张后批量通过/拒绝。
- ECharts 已拆为按需异步 chunk；Arco 全量 CSS 已移除。

## 真接口契约状态

2026-12-02 已完成一次真接口契约对照（详见 [`docs/contract/2026-12-02-real-api-contract.md`](../docs/contract/2026-12-02-real-api-contract.md)）：认证、用户、图片、空间、成员、流转、日志、分析、协作 WebSocket 均已在真实后端（`localhost:8123` / 临时 `8124`）逐项请求验证。前端对分页 `{ records, total, size, current, pages }`、字符串化 Long/计数、空间额度、分析计数与流转嵌套对象做了统一归一化。

真接口模式启动（`.env.development` 默认仍为 Mock，便于无后端演示；`.env.real` 固定 `VITE_USE_MOCK=false`）：

```bash
pnpm dev --mode real
```

## 已知后端缺口

| 缺口 | 前端处理 |
| --- | --- |
| ~~本机 COS 凭证 `InvalidAccessKeyId`~~ | 已配置有效 COS 凭证，文件/批量上传与 AI 结果入库均实测通过 |
| `POST /space/update` 仅管理员 | owner 编辑名称/描述走 `/space/edit`；后台额度调整仍走 `/space/update` |
| AI 无取消接口、无服务端历史 | 不提供取消；历史只存 localStorage |
| AI 文生图结果入库依赖 COS | 上传失败时任务以 `status=3` 返回失败原因，前端展示重试 |
| 批量上传无逐项进度百分比 | 前端按单文件调用 `/picture/upload/batch/files`，自行实现并发与逐项成功/失败状态 |
| 无普通用户个人流转历史接口 | 用户侧只在本地记住最近一次流转记录 ID 并查询单条状态，不提供历史列表 |

真接口下已修复并验证的差异：

- `GET /user/search?account=` 已由后端提供（登录后模糊搜索，最多 10 条）。
- 管理端图片列表 `/picture/list/page` 已改为返回 `Page<PictureVO>`，不再强制 `reviewStatus=已通过`，待审/拒绝/空间图片筛选可用。
- 权限键统一为小写冒号式：`picture:view`、`picture:upload`、`picture:edit`、`picture:delete`、`picture:transfer`、`spaceUser:manage`。
- 空间组合权限注解修复为显式拦截器校验：viewer 不能删除/编辑图片或查看成员，editor 可以上传/编辑/删除空间图片但不能流转。
- 流转审批与执行同事务，执行失败时保持待审核；批量上传全失败返回业务错误而不是空数组。
- WebSocket 的 `user.createTime` 改为 ISO-8601，未知消息类型返回 `ERROR` 而不是断连；握手失败不再无限重连。
- 颜色搜索非法值返回 `40000`；未知路由返回统一信封 `40400`；重复创建用户返回 `40000`。

## 策展台

从导航进入独立的「策展台」（`/curation`），输入一句需求，登录后生成看板。结果不足时可手动补相似图。在「我的空间 → 我的看板」重新打开保存的版式和批注。

默认开发模式使用演示数据，可用 `demo / 12345678` 登录体验。连接真实图库时，使用项目的真实 API 模式，在数据库执行 `backend/sql/create_table_curation_board.sql`，并配置现有 Spring AI 和生图服务。PNG 导出使用浏览器 Canvas，图片存储需对前端站点开放读取所需的 CORS。
