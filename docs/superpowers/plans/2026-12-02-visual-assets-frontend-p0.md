# LUMEN 前端 P0 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付可独立演示的 LUMEN 前端 P0：应用壳、登录/注册、公共图库、图片详情、我的空间（列表 + 创建），默认运行在 Mock 模式。

**Architecture:** 单页 Vue 3 应用，按路由切换访客/工作台布局；首页保留已确认的 6 幕电影感叙事，应用内使用同一套 tokens 的降噪版；所有请求经统一客户端解包，MSW 提供与真接口同契约的 P0 mock。

**Tech Stack:** Vue 3.5、Vite、TypeScript、Pinia、Vue Router 4、Arco Design Vue、Axios、MSW 2、GSAP + ScrollTrigger + Lenis、Vitest、Playwright、SCSS。

**Spec:** `openspec/changes/add-frontend/` — `proposal.md`、`design.md`、`specs/frontend-foundation/spec.md`、`specs/account-auth/spec.md`、`specs/gallery/spec.md`、`specs/spaces/spec.md`；任务范围对应 `tasks.md` 第 1–2 组。

> **Scope:** 本计划只覆盖 P0。P1（空间工作台 + AI）和 P2（后台 + 流转 + 协作）在 P0 验收后各自出独立计划；writing-plans 要求每份计划能独立交付、独立测试。

## Global Constraints

- Node `>= 22.12`（本机 22.15）。包管理器用 pnpm：先 `corepack enable pnpm`；若 corepack 不可用，用 `npm` 执行等价命令并在提交说明里注明。
- Git 根目录是 `visual-assets` 本身（本地独立仓库，当前分支 `feat/frontend-p0`）。所有提交从 `visual-assets/` 执行，只 `git add frontend/...`；**禁止** `git add .`，避免带入 `面试题.txt` 等无关文件。
- 后端地址 `http://localhost:8123/api`；开发代理 `/api` 到该地址，必须带 `ws: true`；请求带 Cookie。
- 所有 Long 类型 ID 在 TS 中声明为 `string`，任何地方禁止 `Number(id)`、`parseInt(id)` 或 `JSON.parse` 后的数值转换。
- 公共列表 `pageSize` 上限 20，请求层钳制；分页字段固定为 `current / pageSize / total / records`。
- 权限键使用后端实际值：`picture:view`、`picture:upload`、`picture:edit`、`picture:delete`、`picture:transfer`、`spaceUser:manage`。
- 统一响应 `{ code, data, message }`，`code = 0` 为成功；会话失效码按 `40100` 处理（与后端异常码一致）。
- 主题 tokens 固定：`--night #0A0B0D`、`--charcoal #16181C`、`--ash #24272D`、`--bone #ECE6DC`、`--haze #9A958C`、`--dusk #E8894A`、`--ember #B8532A`、`--volt #C8FF2E`。
- 不引 Tailwind；样式用 SCSS + CSS 变量。Arco 只用于表单、表格、弹窗、上传等后台组件，并覆盖主色与背景。
- GSAP / ScrollTrigger / Lenis 只允许出现在首页路由 chunk；应用内页面只用 CSS transition。
- `VITE_USE_MOCK=true` 为开发默认；真接口切换只改环境变量，不改页面代码。
- 测试：Vitest 覆盖请求层、store、组件、composable；Playwright 覆盖 P0 关键路径、390px 与 reduced-motion；E2E 首次运行前执行 `pnpm test:e2e:install`（Chromium + WebKit）。
- ESLint 10 使用 flat config；`pnpm lint` 必须退出 0。
- 不修改 `backend/` 任何文件。

## Review Focus

1. **会话恢复的边界**：`40100` 与网络失败必须区分；并发调用只发一次当前用户请求；守卫不得造成登录页重定向循环。由 Task 5 的 store 测试和 Task 7 的守卫测试钉住。
2. **Long ID 精度**：任何响应里的 `id` 必须保持字符串；路由参数、mock 数据、日志载荷都不做数值转换。由 Task 3 的请求层测试和 Task 4 的 handler 测试钉住。
3. **Mock/真接口契约**：envelope、`40100`、分页形状、权限键必须一致；mock 不能返回裸数组或裸对象。由 Task 3 的客户端测试和 Task 4 的 handler 测试钉住。
4. **首页生命周期**：离开首页必须销毁 GSAP 时间轴、ScrollTrigger 和 Lenis；再次进入不能叠加 pin 或重复监听；reduced-motion 下不初始化动画。由 Task 9 的 composable 测试与 E2E 钉住。
5. **图片失败与跨域下载**：图片加载失败必须有兜底，不允许出现破图；`fetch` 下载跨域失败必须回退到新窗口打开。由 Task 6 的 `AppCover` 测试和 Task 11 的下载测试钉住。

---

## File Map

```
frontend/
  package.json                 依赖与脚本
  vite.config.ts               @ 别名、/api 代理（ws）、端口 5173
  vitest.config.ts             jsdom、setup、覆盖率
  playwright.config.ts         webServer、baseURL、390px 项目
  .env.development             VITE_USE_MOCK=true, VITE_API_BASE=/api
  .env.production              VITE_USE_MOCK=false, VITE_API_BASE=/api
  index.html                   挂载点
  public/
    mockServiceWorker.js       MSW worker
    mock/pictures/*.jpg        本地示例图（12 张）
  scripts/fetch-mock-images.sh 从 Unsplash 拉取并落地示例图
  src/
    main.ts                    创建 app、Pinia、Router、Mock worker
    App.vue                    <RouterView />
    env.d.ts                   ImportMetaEnv 类型
    styles/
      tokens.css               设计 tokens
      base.scss                全局 reset、排版、通用类
      arco.scss                Arco 暗色覆盖
    api/
      types.ts                 所有请求/响应类型（ID 为 string）
      client.ts                axios 实例、解包、错误、401、pageSize
      auth.ts / pictures.ts / spaces.ts / logs.ts
      index.ts                 统一导出
    stores/
      user.ts                  当前用户、会话恢复、登录/登出
    router/
      routes.ts                路由表与 meta
      guards.ts                登录/管理员守卫
      index.ts                 创建 router、注册守卫
    layouts/
      PublicLayout.vue         访客顶栏 + footer；immersive 时隐藏
      WorkspaceLayout.vue      工作台侧边栏
    components/
      base/                    AppEmpty/AppError/AppSkeleton/AppCover/ConfirmDialog
      business/                AccountMenu/PictureCard/SearchBar/FilterChips/
                               ColorSearchPanel/ImageSearchPanel/PictureMeta
    views/
      public/                  HomeView、GalleryView、PictureDetailView、
                               LoginView、RegisterView、NotFoundView、ForbiddenView
      workspace/               SpacesView、CreateSpaceDialog
    mocks/
      session.ts               mock 会话（localStorage）
      data/                    users/pictures/spaces/tags
      handlers/                auth/pictures/spaces/logs/index
      browser.ts               startMockWorker
    utils/
      permissions.ts           hasPermission
      download.ts              downloadPicture / sharePicture
    composables/
      useHomeStory.ts          首页 GSAP/Lenis 生命周期
      useGalleryQuery.ts       图库 URL 状态编解码
  tests/
    setup.ts                   matchMedia/IntersectionObserver/ResizeObserver
    e2e/                       app/theme/home/gallery/p0
```

---

### Task 1: 脚手架、工具链与代理

