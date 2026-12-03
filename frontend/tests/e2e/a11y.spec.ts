import { test, expect, type Page } from '@playwright/test'

/** 固定 390px 视口，确保响应式检查与设备 project 无关。 */
test.use({ viewport: { width: 390, height: 844 } })

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const sizes = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth
  }))
  expect(
    sizes.scrollWidth,
    `页面出现横向滚动：scrollWidth=${sizes.scrollWidth} > innerWidth=${sizes.innerWidth}`
  ).toBeLessThanOrEqual(sizes.innerWidth)
}

test('390px pages do not scroll horizontally', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /每一帧/ })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.goto('/gallery/browse')
  await expect(page.getByRole('heading', { name: '公共图库' })).toBeVisible()
  await expect(page.locator('[data-test="picture-card"]').first()).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.goto('/p/p01')
  await expect(page.getByRole('heading', { name: /黄昏天台/ })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.goto('/login')
  await expect(page.getByRole('heading', { name: '登录' })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.getByLabel('账号').fill('demo')
  await page.getByLabel('密码').fill('12345678')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page).toHaveURL(/\/spaces$/)
  await expect(page.getByRole('heading', { name: '我的空间' })).toBeVisible()
  await expect(page.locator('[data-test="space-card-link"]').first()).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('reduced motion renders the six chapters statically', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')

  await expect(page.locator('html')).toHaveClass(/reduced/)
  const scenes = page.locator('.scene')
  await expect(scenes).toHaveCount(6)
  for (let index = 0; index < 6; index++) {
    await expect(scenes.nth(index)).toBeVisible()
    await expect(scenes.nth(index)).not.toHaveCSS('opacity', '0')
  }
  await expect(page.locator('.pin-spacer')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: /每一帧/ })).toBeVisible()
})

test('keyboard navigation reaches a gallery card with a visible focus ring', async ({
  page,
  browserName
}) => {
  await page.goto('/gallery/browse')
  const card = page.locator('.picture-card__link').first()
  await expect(card).toBeVisible()

  // macOS WebKit 默认 Tab 只走表单控件；Option+Tab（Alt+Tab）才会遍历全部控件。
  const key = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  let reached = false
  for (let step = 0; step < 40 && !reached; step++) {
    await page.keyboard.press(key)
    reached = await card.evaluate((element) => element === document.activeElement)
  }
  expect(reached, `${key} 应能到达图库首个卡片`).toBe(true)

  const ring = await card.evaluate((element) => {
    const style = getComputedStyle(element)
    return {
      style: style.outlineStyle,
      width: Number.parseFloat(style.outlineWidth),
      color: style.outlineColor
    }
  })
  expect(ring.style).not.toBe('none')
  expect(ring.width).toBeGreaterThan(0)
  expect(ring.color).toBe('rgb(200, 255, 46)')
})

test('create-space dialog moves focus inside, traps Tab and closes on Escape', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('账号').fill('demo')
  await page.getByLabel('密码').fill('12345678')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page).toHaveURL(/\/spaces$/)

  await page.getByRole('button', { name: '新建空间' }).click()
  const dialog = page.getByRole('dialog', { name: '创建空间' })
  await expect(dialog).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await expect(page.getByLabel('空间名称')).toBeFocused()

  for (let step = 0; step < 12; step++) {
    await page.keyboard.press('Tab')
    const inside = await page.evaluate(
      () => document.activeElement?.closest('[role="dialog"]') !== null
    )
    expect(inside, `第 ${step + 1} 次 Tab 后焦点应仍在弹窗内`).toBe(true)
  }

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})
