import { existsSync } from 'node:fs'
import { chromium, defineConfig, devices } from '@playwright/test'

/**
 * 受限环境可能装不上默认缓存里的 Chromium（例如缓存目录不可写）。
 * 仅在桌面项目回退到系统 Chrome，移动/WebKit 项目保持原配置。
 */
const bundledChromiumInstalled = existsSync(chromium.executablePath())

const port = Number(process.env.PLAYWRIGHT_PORT ?? 5173)
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests/e2e',
  // 本地 dev server + GSAP/图片测试共用 CPU；多 worker 并发时偶发 30s 超时。
  // 测试量不大（44 个），串行执行换取稳定、可重复的全绿结果。
  workers: 1,
  use: { baseURL, trace: 'on-first-retry' },
  webServer: {
    command: `pnpm dev --port ${port} --strictPort --bypass-lock`,
    url: baseURL,
    env: { VITE_USE_MOCK: 'true' },
    reuseExistingServer: false,
    timeout: 120_000
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        ...(bundledChromiumInstalled ? {} : { channel: 'chrome' })
      }
    },
    { name: 'mobile', use: { ...devices['iPhone 13'] } }
  ]
})