**Files:**
- Create: `frontend/package.json`, `frontend/vite.config.ts`, `frontend/tsconfig.json`, `frontend/tsconfig.app.json`, `frontend/tsconfig.node.json`, `frontend/index.html`, `frontend/src/main.ts`, `frontend/src/App.vue`, `frontend/src/env.d.ts`, `frontend/src/router/index.ts`, `frontend/src/views/public/HomeView.vue`, `frontend/.env.development`, `frontend/.env.production`, `frontend/.gitignore`, `frontend/eslint.config.js`, `frontend/.prettierrc.json`, `frontend/vitest.config.ts`, `frontend/playwright.config.ts`, `frontend/tests/setup.ts`, `frontend/tests/e2e/app.spec.ts`
- Modify: none

**Interfaces:**
- Produces: `pnpm dev` 监听 `5173`；`/api` 代理到 `http://localhost:8123` 并支持 WebSocket；`@` 指向 `src`；`VITE_USE_MOCK`、`VITE_API_BASE` 可读；`App.vue` 渲染 `RouterView`。
- 临时 `HomeView.vue` 只渲染 `<h1>LUMEN</h1>`，Task 9 会替换整个文件。

- [ ] **Step 1: 写失败的 E2E 冒烟测试**

```ts
// frontend/tests/e2e/app.spec.ts
import { test, expect } from '@playwright/test'

test('boots the app', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'LUMEN' })).toBeVisible()
})
```

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test:e2e`
Expected: FAIL，提示项目或开发服务器不存在。

- [ ] **Step 3: 创建工程与配置**

`frontend/vite.config.ts`：

```ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8123', changeOrigin: true, ws: true }
    }
  }
})
```

`frontend/.env.development`：

```dotenv
VITE_USE_MOCK=true
VITE_API_BASE=/api
```

`frontend/.env.production`：

```dotenv
VITE_USE_MOCK=false
VITE_API_BASE=/api
```

`frontend/tests/setup.ts`（jsdom 缺少的浏览器 API）：

```ts
import { vi } from 'vitest'

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
  }))
})

class MockObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return [] }
}

vi.stubGlobal('IntersectionObserver', MockObserver)
vi.stubGlobal('ResizeObserver', MockObserver)
```

`frontend/vitest.config.ts`：

```ts
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    globals: true,
    passWithNoTests: true,
    setupFiles: ['./tests/setup.ts']
  }
})
```

`frontend/playwright.config.ts`：

```ts
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  use: { baseURL: 'http://127.0.0.1:5173', trace: 'on-first-retry' },
  webServer: {
    command: 'pnpm dev --port 5173',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: true,
    timeout: 120_000
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['iPhone 13'] } }
  ]
})
```

安装依赖：

```bash
cd frontend
corepack enable pnpm
pnpm add vue vue-router pinia @arco-design/web-vue axios gsap lenis
pnpm add -D vite @vitejs/plugin-vue typescript vue-tsc vitest @vue/test-utils @pinia/testing jsdom \
  msw @playwright/test sass eslint eslint-plugin-vue @typescript-eslint/parser @typescript-eslint/eslint-plugin prettier axios-mock-adapter
pnpm exec playwright install chromium webkit
```

ESLint 10 需要 flat config：`frontend/eslint.config.js` 使用 `eslint-plugin-vue` 的 `flat/recommended` 与 `@typescript-eslint/parser` 处理 `.ts` / `.vue`，忽略 `dist/`、`node_modules/`；`frontend/.prettierrc.json` 设 `singleQuote: true`、`semi: false`、`printWidth: 100`。`pnpm lint` 必须退出 0。

`package.json` 至少包含：

```json
{
  "scripts": {
    "dev": "vite",
    "build": "vue-tsc -b && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "test:e2e:install": "playwright install chromium webkit",
    "lint": "eslint ."
  }
}
```

`src/main.ts`、`src/App.vue`、`src/router/index.ts` 与临时 `HomeView.vue` 先最小实现：app 挂载、`RouterView`、单条 `/` 路由。`env.d.ts` 声明 `VITE_USE_MOCK: string`、`VITE_API_BASE: string`。

- [ ] **Step 4: 运行验证**

Run: `cd frontend && pnpm lint && pnpm build && pnpm test && pnpm test:e2e`
Expected: 四条命令全部 PASS。

- [ ] **Step 5: 提交**

```bash
cd /Users/guyuqi/Documents/@DevCode/visual-assets
git add frontend
git commit -m "chore(frontend): scaffold vue 3 app with proxy and tests"
```

---

### Task 2: 设计 tokens 与全局样式

**Files:**
- Create: `frontend/src/styles/tokens.css`, `frontend/src/styles/base.scss`, `frontend/src/styles/arco.scss`, `frontend/tests/e2e/theme.spec.ts`
- Modify: `frontend/src/main.ts`

**Interfaces:**
- Consumes: Task 1 的 `main.ts`、Vite/Playwright 配置。
- Produces: 全局 CSS 变量与基础排版；Task 6/7/9/10/11/12 直接使用 tokens。

- [ ] **Step 1: 写失败的主题测试**

```ts
// frontend/tests/e2e/theme.spec.ts
import { test, expect } from '@playwright/test'

test('applies LUMEN tokens', async ({ page }) => {
  await page.goto('/')
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(bg).toBe('rgb(10, 11, 13)')
  const volt = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--volt').trim()
  )
  expect(volt).toBe('#C8FF2E')
})
```

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test:e2e --grep "LUMEN tokens"`
Expected: FAIL，body 背景不是 `rgb(10, 11, 13)`。

- [ ] **Step 3: 写 tokens、基础样式与 Arco 覆盖**

`src/styles/tokens.css` 精确写入：

```css
:root {
  --night: #0A0B0D;
  --charcoal: #16181C;
  --ash: #24272D;
  --bone: #ECE6DC;
  --haze: #9A958C;
  --dusk: #E8894A;
  --ember: #B8532A;
  --volt: #C8FF2E;
  --font-display: "Barlow Condensed", "Arial Narrow", "PingFang SC", "Noto Sans SC", sans-serif;
  --font-body: "Manrope", "PingFang SC", "Noto Sans SC", sans-serif;
  --font-mono: "IBM Plex Mono", "SFMono-Regular", monospace;
  --radius-card: 10px;
  --radius-pill: 999px;
}
```

`src/styles/base.scss` 设置 `body` 背景 `var(--night)`、文字 `var(--bone)`、字体 `var(--font-body)`，并定义 `.eyebrow`（mono、大写、字距 .2em、橙色）、`.display`、`.muted`、`.focus-ring` 等通用类。`src/styles/arco.scss` 把 Arco 的主色、背景、边框映射到上述 tokens；在 `main.ts` 按 tokens → base → arco 顺序引入。

- [ ] **Step 4: 运行验证**

