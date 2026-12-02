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

环境变量在 `frontend/.env.development` / `.env.production` 中：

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

## 验证

```bash
pnpm test        # Vitest 单元测试
pnpm lint        # ESLint
pnpm build       # vue-tsc + vite build
pnpm test:e2e    # Playwright
```

E2E 首次运行前执行 `pnpm test:e2e:install` 安装 Chromium 与 WebKit。Playwright 覆盖 P0 主路径（首页 → 图库 → 详情 → 登录 → 我的空间 → 创建空间 → 空间详情）、个人空间图片入口、admin 用户中心编辑，以及 390px 无横向滚动、reduced-motion 静态章节和键盘焦点可见性。

## P0 范围

- 电影感首页（六幕、reduced-motion 静态回退、头部登录/账户入口）
- 公共图库：搜索、分类/标签筛选、排序、分页与 URL 回放、以图搜图、按色搜图
- 图片详情：完整主图、元数据/OCR/AI 信息、下载与分享、日志埋点（mock 公开；真接口模式需登录）
- 注册 / 登录 / 会话恢复 / 登出、路由守卫与 403/404
- 我的空间：我创建的 / 我加入的、分页、创建空间（成功后留在 `/spaces`，R2）
- 空间详情：只读空间图片列表、分页、用量与创建者信息（入口为空间卡片）
- 管理后台用户中心：`/admin/users` 查看/搜索用户、编辑昵称/简介/头像/角色、新建与删除（最后一名管理员保护）
- 响应式布局与键盘/焦点可访问性；Mock/真接口由 `VITE_USE_MOCK` 切换

## Bundle / Arco

P0 保留 Arco 全量 CSS（`@arco-design/web-vue/dist/arco.css`），构建产物中约 **399 KB raw / 50 KB gzip**，是当前首屏最大的单一样式文件。P1 计划改用按需引入（`unplugin-vue-components` + `ArcoResolver`），只打包实际使用组件的样式，移除全量引入。P0 不做组件/样式删减。

## P1 / P2 后续

- P1：空间上传、成员管理、空间分析、AI 生成；Arco CSS 按需引入。
- P2：管理后台其余页面（空间/图片/流转/日志/分析）、图片流转审批、协作房间。

## 已知后端缺口

- 成员搜索接口 `GET /user/search?account=` 尚未实现，P1 成员邀请需要后端补齐。
- `backend/API.md` 的权限键仍写作大写 `PICTURE_VIEW` 等；前端以后端实际的小写冒号式键（如 `picture:view`、`picture:edit`）为准，文档待修正。
- 真实后端目前不可达（`localhost:8123`），P0 验收与 E2E 均在 mock 模式运行；后端恢复后需执行一次真接口契约对照，包括分页响应 `{ current, size, total, records }` 与字符串化 Long/计数的归一化。
