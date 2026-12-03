# Design

## Context

后端已完整实现（用户、图片、空间、成员、流转、AI、日志、分析、WebSocket 协作），前端为零。接口契约来自 `backend/API.md`，权限键以 `backend/src/main/resources/biz/spaceUserAuthConfig.json` 与 `SpaceUserPermissionConstant` 为准。首页视觉方向已在 `add-cinematic-home-prototype` 中确认：近黑底、暖白字、电光青柠强调、6 幕钉住式滚动。

本 change 覆盖 P0/P1/P2 的全部前端需求。P0 交付可独立演示的图库与登录链路，P1 补空间工作台与 AI，P2 补后台、流转与协作。

## Goals / Non-Goals

**Goals:**

- 一个 `frontend/` 工程承载三种布局：访客、工作台、管理后台。
- Mock 优先：没有后端也能完整演示 P0–P2；切真接口不改页面代码。
- 视觉连续：首页用完整电影语言，应用内用同一套 tokens 的"降噪版"。
- 权限精确：所有写操作按 `permissionList` 与 `userRole` 控制，不靠角色猜测。
- 阶段可交付：P0/P1/P2 各自能独立运行、独立演示、独立验收。

**Non-Goals:**

- 不修改后端代码；唯一新增依赖是成员选择器需要的用户搜索接口。
- 不做 SSR / SEO / PWA / 国际化。
- 不做真正的图片编辑落盘；协作房间只同步预览。
- 不做移动端管理后台的完整适配，后台以桌面为主。
- 不做支付、通知、邮件等后端不存在的能力。

## Decisions

### D1. 技术栈

Vue 3.5 + Vite + TypeScript + Pinia + Vue Router 4 + Arco Design Vue。样式使用 SCSS + CSS 变量，不引 Tailwind，避免与组件库的原子类冲突。请求用 Axios，图表用 ECharts，首页动效用 GSAP + ScrollTrigger + Lenis。

理由：与 Spring Boot 后端、中文资料和现有项目脉络一致；Arco 提供表单、表格、弹窗、上传等后台刚需组件，暗色主题可通过 CSS 变量覆盖。

替代方案：React + shadcn/ui 控制力更强，但表单/表格需要更多自建；Naive UI 主题灵活，但后台组件不如 Arco 完整。均作为备选，不采用。

### D2. 工程结构

```
frontend/
  public/
    mock/pictures/           本地示例图，保证断网可演示
    mockServiceWorker.js     MSW worker
  src/
    api/                     client.ts、modules/*.ts、types.ts
    components/              base/（按钮、空态、骨架、错误、确认框）、business/
    layouts/                 PublicLayout、WorkspaceLayout、AdminLayout
    mocks/                   browser.ts、handlers/*.ts、data/*.ts
    router/                  index.ts、guards.ts
    stores/                  user.ts、spaces.ts、gallery.ts、ai.ts
    styles/                  tokens.css、base.scss、arco-override.scss
    views/
      public/                HomeView、GalleryView、PictureDetailView、LoginView、RegisterView
      workspace/             SpacesView、SpaceDetailView、AiView、CollabRoomView
      admin/                 AdminUsersView、AdminPicturesView、AdminSpacesView、AdminTransfersView、AdminLogsView、AdminAnalyzeView
    App.vue
    main.ts
  vite.config.ts
  .env.development / .env.production
```

### D3. 路由表

| 路径 | 布局 | 访问 | 阶段 |
|------|------|------|------|
| `/` | Public | 访客 | P0 |
| `/gallery` | Public | 访客 | P0 |
| `/p/:id` | Public | 访客 | P0 |
| `/p/:id/room` | Workspace | 登录 + `picture:edit` | P2 |
| `/login` `/register` | Public | 访客 | P0 |
| `/spaces` | Workspace | 登录 | P0 |
| `/spaces/:id` | Workspace | 登录 + 空间权限 | P1 |
| `/ai` | Workspace | 登录 | P1 |
| `/admin/users` | Admin | `userRole = admin` | P2 |
| `/admin/pictures` | Admin | admin | P2 |
| `/admin/spaces` | Admin | admin | P2 |
| `/admin/transfers` | Admin | admin | P2 |
| `/admin/logs` | Admin | admin | P2 |
| `/admin/analyze` | Admin | admin | P2 |
| `/:pathMatch(.*)*` | Public | 访客 | P0 |