Run: `cd frontend && pnpm test:e2e --grep "LUMEN tokens" && pnpm build`
Expected: PASS，构建通过。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/styles frontend/src/main.ts frontend/tests/e2e/theme.spec.ts
git commit -m "feat(frontend): add lumen design tokens and base styles"
```

---

### Task 3: API 类型与统一请求层

**Files:**
- Create: `frontend/src/api/types.ts`, `frontend/src/api/client.ts`, `frontend/src/api/auth.ts`, `frontend/src/api/pictures.ts`, `frontend/src/api/spaces.ts`, `frontend/src/api/logs.ts`, `frontend/src/api/index.ts`, `frontend/src/api/client.spec.ts`
- Modify: none

**Interfaces:**
- Produces: `ApiEnvelope<T>`、`Page<T>`、`ApiError`、`request<T>(config)`、`setUnauthorizedHandler(fn)`、`clampPageSize(n)`、`http`（供测试注入 mock adapter）。
- `new ApiError(code: number, message: string, status?: number)`；`request` 的 config 额外支持 `skipAuthRedirect?: boolean`，为 true 时不触发 401 处理器。
- `pictureApi.listPage` 与 `spaceApi.listPage` 内部调用 `clampPageSize`，保证请求不超过 20。
- Produces: `authApi.login(payload): Promise<LoginUserVO>`、`authApi.register(payload): Promise<string>`、`authApi.getLoginUser(): Promise<LoginUserVO>`、`authApi.logout(): Promise<boolean>`。
- Produces: `pictureApi.listPage(query: PictureQueryRequest): Promise<Page<PictureVO>>`、`pictureApi.getVO(id: string): Promise<PictureVO>`、`pictureApi.tagCategory(): Promise<TagCategory>`、`pictureApi.searchImage(file: File, limit?: number, threshold?: number): Promise<PictureVO[]>`、`pictureApi.searchColor(picColor: string, spaceId?: string): Promise<PictureVO[]>`。
- Produces: `spaceApi.listPage(query: SpaceQueryRequest): Promise<Page<SpaceVO>>`、`spaceApi.add(payload: SpaceAddRequest): Promise<string>`、`spaceApi.listLevel(): Promise<LevelInfo[]>`、`spaceUserApi.listMy(): Promise<SpaceUserVO[]>`、`logApi.share(payload): Promise<boolean>`、`logApi.download(payload): Promise<boolean>`。
- `LoginUserVO` 至少含 `id: string`、`userAccount: string`、`userName: string`、`userRole: 'user' | 'admin' | 'ban'`。

- [ ] **Step 1: 写失败的请求层测试**

```ts
// frontend/src/api/client.spec.ts
import { describe, it, expect, vi, afterEach } from 'vitest'
import MockAdapter from 'axios-mock-adapter'
import { http, request, ApiError, setUnauthorizedHandler, clampPageSize } from './client'

describe('request', () => {
  const mock = new MockAdapter(http)
  afterEach(() => { mock.reset(); setUnauthorizedHandler(() => {}) })

  it('unwraps data and keeps long ids as strings', async () => {
    mock.onGet('/demo').reply(200, {
      code: 0,
      data: { id: '1850000000000000001' },
      message: 'ok'
    })
    await expect(request({ url: '/demo' })).resolves.toEqual({ id: '1850000000000000001' })
  })

  it('throws ApiError on a non-zero business code', async () => {
    mock.onGet('/demo').reply(200, { code: 40000, data: null, message: '参数错误' })
    await expect(request({ url: '/demo' })).rejects.toMatchObject({ code: 40000, message: '参数错误' })
  })

  it('calls the unauthorized handler on 40100', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    mock.onGet('/demo').reply(200, { code: 40100, data: null, message: '未登录' })
    await expect(request({ url: '/demo' })).rejects.toBeInstanceOf(ApiError)
    expect(handler).toHaveBeenCalledOnce()
  })

  it('does not call the handler when skipAuthRedirect is set', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    mock.onGet('/demo').reply(200, { code: 40100, data: null, message: '未登录' })
    await expect(request({ url: '/demo', skipAuthRedirect: true })).rejects.toBeInstanceOf(ApiError)
    expect(handler).not.toHaveBeenCalled()
  })

  it('clamps the public page size to 20', () => {
    expect(clampPageSize(50)).toBe(20)
    expect(clampPageSize(10)).toBe(10)
  })
})
```

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test src/api/client.spec.ts`
Expected: FAIL，模块或导出不存在。

- [ ] **Step 3: 实现类型与请求层**

`types.ts` 按 Interfaces 声明全部类型；ID 一律 `string`。`client.ts` 创建 `http = axios.create({ baseURL: import.meta.env.VITE_API_BASE ?? '/api', withCredentials: true })`，导出 `ApiError extends Error`（带 `code`、`status`）。响应拦截器：`code === 0` 返回 `data`；`code === 40100` 调用已注册的 unauthorized handler 并抛错；其他非零抛 `ApiError`。网络错误统一包装为 `ApiError`，`code` 用 `-1`。`clampPageSize` 对 `undefined` 返回 20，对 `> 20` 返回 20。

`auth.ts` / `pictures.ts` / `spaces.ts` / `logs.ts` 只做路径与参数映射，不重复解包。

- [ ] **Step 4: 运行验证**

