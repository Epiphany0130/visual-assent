import { existsSync } from 'node:fs'
import { chromium, defineConfig, devices } from '@playwright/test'

/**
 * 受限环境可能装不上默认缓存里的 Chromium（例如缓存目录不可写）。
 * 仅在桌面项目回退到系统 Chrome，移动/WebKit 项目保持原配置。
 */
const bundledChromiumInstalled = existsSync(chromium.executablePath())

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
