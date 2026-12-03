# frontend-foundation Specification

## Purpose

为所有前端页面提供统一的工程壳、路由布局、视觉主题、请求与状态处理，以及 Mock 与真接口的切换能力，使各业务页面共享同一套行为约定。

## Requirements

### Requirement: 三种布局与应用壳
The frontend SHALL provide three layouts: a public layout with top navigation and footer, a workspace layout with a persistent sidebar, and an admin layout. Each layout SHALL keep its header or sidebar visible while the main content scrolls.

#### Scenario: 访客页面使用公共布局
- **WHEN** a guest opens the home page or public gallery
- **THEN** the page renders with the public top navigation and footer

#### Scenario: 登录后进入工作台布局
- **WHEN** a logged-in user opens a workspace route
- **THEN** the page renders with the workspace sidebar and the current user entry

#### Scenario: 管理员进入后台布局
- **WHEN** a user with the admin role opens an admin route
- **THEN** the page renders with the admin sidebar and breadcrumbs

### Requirement: 路由懒加载与元信息
All route components SHALL be lazy-loaded. Each route SHALL declare whether it requires login and whether it requires the admin role, and the router SHALL enforce both declarations.

#### Scenario: 未登录访问受保护页面
- **WHEN** a guest opens a route marked as requiring login
- **THEN** the router redirects to the login page and preserves the intended path as a redirect parameter

#### Scenario: 非管理员访问后台
- **WHEN** a logged-in non-admin user opens an admin route
- **THEN** the router blocks the page and shows a 403 state instead of rendering admin content

#### Scenario: 未知路径
- **WHEN** the user opens an undefined path
- **THEN** the app shows a 404 page with a link back to the gallery

### Requirement: 主题与响应式
The frontend SHALL implement the approved LUMEN visual tokens: near-black backgrounds, warm off-white text, a single electric-lime accent, condensed display type for Latin and numerals, and a CJK display stack. The cinematic home page SHALL use the full motion language; application pages SHALL use the denoised variant with the same tokens.

#### Scenario: 应用页沿用同一套 tokens
- **WHEN** the user navigates from the home page into the gallery
- **THEN** background, text, accent, spacing, and type hierarchy remain visually continuous

#### Scenario: 手机端布局
- **WHEN** the viewport width is 390 pixels
- **THEN** primary pages render without horizontal scrolling and keep navigation and primary actions reachable

### Requirement: 统一请求层
The request layer SHALL unwrap the `{code, data, message}` envelope, treat `code = 0` as success, surface non-zero codes as errors, send cookies with requests, and keep all long identifiers as strings.

#### Scenario: 成功响应
- **WHEN** an API returns `code = 0`
- **THEN** the caller receives `data` without handling the envelope itself

#### Scenario: 会话失效
- **WHEN** an API returns a session-expired or unauthorized code
- **THEN** the app clears the current user state and redirects to login with the current path preserved

#### Scenario: 长整型 ID
- **WHEN** an API returns an identifier such as `1850000000000000001`
- **THEN** the frontend keeps it as a string and never converts it to a JavaScript number

#### Scenario: 分页上限
- **WHEN** a caller requests a public list with `pageSize` greater than 20
- **THEN** the request layer clamps it to 20 before sending

### Requirement: 登录守卫与权限判断
The frontend SHALL gate navigation and actions by the current user's role and by each resource's `permissionList`. Permission keys SHALL match the backend values such as `picture:view`, `picture:upload`, `picture:edit`, `picture:delete`, `picture:transfer`, and `spaceUser:manage`.

#### Scenario: 浏览者只读
- **WHEN** a space member with the `viewer` role opens a space
- **THEN** upload, edit, delete, transfer, and member-management actions are not rendered

#### Scenario: 编辑者可见写操作
- **WHEN** a space member with the `editor` role opens a space
- **THEN** upload, edit, delete, and transfer actions are visible, while member management is not

#### Scenario: 空间管理员可管理成员
- **WHEN** a space member with the `admin` role opens the members tab
- **THEN** the member-management actions are visible

### Requirement: Mock 与真接口切换
The frontend SHALL support a mock mode controlled by `VITE_USE_MOCK`. Mock mode SHALL serve the same request paths and response shapes as the real API, so page code does not branch on the data source.

#### Scenario: Mock 模式启动
- **WHEN** the app starts with `VITE_USE_MOCK=true`
- **THEN** P0 through P2 API calls are served by the mock layer without a backend

#### Scenario: 真接口模式切换
- **WHEN** the app starts with `VITE_USE_MOCK=false`
- **THEN** the same API calls target the configured backend base URL without page changes

### Requirement: 全局加载、空与错误状态
Every data-driven page SHALL provide a loading state, an empty state, and an error state with a retry action. Destructive actions SHALL require confirmation.

#### Scenario: 列表加载中
- **WHEN** a list request is in flight
- **THEN** the page shows skeleton placeholders instead of a blank area

#### Scenario: 列表为空
- **WHEN** a list request succeeds with zero records
- **THEN** the page shows an explanatory empty state with the next useful action

#### Scenario: 请求失败
- **WHEN** a list request fails
- **THEN** the page shows an error state with a retry button that repeats the request

#### Scenario: 删除确认
- **WHEN** the user triggers a delete action
- **THEN** a confirmation dialog names the object and requires explicit confirmation

### Requirement: 性能与可访问性
Images below the fold SHALL be lazily loaded. The cinematic home page SHALL be split into its own chunk. Interactive elements SHALL be keyboard reachable and SHALL expose accessible names. The app SHALL respect `prefers-reduced-motion`.

#### Scenario: 图库图片懒加载
- **WHEN** the gallery renders more images than the initial viewport
- **THEN** off-screen images are not requested until they approach the viewport

#### Scenario: 减弱动态
- **WHEN** the operating system requests reduced motion
- **THEN** the home page falls back to static chapters and application transitions are disabled

#### Scenario: 键盘操作
- **WHEN** the user navigates the gallery with the keyboard
- **THEN** focus is visible and cards or actions can be activated without a pointer