Run: `cd frontend && pnpm test src/api/client.spec.ts`
Expected: 4 个测试 PASS。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/api
git commit -m "feat(frontend): add typed api client with envelope and id safety"
```

---

### Task 4: Mock 数据、MSW 与本地示例图

**Files:**
- Create: `frontend/src/mocks/session.ts`, `frontend/src/mocks/data/users.ts`, `pictures.ts`, `spaces.ts`, `tags.ts`, `frontend/src/mocks/handlers/auth.ts`, `pictures.ts`, `spaces.ts`, `logs.ts`, `index.ts`, `frontend/src/mocks/browser.ts`, `frontend/src/mocks/handlers.spec.ts`, `frontend/scripts/fetch-mock-images.sh`, `frontend/public/mock/pictures/*.jpg`, `frontend/public/mockServiceWorker.js`
- Modify: `frontend/package.json`、`frontend/src/main.ts`

**Interfaces:**
- Consumes: Task 3 的 API 类型与 `client`。
- Produces: `startMockWorker(): Promise<void>`；`handlers` 数组；`mockUsers`、`mockPictures`、`mockSpaces`、`mockTags`。
- Mock 账号：`demo / 12345678`（普通用户）、`team / 12345678`（团队空间管理员）、`admin / 12345678`（全局管理员）。

- [ ] **Step 1: 写失败的 handler 测试**

```ts
// frontend/src/mocks/handlers.spec.ts
import { beforeAll, afterAll, afterEach, describe, it, expect } from 'vitest'
import { setupServer } from 'msw/node'
import { handlers } from './handlers'
import { clearMockSession } from './session'

const server = setupServer(...handlers)
beforeAll(() => server.listen())
afterAll(() => server.close())
afterEach(() => { server.resetHandlers(); clearMockSession() })

describe('mock api', () => {
  it('logs in the demo user', async () => {
    const res = await fetch('http://localhost/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAccount: 'demo', userPassword: '12345678' })
    })
    const body = await res.json()
    expect(body.code).toBe(0)
    expect(body.data.userAccount).toBe('demo')
  })

  it('returns a paged picture list capped at 20', async () => {
    const res = await fetch('http://localhost/api/picture/list/page/vo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current: 1, pageSize: 50 })
    })
    const body = await res.json()
    expect(body.code).toBe(0)
    expect(body.data.pageSize).toBe(20)
    expect(body.data.records.length).toBe(20)
    expect(typeof body.data.records[0].id).toBe('string')
  })

  it('matches a detail id and returns 404 envelope otherwise', async () => {
    const ok = await fetch('http://localhost/api/picture/get/vo?id=p01')
    expect((await ok.json()).data.id).toBe('p01')
    const missing = await fetch('http://localhost/api/picture/get/vo?id=nope')
    expect((await missing.json()).code).not.toBe(0)
  })
})
```

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test src/mocks/handlers.spec.ts`
Expected: FAIL，handlers 不存在。

- [ ] **Step 3: 实现 mock 数据、handlers 与示例图**

- `mockPictures` 生成 40 条，字段与 `PictureVO` 一致；URL 指向 `/mock/pictures/p01.jpg` 到 `p12.jpg` 循环；标签从 `mockTags` 取；主色在暖橙、青柠、冷灰等之间分布；`reviewStatus` 全部为 1。
- `mockSpaces` 8 条，覆盖私有/团队、免费/基础/专业；`mockUsers` 三个账号。
- `session.ts` 用 `localStorage` 的 `lumen-mock-session` 保存当前用户，提供 `getMockSession`、`setMockSession`、`clearMockSession`。
- `handlers/auth.ts`：登录校验三个账号；注册追加用户；`GET /api/user/get/login` 读 session，无 session 返回 `{ code: 40100 }`；登出清 session。
- `handlers/pictures.ts`：分页 + `searchText` + `category` + `tags` + `sortOrder`；`get/vo`；`tag_category`；`search/image` 返回固定相似集；`search/color` 按 `dominantColorHex` 过滤。
- `handlers/spaces.ts`：`list/page/vo` 按 `userId` / `spaceName` 过滤；`spaceUser/list/my`；`space/add`；`space/list/level`。
- `handlers/logs.ts`：`log/add/share`、`log/add/download` 返回成功。
- `browser.ts`：`startMockWorker` 动态 `import('msw/browser')` 并 `worker.start({ onUnhandledRequest: 'bypass' })`；`main.ts` 仅在 `VITE_USE_MOCK === 'true'` 时 `await startMockWorker()` 再挂载 app。

示例图脚本 `scripts/fetch-mock-images.sh`：

```bash
#!/usr/bin/env bash
set -euo pipefail
mkdir -p public/mock/pictures
ids=(
  1506905925346-21bda4d32df4 1516035069371-29a1b244cc32
  1550745165-9bc0b252726f 1497366754035-f200968a6e72
  1541701494587-cb58502866ab 1518005020951-eccb494ad742
  1526170375885-4d8ecf77b99f 1493397212122-2b85dda8106b
  1470071459604-3b5ec3a7fe05 1487958449943-2429e8be8625
  1441974231531-c6227db76b6e 1500530855697-b586d89ba3ee
)
for i in "${!ids[@]}"; do
  n=$(printf "p%02d" $((i + 1)))
  curl -L --fail "https://images.unsplash.com/photo-${ids[$i]}?auto=format&fit=crop&w=1200&q=75" \
    -o "public/mock/pictures/${n}.jpg"
done
```

运行：

```bash
cd frontend
bash scripts/fetch-mock-images.sh
pnpm exec msw init public --save
```

- [ ] **Step 4: 运行验证**

Run: `cd frontend && pnpm test src/mocks/handlers.spec.ts`
Expected: 3 个测试 PASS；`public/mock/pictures` 有 12 个 jpg；`public/mockServiceWorker.js` 存在。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/mocks frontend/public frontend/scripts frontend/src/main.ts frontend/package.json
git commit -m "feat(frontend): add msw mock api and local sample images"
```

---

### Task 5: 用户 store 与会话恢复

**Files:**
- Create: `frontend/src/stores/user.ts`, `frontend/src/stores/user.spec.ts`
- Modify: `frontend/src/main.ts`、`frontend/src/api/client.ts`（仅在需要注册 unauthorized handler 时）

**Interfaces:**
- Consumes: `authApi`、`ApiError`、`setUnauthorizedHandler`。
- Produces: `useUserStore` 返回 `{ user, initialized, sessionError, loading, isLoggedIn, isAdmin, fetchCurrentUser, login, logout, clear }`。
- `fetchCurrentUser` 必须单飞：并发调用共享同一个 Promise；结束后 `initialized = true`。

- [ ] **Step 1: 写失败的 store 测试**

```ts
// frontend/src/stores/user.spec.ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useUserStore } from './user'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/client'

vi.mock('@/api/auth', () => ({
  authApi: {
    getLoginUser: vi.fn(),
    login: vi.fn(),
    logout: vi.fn()
  }
}))

describe('user store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('restores a valid session', async () => {
    vi.mocked(authApi.getLoginUser).mockResolvedValue({
      id: '1', userAccount: 'demo', userName: 'Demo', userRole: 'user'
    })
    const store = useUserStore()
    await store.fetchCurrentUser()
    expect(store.isLoggedIn).toBe(true)
    expect(store.initialized).toBe(true)
  })

  it('treats 40100 as a guest without an error', async () => {
    vi.mocked(authApi.getLoginUser).mockRejectedValue(new ApiError(40100, '未登录'))
    const store = useUserStore()
    await store.fetchCurrentUser()
    expect(store.isLoggedIn).toBe(false)
    expect(store.sessionError).toBeNull()
    expect(store.initialized).toBe(true)
  })

  it('keeps a retryable error on network failure', async () => {
    vi.mocked(authApi.getLoginUser).mockRejectedValue(new ApiError(-1, '网络错误'))
    const store = useUserStore()
    await store.fetchCurrentUser()
    expect(store.isLoggedIn).toBe(false)
    expect(store.sessionError).toBe('网络错误')
    expect(store.initialized).toBe(true)
  })

  it('shares one in-flight session request', async () => {
    let resolve!: (v: any) => void
    vi.mocked(authApi.getLoginUser).mockReturnValue(new Promise(r => { resolve = r }))
    const store = useUserStore()
    const a = store.fetchCurrentUser()
    const b = store.fetchCurrentUser()
    resolve({ id: '1', userAccount: 'demo', userName: 'Demo', userRole: 'user' })
    await Promise.all([a, b])
    expect(authApi.getLoginUser).toHaveBeenCalledTimes(1)
  })
})
```

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test src/stores/user.spec.ts`
Expected: FAIL，store 不存在。

- [ ] **Step 3: 实现 store**

用 Pinia setup store。`fetchCurrentUser` 维护模块级 `pending` Promise；成功写 `user`，`ApiError.code === 40100` 清空并清 `sessionError`，其他错误保留消息；`login` 调 `authApi.login` 后写入 `user`；`logout` 调 `authApi.logout` 后清空。`authApi.getLoginUser` 必须传 `skipAuthRedirect: true`，避免游客打开公共页时被 401 重定向。`main.ts` 在 Pinia 与 Router 创建后注册 `setUnauthorizedHandler`：清空 user 并把当前路由带到 `/login?redirect=...`，同一路径不重复跳转；该 handler 只处理非 boot 请求。

- [ ] **Step 4: 运行验证**

Run: `cd frontend && pnpm test src/stores/user.spec.ts`
Expected: 4 个测试 PASS。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/stores frontend/src/main.ts frontend/src/api/client.ts
git commit -m "feat(frontend): add user store with session bootstrap"
```

---

### Task 6: 基础组件

**Files:**
- Create: `frontend/src/components/base/AppEmpty.vue`, `AppError.vue`, `AppSkeleton.vue`, `AppCover.vue`, `ConfirmDialog.vue`, `frontend/src/components/base/AppCover.spec.ts`, `AppError.spec.ts`, `ConfirmDialog.spec.ts`
- Modify: `frontend/tests/setup.ts`（全局 Teleport stub，测试基础设施；生产行为不变）

**Interfaces:**
- Produces: `AppEmpty` props `{ title: string; description?: string }`，slot `action`。
- Produces: `AppError` props `{ message?: string }`，emit `retry`。
- Produces: `AppSkeleton` props `{ variant?: 'grid' | 'list'; rows?: number }`。
- Produces: `AppCover` props `{ src: string; alt: string; ratio?: string }`，emit `error`，slot `fallback`。
- Produces: `ConfirmDialog` props `{ open: boolean; title: string; content?: string; confirmText?: string; cancelText?: string }`，emit `confirm` / `cancel`。

- [ ] **Step 1: 写失败的组件测试**

```ts
// frontend/src/components/base/AppCover.spec.ts
import { mount } from '@vue/test-utils'
import AppCover from './AppCover.vue'

it('shows the fallback when the image fails', async () => {
  const wrapper = mount(AppCover, {
    props: { src: '/broken.jpg', alt: '测试图' },
    slots: { fallback: '<span class="fallback">图片不可用</span>' }
  })
  await wrapper.find('img').trigger('error')
  expect(wrapper.find('.fallback').exists()).toBe(true)
  expect(wrapper.emitted('error')).toHaveLength(1)
})
```

```ts
// frontend/src/components/base/AppError.spec.ts
import { mount } from '@vue/test-utils'
import AppError from './AppError.vue'

it('emits retry', async () => {
  const wrapper = mount(AppError, { props: { message: '加载失败' } })
  await wrapper.get('button').trigger('click')
  expect(wrapper.emitted('retry')).toHaveLength(1)
})
```

```ts
// frontend/src/components/base/ConfirmDialog.spec.ts
import { mount } from '@vue/test-utils'
import ConfirmDialog from './ConfirmDialog.vue'

it('emits confirm and cancel', async () => {
  const wrapper = mount(ConfirmDialog, {
    props: { open: true, title: '删除图片', content: '不可恢复' },
    attachTo: document.body
  })
  await wrapper.get('[data-test="cancel"]').trigger('click')
  expect(wrapper.emitted('cancel')).toHaveLength(1)
  await wrapper.get('[data-test="confirm"]').trigger('click')
  expect(wrapper.emitted('confirm')).toHaveLength(1)
})
```

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test src/components/base`
Expected: FAIL，组件不存在。

- [ ] **Step 3: 实现组件**

`AppCover` 用 `ref` 记录失败状态：失败时隐藏 `img` 并渲染 `fallback` slot，同时 emit `error`。`ConfirmDialog` 用 `Teleport to="body"` + `v-if="open"`，确认/取消按钮带 `data-test` 属性。`AppSkeleton` 用 CSS 动画的灰色块，`grid` 渲染 8 个卡片占位，`list` 渲染 `rows` 行。所有组件样式使用 tokens，不引第三方组件库。

- [ ] **Step 4: 运行验证**

Run: `cd frontend && pnpm test src/components/base`
Expected: 3 个测试 PASS。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/components/base
git commit -m "feat(frontend): add base empty error skeleton cover and confirm components"
```

---

### Task 7: 布局、路由与守卫

**Files:**
- Create: `frontend/src/layouts/PublicLayout.vue`, `WorkspaceLayout.vue`, `frontend/src/router/routes.ts`, `guards.ts`, `frontend/src/components/business/AccountMenu.vue`, `frontend/src/views/public/NotFoundView.vue`, `ForbiddenView.vue`, `frontend/src/router/guards.spec.ts`, `frontend/src/components/business/AccountMenu.spec.ts`
- Modify: `frontend/src/router/index.ts`, `frontend/src/App.vue`, `frontend/src/main.ts`

**Interfaces:**
- Produces: `routes: RouteRecordRaw[]`；路由名 `home`、`gallery`、`picture`、`login`、`register`、`spaces`、`not-found`、`forbidden`。
- Produces: `authGuard: NavigationGuard`；`createAppRouter(): Router`。
- `RouteMeta` 扩展 `requiresAuth?: boolean`、`requiresAdmin?: boolean`、`immersive?: boolean`、`title?: string`。
- `PublicLayout` 在 `route.meta.immersive === true` 时隐藏自己的 header/footer，把整屏让给首页。
- `AccountMenu` 访客显示登录/注册，登录用户显示昵称、我的空间、登出，admin 额外显示后台入口。

- [ ] **Step 1: 写失败的守卫与菜单测试**

```ts
// frontend/src/router/guards.spec.ts
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { authGuard } from './guards'
import { useUserStore } from '@/stores/user'

const routes = [
  { path: '/', name: 'home', component: { template: '<div />' } },
  { path: '/gallery', name: 'gallery', component: { template: '<div />' } },
  { path: '/spaces', name: 'spaces', component: { template: '<div />' }, meta: { requiresAuth: true } },
  { path: '/admin', name: 'admin', component: { template: '<div />' }, meta: { requiresAdmin: true } },
  { path: '/login', name: 'login', component: { template: '<div />' } },
  { path: '/forbidden', name: 'forbidden', component: { template: '<div />' } }
]

describe('authGuard', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('redirects a guest to login with redirect', async () => {
    const store = useUserStore(); store.initialized = true; store.user = null
    const router = createRouter({ history: createMemoryHistory(), routes })
    router.beforeEach(authGuard)
    await router.push('/spaces')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/spaces')
  })

  it('sends a non-admin to forbidden', async () => {
    const store = useUserStore()
    store.initialized = true
    store.user = { id: '1', userAccount: 'demo', userName: 'Demo', userRole: 'user' }
    const router = createRouter({ history: createMemoryHistory(), routes })
    router.beforeEach(authGuard)
    await router.push('/admin')
    expect(router.currentRoute.value.name).toBe('forbidden')
  })

  it('allows an admin into admin', async () => {
    const store = useUserStore()
    store.initialized = true
    store.user = { id: '9', userAccount: 'admin', userName: 'Admin', userRole: 'admin' }
    const router = createRouter({ history: createMemoryHistory(), routes })
    router.beforeEach(authGuard)
    await router.push('/admin')
    expect(router.currentRoute.value.name).toBe('admin')
  })
})
```

`AccountMenu.spec.ts`：访客看到“登录”；登录用户看到昵称与“登出”；admin 看到“后台”。

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test src/router/guards.spec.ts src/components/business/AccountMenu.spec.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现布局、路由与守卫**

`guards.ts`：

```ts
import type { NavigationGuard } from 'vue-router'
import { useUserStore } from '@/stores/user'

export const authGuard: NavigationGuard = async (to) => {
  const store = useUserStore()
  if (!store.initialized) await store.fetchCurrentUser()
  if (to.meta.requiresAuth && !store.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.meta.requiresAdmin && !store.isAdmin) {
    return { name: 'forbidden' }
  }
  return true
}
```

`routes.ts` 使用嵌套布局：`/` 挂 `PublicLayout`，子路由 `home`（meta.immersive）、`gallery`、`picture`、`login`、`register`；`/spaces` 挂 `WorkspaceLayout`，meta.requiresAuth；`/admin` 先留一个占位路由，P2 再实现；`/403` 与 `/:pathMatch(.*)*`。`PublicLayout` 的 header 包含 wordmark、图库/我的空间导航、`AccountMenu`；footer 只放版权与“原型/非生产”标记。`WorkspaceLayout` 先做侧边栏 + 内容区，侧边栏菜单在 P1 扩展。

`main.ts` 用 `createAppRouter()`，`app.use(pinia)`、`app.use(router)`，注册 `router.beforeEach(authGuard)`。

- [ ] **Step 4: 运行验证**

Run: `cd frontend && pnpm test src/router/guards.spec.ts src/components/business/AccountMenu.spec.ts && pnpm build`
Expected: 守卫 3 条 + 菜单 3 条 PASS，构建通过。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/layouts frontend/src/router frontend/src/components/business frontend/src/views/public/NotFoundView.vue frontend/src/views/public/ForbiddenView.vue frontend/src/App.vue frontend/src/main.ts
git commit -m "feat(frontend): add layouts router guards and account menu"
```

---

### Task 8: 登录与注册页

**Files:**
- Create: `frontend/src/views/public/LoginView.vue`, `RegisterView.vue`, `frontend/src/views/public/LoginView.spec.ts`, `RegisterView.spec.ts`
- Modify: `frontend/src/router/routes.ts`

**Interfaces:**
- Consumes: `useUserStore().login`、`authApi.register`。
- `LoginView` 读取 `route.query.redirect`（字符串化后），成功后 `router.replace(redirect ?? { name: 'spaces' })`。
- `RegisterView` 成功后跳 `{ name: 'login', query: { account } }`。

- [ ] **Step 1: 写失败的页面测试**

```ts
// frontend/src/views/public/LoginView.spec.ts
import { mount, flushPromises } from '@vue/test-utils'
import { vi } from 'vitest'
import { createTestingPinia } from '@pinia/testing'
import { createRouter, createMemoryHistory } from 'vue-router'
import LoginView from './LoginView.vue'

it('logs in and redirects to the preserved path', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: LoginView },
      { path: '/spaces', name: 'spaces', component: { template: '<div />' } }
    ]
  })
  await router.push('/login?redirect=/spaces')
  const wrapper = mount(LoginView, {
    global: { plugins: [router, createTestingPinia({ stubActions: false })] }
  })
  await wrapper.get('[data-test="account"]').setValue('demo')
  await wrapper.get('[data-test="password"]').setValue('12345678')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(router.currentRoute.value.name).toBe('spaces')
})
```

`RegisterView.spec.ts`：两次密码不一致时显示字段错误且不调用注册；成功时跳到 login 并带 account。

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test src/views/public/LoginView.spec.ts src/views/public/RegisterView.spec.ts`
Expected: FAIL。

- [ ] **Step 3: 实现页面**

登录/注册都用 PublicLayout 内的窄卡片（max-width 420px），表单字段带 `data-test`，并用 `<label for>` 关联输入框，保证 `getByLabel` 可用。校验：账号必填、密码必填、注册确认密码一致。提交中禁用按钮；错误信息显示在表单顶部。登录成功后调用 store 的 `login`，再跳转；注册成功后跳登录并预填账号。样式用 tokens，输入框可用 Arco `Input`，也可先用原生 input；P0 以可测、可访问为先。

- [ ] **Step 4: 运行验证**

Run: `cd frontend && pnpm test src/views/public/LoginView.spec.ts src/views/public/RegisterView.spec.ts`
Expected: 登录 1 条 + 注册 2 条 PASS。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/views/public/LoginView.vue frontend/src/views/public/RegisterView.vue frontend/src/views/public/LoginView.spec.ts frontend/src/views/public/RegisterView.spec.ts frontend/src/router/routes.ts
git commit -m "feat(frontend): add login and register pages"
```

---

### Task 9: 电影感首页迁移

**Files:**
- Create: `frontend/src/views/public/HomeView.vue`, `frontend/src/views/public/home/home.css`, `frontend/src/composables/useHomeStory.ts`, `frontend/src/composables/useHomeStory.spec.ts`, `frontend/tests/e2e/home.spec.ts`
- Modify: `frontend/src/router/routes.ts`（home 的 meta.immersive 已是 true）、`frontend/tests/e2e/app.spec.ts`（断言迁移后的首页标题）、`frontend/index.html`（Google Fonts：Barlow Condensed / Manrope / IBM Plex Mono）
- Source: `prototype/cinematic-home.html`

**Interfaces:**
- Produces: `useHomeStory(rootRef: Ref<HTMLElement | null>): { destroy(): void }`。
- `destroy()` 必须 kill 本页创建的 timeline/ScrollTrigger，调用 `lenis.destroy()`，并移除 `resize` 监听。
- `HomeView` 不含 `prototype` 里那块假的 `#library` app-frame；第 6 幕 CTA 跳 `/gallery`。
- 首页图片用 `/mock/pictures/p01.jpg` 到 `p06.jpg`。

- [ ] **Step 1: 写失败的 composable 与 E2E 测试**

```ts
// frontend/src/composables/useHomeStory.spec.ts
import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'

const kill = vi.fn()
const destroyLenis = vi.fn()
vi.mock('gsap', () => ({
  default: {
    timeline: () => ({ to: () => ({ to: () => ({}) }), from: () => ({}), set: () => ({}), kill }),
    set: vi.fn(),
    registerPlugin: vi.fn(),
    utils: { random: vi.fn(), clamp: vi.fn() },
    ticker: { add: vi.fn(), lagSmoothing: vi.fn() }
  }
}))
vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: { create: () => ({ kill }), getAll: () => [] } }))
vi.mock('lenis', () => ({ default: class { raf() {} destroy() { destroyLenis() } on() {} } }))

import { useHomeStory } from './useHomeStory'

it('destroys the story resources', () => {
  const el = ref(document.createElement('div'))
  const story = useHomeStory(el)
  story.destroy()
  expect(destroyLenis).toHaveBeenCalled()
})
```

```ts
// frontend/tests/e2e/home.spec.ts
import { test, expect } from '@playwright/test'

test('renders six chapters and a gallery CTA', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /每一帧/ })).toBeVisible()
  await expect(page.getByText('06 / THE ARCHIVE')).toBeAttached()
  await expect(page.getByRole('link', { name: /进入素材库/ }).first()).toHaveAttribute('href', '/gallery')
})

test('falls back to static chapters with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/reduced/)
})
```

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test src/composables/useHomeStory.spec.ts && pnpm test:e2e --grep "six chapters"`
Expected: FAIL。

- [ ] **Step 3: 迁移首页**

1. 从 `prototype/cinematic-home.html` 复制 6 个 `.scene`、`.bar`、`.caption-slot`、`.scroll-cue`、`.rail`、`.grain` 的模板到 `HomeView.vue`，删除 `#library` 整段与它的 footer。
2. 复制原型 `<style>` 到 `home.css`，删掉 `.library`、`.app-*`、`.footer` 等只在假应用区使用的规则；保留 tokens 引用。
3. 把原型末尾的 GSAP/Lenis 初始化搬到 `useHomeStory.ts`：`onMounted` 创建 timeline、ScrollTrigger、Lenis；`prefers-reduced-motion` 时只加 `.reduced` 类不初始化；`onBeforeUnmount` 调 `destroy()`。
4. 把 6 处 Unsplash 图替换为 `/mock/pictures/p01.jpg`…`p06.jpg`；第 6 幕 CTA 改为 `<RouterLink to="/gallery">进入素材库</RouterLink>`。
5. 首页头部保留原型 wordmark + 6 段进度 + CTA；因为 `PublicLayout` 对 `immersive` 隐藏自己的 header，不会重复。
6. 移动端沿用原型的 390px 断点；`useHomeStory` 在 `resize` 时只 `ScrollTrigger.refresh()`，不再新建实例。

- [ ] **Step 4: 运行验证**

Run: `cd frontend && pnpm test src/composables/useHomeStory.spec.ts && pnpm test:e2e --grep "six chapters|reduced motion" && pnpm build`
Expected: composable 1 条 + E2E 2 条 PASS，构建通过。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/views/public/HomeView.vue frontend/src/views/public/home frontend/src/composables/useHomeStory.ts frontend/src/composables/useHomeStory.spec.ts frontend/tests/e2e/home.spec.ts
git commit -m "feat(frontend): migrate cinematic home into vue"
```

---

### Task 10: 公共图库、搜索与筛选

**Files:**
- Create: `frontend/src/views/public/GalleryView.vue`, `frontend/src/components/business/PictureCard.vue`, `SearchBar.vue`, `FilterChips.vue`, `ColorSearchPanel.vue`, `ImageSearchPanel.vue`, `frontend/src/composables/useGalleryQuery.ts`, `frontend/src/views/public/GalleryView.spec.ts`, `frontend/src/components/business/PictureCard.spec.ts`, `frontend/tests/e2e/gallery.spec.ts`
- Modify: `frontend/src/router/routes.ts`

**Interfaces:**
- Produces: `useGalleryQuery()` 返回 `{ filters, page, applyFilters(next), setPage(n), syncFromRoute() }`；`filters` 含 `searchText: string`、`category?: string`、`tags: string[]`、`sortOrder: 'ascend' | 'descend'`。
- `GalleryView` 用 `pictureApi.listPage`，默认每页 20；触底用 `IntersectionObserver`，过滤变更时页重置为 1。
- URL 参数：`q`、`category`、`tags`（逗号分隔）、`sort`、`page`。

- [ ] **Step 1: 写失败的图库测试**

```ts
// frontend/src/views/public/GalleryView.spec.ts
import { mount, flushPromises } from '@vue/test-utils'
import { vi } from 'vitest'
import { createTestingPinia } from '@pinia/testing'
import { createRouter, createMemoryHistory } from 'vue-router'
import GalleryView from './GalleryView.vue'

vi.mock('@/api/pictures', () => ({
  pictureApi: { listPage: vi.fn().mockResolvedValue({ current: 1, pageSize: 20, total: 1, records: [{
    id: 'p01', url: '/mock/pictures/p01.jpg', name: '混凝土美术馆',
    tags: ['建筑'], category: '建筑', permissionList: []
  }] }) }
}))

it('renders cards and syncs search text into the query', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [
  { path: '/gallery', name: 'gallery', component: GalleryView },
  { path: '/p/:id', name: 'picture', component: { template: '<div />' } }
] })
  await router.push('/gallery')
  const wrapper = mount(GalleryView, { global: { plugins: [router, createTestingPinia({ stubActions: false })] } })
  await flushPromises()
  expect(wrapper.text()).toContain('混凝土美术馆')
  await wrapper.get('[data-test="search"]').setValue('美术馆')
  await wrapper.get('[data-test="search"]').trigger('keyup.enter')
  await flushPromises()
  expect(router.currentRoute.value.query.q).toBe('美术馆')
})
```

`PictureCard.spec.ts`：渲染名称/标签/链接到 `/p/:id`；图片失败显示兜底。

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test src/views/public/GalleryView.spec.ts src/components/business/PictureCard.spec.ts`
Expected: FAIL。

- [ ] **Step 3: 实现图库**

- `useGalleryQuery` 从 `route.query` 解析并规范化：`q` 字符串、`category` 字符串、`tags` 拆逗号去空、`sort` 仅接受 `ascend|descend`、`page` 为正整数。过滤器/搜索变更用 `router.push({ query })` 保留历史（浏览器后退可回放上一组筛选）；分页/触底加载用 `router.replace`，避免每个分页都产生历史。
- `GalleryView`：顶部 `SearchBar` + 分类/标签 `FilterChips` + 排序；主体 `PictureCard` 网格；底部 sentinel 触底加载；三态组件；请求序号 `requestId`，丢弃过期响应（Review Focus 补充）。
- `PictureCard`：`RouterLink :to="{ name: 'picture', params: { id: picture.id } }"`；`AppCover`；名称、分类、标签。
- 以图/按色面板：`ColorSearchPanel` 提供固定色板，调用 `pictureApi.searchColor`；`ImageSearchPanel` 选择文件后调用 `searchImage`，展示预览与结果；无结果/错误走 `AppEmpty`/`AppError`。
- 搜索模式切换不改变 URL 的文本参数；面板关闭时恢复默认列表。

- [ ] **Step 4: 运行验证**

Run: `cd frontend && pnpm test src/views/public/GalleryView.spec.ts src/components/business/PictureCard.spec.ts && pnpm test:e2e --grep gallery`
Expected: 单元测试 PASS，E2E 能加载卡片并进入详情。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/views/public/GalleryView.vue frontend/src/components/business frontend/src/composables/useGalleryQuery.ts frontend/tests/e2e/gallery.spec.ts
git commit -m "feat(frontend): add public gallery with search and filters"
```

---

### Task 11: 图片详情、下载与分享

**Files:**
- Create: `frontend/src/views/public/PictureDetailView.vue`, `frontend/src/components/business/PictureMeta.vue`, `frontend/src/utils/download.ts`, `frontend/src/views/public/PictureDetailView.spec.ts`, `frontend/src/utils/download.spec.ts`
- Modify: `frontend/src/router/routes.ts`

**Interfaces:**
- Produces: `downloadPicture(url: string, filename: string): Promise<'downloaded' | 'opened'>`；`sharePicture(picture: PictureVO): Promise<'shared' | 'copied'>`。
- `PictureDetailView` 用 `pictureApi.getVO(route.params.id)`；`AppCover` 兜底；缺失 `ocrResult`/`aiAnalysis` 不渲染对应区块。
- P0 只实现下载/分享；`picture:edit`/`picture:delete`/`picture:transfer` 的按钮按权限计算但暂不渲染，P1/P2 接入。

- [ ] **Step 1: 写失败的下载与详情测试**

```ts
// frontend/src/utils/download.spec.ts
import { afterEach, expect, it, vi } from 'vitest'
import { downloadPicture } from './download'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('falls back to opening the url when fetch fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('cors')))
  const open = vi.spyOn(window, 'open').mockImplementation(() => null)
  await expect(downloadPicture('https://cos.example/p01.jpg', 'p01.jpg')).resolves.toBe('opened')
  expect(open).toHaveBeenCalled()
})
```

`PictureDetailView.spec.ts`：mock `pictureApi.getVO` 返回含 `ocrResult` 与不含 `ocrResult` 的两条；断言有/无 OCR 区块；视图权限 `permissionList: ['picture:view']` 时不出现编辑/删除/流转。

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test src/utils/download.spec.ts src/views/public/PictureDetailView.spec.ts`
Expected: FAIL。

- [ ] **Step 3: 实现详情与下载分享**

- `downloadPicture`：`fetch(url)` → `blob` → `URL.createObjectURL` → 临时 `<a download>` 点击 → revoke；任一步失败就 `window.open(url, '_blank', 'noopener')` 并返回 `'opened'`。
- `sharePicture`：优先 `navigator.share`（可用时），否则 `navigator.clipboard.writeText(location.href)`；返回 `'shared'` 或 `'copied'`。
- 详情页布局：左大图（`AppCover` + 兜底），右信息栏（名称、简介、分类、标签、尺寸、体积、格式、主色、上传者、时间、OCR/AI 折叠区）。下载/分享按钮调用上述工具，并分别调用 `logApi.download` / `logApi.share`（失败不阻塞 UI）。
- URL 使用 `route.params.id`，保持字符串。

- [ ] **Step 4: 运行验证**

Run: `cd frontend && pnpm test src/utils/download.spec.ts src/views/public/PictureDetailView.spec.ts`
Expected: 下载回退 1 条 + 详情 3 条 PASS。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/views/public/PictureDetailView.vue frontend/src/components/business/PictureMeta.vue frontend/src/utils/download.ts frontend/src/views/public/PictureDetailView.spec.ts frontend/src/utils/download.spec.ts
git commit -m "feat(frontend): add picture detail download and share"
```

---

### Task 12: 我的空间与创建空间

**Files:**
- Create: `frontend/src/views/workspace/SpacesView.vue`, `frontend/src/components/business/SpaceCard.vue`, `frontend/src/components/workspace/CreateSpaceDialog.vue`, `frontend/src/views/workspace/SpacesView.spec.ts`
- Modify: `frontend/src/router/routes.ts`

**Interfaces:**
- Consumes: `useUserStore().user.id`、`spaceApi.listPage`、`spaceUserApi.listMy`、`spaceApi.add`、`spaceApi.listLevel`。
- Produces: `SpacesView` 两个 tab：`owned`（按 `userId` 过滤）与 `joined`（`/spaceUser/list/my`）。
- 创建成功后关闭弹窗、刷新当前列表、toast 成功；**P0 不跳空间详情**（详情在 P1），在代码注释与 README 标注这一阶段行为，P1 改为跳转。

- [ ] **Step 1: 写失败的空间页测试**

```ts
// frontend/src/views/workspace/SpacesView.spec.ts
import { mount, flushPromises } from '@vue/test-utils'
import { vi } from 'vitest'
import { setActivePinia } from 'pinia'
import { createTestingPinia } from '@pinia/testing'
import SpacesView from './SpacesView.vue'
import { useUserStore } from '@/stores/user'
import { spaceApi } from '@/api/spaces'
import { spaceUserApi } from '@/api/spaces'

vi.mock('@/api/spaces', () => ({
  spaceApi: {
    listPage: vi.fn().mockResolvedValue({ current: 1, pageSize: 20, total: 1, records: [{
      id: 's1', spaceName: '林的工作室', spaceLevel: 1, spaceType: 0,
      maxSize: 0, maxCount: 100, totalSize: 0, totalCount: 0, userId: '1', permissionList: []
    }] }),
    listLevel: vi.fn().mockResolvedValue([{ value: 0, text: '免费版', maxCount: 100, maxSize: 104857600 }]),
    add: vi.fn().mockResolvedValue('s2')
  },
  spaceUserApi: { listMy: vi.fn().mockResolvedValue([]) }
}))

it('shows owned spaces and creates a new one', async () => {
  const pinia = createTestingPinia({ stubActions: false })
  setActivePinia(pinia)
  const user = useUserStore()
  user.user = { id: '1', userAccount: 'demo', userName: 'Demo', userRole: 'user' }
  user.initialized = true
  const wrapper = mount(SpacesView, { global: { plugins: [pinia] } })
  await flushPromises()
  expect(wrapper.text()).toContain('林的工作室')
  await wrapper.get('[data-test="create-space"]').trigger('click')
  await wrapper.get('[data-test="space-name"]').setValue('新空间')
  await wrapper.get('[data-test="space-level"]').setValue('0')
  await wrapper.get('[data-test="space-submit"]').trigger('submit')
  await flushPromises()
  expect(spaceApi.add).toHaveBeenCalled()
  expect(spaceApi.listPage).toHaveBeenCalledTimes(2)
})
```

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test src/views/workspace/SpacesView.spec.ts`
Expected: FAIL。

- [ ] **Step 3: 实现页面**

- 两个 tab 用 `ref<'owned' | 'joined'>('owned')`；切换时分别请求；分页 20；空态用 `AppEmpty`。
- `SpaceCard` 显示名称、等级文案、类型、图片数、角色（joined 时）。
- `CreateSpaceDialog` 字段：名称（必填）、描述、等级（来自 `listLevel`）、类型（私有/团队）；提交中禁用；成功后 emit `created`，父组件刷新。
- 创建按钮放在页头；`data-test` 属性按测试约定。

- [ ] **Step 4: 运行验证**

Run: `cd frontend && pnpm test src/views/workspace/SpacesView.spec.ts`
Expected: 1 条主流程 PASS；再补空态与 joined tab 各 1 条。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/views/workspace frontend/src/components/business/SpaceCard.vue frontend/src/components/workspace
git commit -m "feat(frontend): add my spaces and create space flow"
```

---

### Task 13: P0 集成、响应式与可访问性

**Files:**
- Create: `frontend/tests/e2e/p0.spec.ts`, `frontend/tests/e2e/a11y.spec.ts`
- Modify: `frontend/README.md`, `frontend/src/styles/*`（仅在修 bug 时）

**Interfaces:**
- Consumes: Task 1–12 的全部页面与 mock。
- E2E 路径：首页 → 图库 → 详情 → 登录 → 我的空间 → 创建空间。

- [ ] **Step 1: 写完整的 P0 E2E**

```ts
// frontend/tests/e2e/p0.spec.ts
import { test, expect } from '@playwright/test'

test('guest can browse and log in', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /进入素材库/ }).first().click()
  await expect(page).toHaveURL(/\/gallery/)
  await page.getByRole('link', { name: /混凝土美术馆/ }).first().click()
  await expect(page).toHaveURL(/\/p\/p01/)
  await page.getByRole('link', { name: /登录/ }).first().click()
  await page.getByLabel('账号').fill('demo')
  await page.getByLabel('密码').fill('12345678')
  await page.getByRole('button', { name: /登录/ }).click()
  await expect(page).toHaveURL(/\/spaces/)
})
```

`a11y.spec.ts`：390px 视口 `document.documentElement.scrollWidth <= window.innerWidth`；`reducedMotion: 'reduce'` 时首页存在 `.reduced`；Tab 键能到达图库首个卡片。

- [ ] **Step 2: 运行并确认失败**

Run: `cd frontend && pnpm test:e2e --grep "guest can browse"`
Expected: 若前面步骤有缺口则 FAIL；先修到 PASS 再进入下一步。

- [ ] **Step 3: 修集成问题并补文档**

修真实暴露的导航、鉴权、焦点或布局问题，不新增功能。`frontend/README.md` 写：启动命令、`corepack` 说明、`VITE_USE_MOCK` 切换、mock 账号、P0 范围、P1/P2 后续、已知后端缺口（成员搜索接口、API.md 权限键、真后端当前不可达）。

- [ ] **Step 4: 运行全量验证**

Run: `cd frontend && pnpm test && pnpm test:e2e && pnpm build`
Expected: Vitest、Playwright、构建全部 PASS；390px 无横向滚动。

- [ ] **Step 5: 提交**

```bash
git add frontend/tests frontend/README.md frontend/src
git commit -m "test(frontend): add p0 e2e accessibility and responsive checks"
```

---

## Self-Review

**1. Spec coverage（P0）**

| Spec 要求 | 任务 |
|-----------|------|
| 三种布局、路由懒加载、404/403 | Task 7 |
| 主题 tokens、响应式、reduced motion | Task 2、Task 9、Task 13 |
| 统一请求层、401、长 ID、pageSize | Task 3 |
| 登录守卫与权限判断 | Task 5、Task 7 |
| Mock/真接口切换 | Task 4、Task 1 |
| 加载/空/错误/确认 | Task 6、Task 10、Task 12 |
| 性能与可访问性 | Task 13 |
| 注册/登录/会话/登出/角色导航 | Task 5、Task 7、Task 8 |
| 图库浏览/分页/搜索/筛选/URL 可回放 | Task 10 |
| 以图搜图/按色搜图 | Task 10 |
| 详情/下载/分享/权限动作 | Task 11 |
| 我的空间/创建空间 | Task 12 |

P1/P2 的 spec 不在本计划内，已由 `tasks.md` 第 3–5 组覆盖，后续各出一份计划。

**2. Step scan**：每个任务有明确的失败测试、实现、验证和提交；没有“TBD”“处理边界”这类空步骤。Task 12 的“创建后不跳详情”是明确的阶段行为，不是含糊项。

**3. Type consistency**：`PictureVO.id`、`SpaceVO.id`、`LoginUserVO.id` 均为 `string`；`request<T>` 返回 `T`；`authApi.getLoginUser` 返回 `LoginUserVO`；`useGalleryQuery` 的 `filters.tags` 为 `string[]`；`downloadPicture` 在 Task 11 中返回 `'downloaded' | 'opened'`，与测试一致。

**4. Review Focus**：五条都落到具体任务——会话边界（Task 5）、长 ID（Task 3）、契约（Task 3/4）、首页生命周期（Task 9）、图片失败/跨域下载（Task 6/11）。图库的过期响应也已在 Task 10 的实现说明里要求 `requestId` 丢弃。

**5. Proportion**：本计划约 13 个任务，覆盖 P0 的可执行决策、文件边界、接口与测试；没有逐行复述页面实现代码。