路由 `meta` 声明 `requiresAuth`、`requiresAdmin`、`phase`。所有页面组件懒加载；首页单独 chunk，避免 GSAP 进入首屏主包。空间详情 tab 用 query 参数（`?tab=pictures|upload|members|analyze`），保证刷新和分享可回放。

### D4. 主题与两套节奏

`styles/tokens.css` 定义 demo 已确认的 tokens：`--night #0A0B0D`、`--charcoal #16181C`、`--ash #24272D`、`--bone #ECE6DC`、`--haze #9A958C`、`--dusk #E8894A`、`--ember #B8532A`、`--volt #C8FF2E`。字体：Barlow Condensed 800 用于英文/数字，系统中文字体 900 用于中文标题，Manrope 正文，IBM Plex Mono 标签。

- 首页：完整电影语言（黑边、字幕、钉住、打字机、进度轨），迁移 `prototype/cinematic-home.html` 的视觉与时间轴。
- 应用内：同一套 tokens，去掉 pin / 打字机 / 全屏叙事；用编辑式排版、细边框、轻微过渡。
- Arco：覆盖 `--primary-6` 等主色为 `--volt`，背景、边框、圆角映射到 tokens；只使用必要的组件，避免默认观感。
- `prefers-reduced-motion`：首页降级为静态章节，应用内禁用非必要动画。

### D5. 请求层与类型

- Axios 实例 `baseURL = import.meta.env.VITE_API_BASE ?? '/api'`，`withCredentials: true`。
- 响应拦截器：`code === 0` 返回 `data`；非 0 抛业务错误；`401` / 会话失效清空 user store 并跳登录，带 `redirect`。
- 所有 Long 类型在 TS 中声明为 `string`，禁止 `Number(id)`。
- 请求层对公共列表 `pageSize` 做 20 上限钳制；上传 `multipart/form-data`；下载直接使用图片 URL。
- 错误模型：`{ code, message, type }`，UI 统一 toast / inline error / 403 页面。
- 类型从 `API.md` 与 VO 字段推导，集中在 `api/types.ts`；mock handler 复用同一类型，保证契约一致。

### D6. Mock 策略

- MSW v2：`src/mocks/browser.ts` 启动 worker，`VITE_USE_MOCK=true` 时启用；生产构建不注册。
- handler 覆盖 P0–P2 实际用到的所有路径：用户、图片分页/详情/搜索/上传、空间分页/详情/创建、成员、分析、AI、流转、日志、管理员列表与审核。
- Mock 数据：约 40 张图片、8 个空间、3 个用户（普通/团队管理员/全局管理员），标签与分类来自 `tag_category`，日志与流转记录由数据生成器产生。
- 图片放 `public/mock/pictures/`，本地加载；每张图带名称、分类、标签、尺寸、主色、OCR/AI 示例。
- 登录态：mock 下用 localStorage 保存 `mock-session`；`/user/get/login` 读取它；登出清除。真接口仍走 Cookie，页面代码不感知。
- 可重复的错误场景：特殊账号（如 `error@demo`）触发 500，或通过请求参数 `?mockError=1`；用于演示错误态。
- 契约漂移防线：handler 与真实 API 共用 TS 类型；P0 完成后用真接口对一遍关键响应（后端恢复时）。

### D7. 认证与权限

- 启动时调用 `/user/get/login` 恢复会话；请求失败按"访客"处理，不阻塞页面。
- 守卫：`requiresAuth` 未登录跳 `/login?redirect=...`；`requiresAdmin` 非 admin 显示 403。
- 权限判断：`hasPermission(permissionList, key)`，键为 `picture:view`、`picture:upload`、`picture:edit`、`picture:delete`、`picture:transfer`、`spaceUser:manage`。
- 角色：`user` / `admin` / `ban`；`ban` 用户按未授权处理。
- 成员选择器依赖后端新增 `GET /user/search?account=`；真接口未就绪时，真实模式降级为输入 `userId`，Mock 模式使用搜索选择器。

### D8. 公共图库

