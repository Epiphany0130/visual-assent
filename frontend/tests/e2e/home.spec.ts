import { test, expect } from '@playwright/test'

test('renders six chapters and a gallery CTA', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /每一帧/ })).toBeVisible()
  await expect(page.getByText('06 / THE ARCHIVE')).toBeAttached()
  await expect(page.locator('.hdr-status')).toHaveText('UTC+08:00 · SHANDONG')
  await expect(page.locator('.s1-meta').getByText('UTC+08:00', { exact: true })).toBeAttached()
  await expect(page.locator('.s1-meta').getByText('SHANDONG', { exact: true })).toBeAttached()
  await expect(page.getByRole('link', { name: /进入素材库/ }).first()).toHaveAttribute(
    'href',
    '/gallery'
  )
  // 沉浸式首页自带 header，访客也能直接登录/注册。
  await expect(page.getByRole('link', { name: '登录', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: '注册', exact: true })).toBeVisible()
})

test('keeps the header clusters clear at desktop widths', async ({ page, isMobile }) => {
  // 首页 header 在桌面断点才显示六章进度；移动端由 390px 溢出检查覆盖。
  test.skip(isMobile, 'desktop header geometry')

  for (const width of [1024, 1100, 1280, 1366, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.locator('.hdr-segs')).toBeVisible()
    await expect(page.locator('.hdr-right .account-menu')).toBeVisible()

    const geometry = await page.evaluate(() => {
      const segs = document.querySelector<HTMLElement>('.hdr-segs')!
      const right = document.querySelector<HTMLElement>('.hdr-right')!
      const account = document.querySelector<HTMLElement>('.hdr-right .account-menu')!
      const segsBox = segs.getBoundingClientRect()
      const rightBox = right.getBoundingClientRect()
      return {
        gap: rightBox.left - (segsBox.left + segsBox.width),
        accountWidth: account.getBoundingClientRect().width,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth
      }
    })

    // 右侧簇必须从章节进度结束处之后再开始，留出至少 8px 视觉间隔。
    expect(geometry.gap, `${width}px 下 .hdr-right 与 .hdr-segs 重叠`).toBeGreaterThan(8)
    expect(geometry.accountWidth, `${width}px 下账户菜单不可见`).toBeGreaterThan(0)
    expect(geometry.scrollWidth, `${width}px 下出现横向滚动`).toBeLessThanOrEqual(
      geometry.innerWidth
    )
  }
})

test('falls back to static chapters with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/reduced/)
})

test('keeps a single pinned stage after leaving and returning', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /进入素材库/ }).first().click()
  await expect(page).toHaveURL(/\/gallery$/)
  await page.getByRole('link', { name: 'LUMEN', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('.pin-spacer')).toHaveCount(1)
})

test('shows the live site stats from /site/stats on the archive scene', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /每一帧/ })).toBeVisible()
  const stats = await page.evaluate(async () => (await fetch('/api/site/stats')).json())
  const read = async (selector: string) =>
    Number((await page.locator(selector).innerText()).replace(/,/g, ''))
  await expect.poll(() => read('.assets')).toBe(Number(stats.data.pictureCount))
  expect(await read('.spaces')).toBe(Number(stats.data.spaceCount))
  expect(await read('.downloads')).toBe(Number(stats.data.downloadCount))
  expect(await read('.generated')).toBe(Number(stats.data.aiGeneratedCount))
})


test('fills the ingest wall with public gallery images', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const response = page.waitForResponse((result) => result.url().endsWith('/api/picture/list/page/vo'))
  await page.goto('/')
  const { data } = await (await response).json()
  expect(data.records.length).toBeGreaterThan(0)

  const grid = page.locator('.s2-grid')
  await expect(grid.locator('.s2-card')).toHaveCount(8)
  const image = grid.locator('img').first()
  await expect(image).toHaveAttribute('src', data.records[0].thumbnailUrl || data.records[0].url)
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0)
})