- 响应式网格/瀑布流，`pageSize` 20，触底加载；保留滚动位置。
- 搜索状态同步到 URL：`q`、`category`、`tags`、`sort`、`page`；浏览器前进/后退可回放。
- 搜索模式：文本、按色、以图搜图；以图搜图在独立面板中提交文件并展示相似结果。
- 详情页：大图 + 元数据 + OCR/AI 分组；缺失字段隐藏；图片失败给兜底面板。
- 下载：优先 `fetch` → `blob` → 触发下载；COS 跨域失败时回退到新窗口打开原图。下载/分享后调用对应日志接口。
- 权限动作按 `PictureVO.permissionList` 渲染；删除/流转等破坏性动作二次确认。

### D9. 空间工作台

- 我的空间：`owned` 用空间分页按 `userId` 过滤；`joined` 用 `/spaceUser/list/my`；两个视图分别空态。
- 创建空间：名称/描述/等级/类型；等级额度来自 `/space/list/level`；创建后跳详情。
- 空间详情：头部显示用量、等级、成员数；四个 tab 按 `permissionList` 显隐。
- 上传：单文件、URL、批量文件三种入口；批量队列并发 3；每项独立状态（等待/上传中/成功/失败/超限）；10 MB 限制；批量带 `projectName`；完成后刷新列表并更新用量。
- 成员：按账号搜索 → 选择用户 → 选角色；修改角色、移除成员；前端阻止移除最后一位空间管理员。
- 分析：ECharts 展示用量、分类、标签、尺寸、上传行为；空数据给空态；行为分析支持 day/week/month。
- 编辑/删除：仅 owner 或 admin；删除提示级联删除图片。

### D10. AI 生图

- 页面登录后可用；Prompt ≤500 字；优化结果可一键替换。
- 尺寸预设 1024×1024、1024×768、768×1024、1280×720；提交后禁用重复提交。
- 轮询间隔 3 秒，终态停止；离开页面清理定时器。
- 结果明确写"已存入公共图库"；有 `pictureId` 时给详情链接；无 `pictureId` 时提示仍在入库。
- 本地历史（localStorage）记录最近任务；服务端无历史接口，不做跨设备同步。
- 后端没有取消接口，UI 不提供"取消生成"。

### D11. 管理后台

- 统一表格页模式：筛选栏 + 分页表格 + 详情抽屉/弹窗；分页上限 20。
- 用户：筛选、创建（默认密码提示）、编辑资料、改角色（user/admin/ban）、删除。
- 图片：筛选、详情、编辑、删除、审核（通过/拒绝 + 意见）、批量抓取。
- 空间：筛选、编辑额度/等级、删除（级联提示）。
- 流转：待审队列 + 全部记录 + 审批。
- 日志：多条件筛选、详情抽屉、`operationDetail` JSON 格式化。
- 分析：排行 topN、用量、上传行为、时间维度。
- 后台为桌面优先；窄屏保留可用性但不对齐移动端体验。

### D12. 流转

- 入口在图片详情/空间图片列表；需要 `picture:transfer`。
- 目标空间：公共图库 + 当前用户可访问的空间，排除源空间；可搜索。
- 提交后显示待审核状态与流转记录 ID；用户侧不提供完整历史（后端只有管理员列表）。
- 审批只在管理后台（全局管理员）；通过后图片移动到目标空间，拒绝保持原状。
- 失败边界：目标空间被删、配额满、图片不存在，展示后端原因。

### D13. 协作编辑

- 路由 `/p/:id/room`；进入前校验登录与 `picture:edit`。
- WS 地址：`/api/ws/picture/edit?pictureId=...`（随 `/api` 代理，Vite 配置 `ws: true`）。
- 握手约束：登录、图片存在、公共图片或**团队空间**图片、`picture:edit`；私有空间图片不提供入口。
- 客户端消息：`{ type: 'ENTER_EDIT' | 'EXIT_EDIT' | 'EDIT_ACTION', editAction?: 'ZOOM_IN' | 'ZOOM_OUT' | 'ROTATE_LEFT' | 'ROTATE_RIGHT' }`。
- 服务端消息：`{ type: 'INFO' | 'ERROR' | 'ENTER_EDIT' | 'EXIT_EDIT' | 'EDIT_ACTION', message, editAction?, user? }`。
- 锁：只有编辑者可发动作；服务端只向其他客户端广播动作，本地做乐观更新。抢锁无确认时进入只读，等后续动作/退出消息揭示编辑者。
- 连接断开显示重连；后端没有心跳接口，依赖连接关闭事件，不做应用层 ping。
- 明确"预览不落盘"；离开房间不改变原图。

### D14. 后端依赖与已知缺口

| 缺口 | 影响 | 处理 |
|------|------|------|
| `API.md` 权限键为大写，代码是小写冒号式 | 前端权限判断错误 | 以 `SpaceUserPermissionConstant` 为准，API.md 后续修正 |
| 无普通用户搜索接口 | 空间管理员无法按账号加人 | 新增 `GET /user/search?account=`；未就绪时真实模式降级为输入 userId，Mock 提供搜索 |
| 流转列表仅 admin | 普通用户看不到个人流转历史 | P2 只做全局管理员审批；用户侧只展示当前单据状态 |
| AI 生图无 `spaceId` | 生成图只能进公共图库 | UI 明确提示；空间归属作为后续增强 |
| WS 加入时不发当前编辑者 | 新加入者不知道谁持有锁 | 先显示"有人正在编辑"，收到动作/退出消息后补名字 |
| 协作仅支持公共/团队空间 | 私有空间图片不能进房间 | 入口按空间类型隐藏，规格已写明 |
| COS 图片跨域下载 | `fetch` 下载可能失败 | 回退到新窗口打开原图；下载日志仍记录 |
| 公共列表 `pageSize` 上限 20 | 不能一次拉全量 | 触底加载 + 分页 |

### D15. 测试

- Vitest：请求层解包/错误/ID 字符串、权限判断、URL 状态编解码、上传队列、AI 轮询。
- MSW 驱动组件测试：图库筛选、空间成员、审核流。
- Playwright 冒烟：首页 → 图库 → 详情 → 登录 → 我的空间；Mock 模式下跑，不依赖后端。
- `prefers-reduced-motion` 与 390px 视口作为固定检查项。

### D16. 错误与空态规范

统一组件：`AppSkeleton`、`AppEmpty`、`AppError`、`ConfirmDialog`。每个数据页必须三态齐全；表单错误 inline 展示；全局错误用 toast；权限不足用 403 页面而不是空白。

## Risks / Trade-offs

- [Mock 与真接口漂移] → 共用 TS 类型；P0 完成后用真接口对关键响应；关键路径加契约测试。
- [首页 GSAP 包体过大] → 首页单独 chunk，应用内不引入 GSAP。
- [Arco 默认观感破坏视觉] → 只覆盖必要变量，限制组件种类；复杂视觉用自建组件。
- [MSW 只在开发/演示生效] → 生产构建不注册 worker；真接口模式不受影响。
- [Mock 登录与 Cookie 会话不一致] → 仅 mock 模式用 localStorage，真模式仍走 Cookie；切换只在一个 adapter 内。
- [后台表格在窄屏难用] → 后台桌面优先，明确不支持完整移动端；关键操作保留。
- [真实后端当前不可达] → Mock 为默认；真接口作为后续验证目标，不阻塞 P0。
- [范围蔓延] → P0/P1/P2 以 tasks 为闸门，未列入的页面进入后续 change。

## Migration Plan

1. P0：搭工程、主题、请求层、Mock、路由、首页迁移、图库、详情、登录、我的空间。
2. P1：空间详情、上传、成员、分析、AI。
3. P2：后台、流转、协作。
4. 每阶段结束在 Mock 模式验收；后端恢复后用 `VITE_USE_MOCK=false` 做一次契约对照。
5. 部署未在本 change 内定义；生产要求前端与 `/api` 同源，以保证 Cookie 会话。

## Open Questions

- 产品名最终是否保留 `LUMEN`，还是换成中文品牌名。
- 中文展示字体的最终选型（授权、体积、跨平台一致性）。
- 部署目标（静态托管 + 反向代理 / 容器 / 其他）。
- 是否在后续 change 中补"用户个人流转历史"与"AI 生成到指定空间"的后端能力。
