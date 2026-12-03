import { test, expect } from '@playwright/test'

/**
 * P0 主路径：首页 → 图库 → 详情 → 登录 → 我的空间 → 创建空间 → 空间详情。
 * mock 账号 demo / 12345678。
 */
test('guest can browse, log in and create a space', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /进入素材库/ }).first().click()
  await expect(page).toHaveURL(/\/gallery$/)
  await page.getByRole('link', { name: '浏览图库' }).click()
  await expect(page.getByRole('heading', { name: '公共图库' })).toBeVisible()

  const firstCard = page.getByRole('link', { name: /黄昏天台/ }).first()
  await expect(firstCard).toBeVisible()
  await firstCard.click()
  await expect(page).toHaveURL(/\/p\/p01$/)
  await expect(page.getByRole('heading', { name: /黄昏天台/ })).toBeVisible()

  // 详情主图保留素材自身的 1600 × 1000 比例，并用 contain 完整展示。
  const hero = page.locator('.detail__media .app-cover')
  await expect(hero).toBeVisible()
  const heroBox = await hero.boundingBox()
  expect(heroBox).not.toBeNull()
  expect(heroBox!.width / heroBox!.height).toBeCloseTo(1600 / 1000, 1)
  await expect(page.locator('.detail__media img')).toHaveCSS('object-fit', 'contain')

  await page.getByRole('link', { name: '登录', exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('账号').fill('demo')
  await page.getByLabel('密码').fill('12345678')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page).toHaveURL(/\/spaces$/)
  await expect(page.getByRole('heading', { name: '我的空间' })).toBeVisible()

  // 可见昵称必须进入账户菜单按钮的可访问名称。
  await expect(page.getByRole('button', { name: /账户菜单.*Demo 创作者/ })).toBeVisible()

  await page.getByRole('button', { name: '新建空间' }).click()
  const dialog = page.getByRole('dialog', { name: '创建空间' })
  await expect(dialog).toBeVisible()
  await page.getByLabel('空间名称').fill('P0 验收空间')
  await dialog.getByRole('button', { name: '创建空间', exact: true }).click()

  await expect(dialog).toBeHidden()
  await expect(page.locator('[data-test="space-success"]')).toHaveText('空间创建成功')
  const newCard = page
    .locator('[data-test="space-card-link"]')
    .filter({ hasText: 'P0 验收空间' })
  await expect(newCard).toBeVisible()
  await newCard.click()
  await expect(page).toHaveURL(/\/spaces\/s\d+$/)
  await expect(page.getByRole('heading', { name: 'P0 验收空间' })).toBeVisible()
  await expect(page.locator('[data-test="space-pictures-empty"]')).toContainText('还没有图片')
})

test('opens a personal space and lists its pictures', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('账号').fill('demo')
  await page.getByLabel('密码').fill('12345678')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page).toHaveURL(/\/spaces$/)

  await page.getByRole('link', { name: /Demo 私人空间/ }).first().click()
  await expect(page).toHaveURL(/\/spaces\/s01$/)
  await expect(page.getByRole('heading', { name: 'Demo 私人空间' })).toBeVisible()
  await expect(page.locator('[data-test="space-detail-picture"]').first()).toBeVisible()
})

/**
 * 封禁账号：登录成功但不进入工作台，留在登录页显示封禁提示；受保护路由仍被守卫拦回。
 */
test('banned account stays on login and cannot enter spaces', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('账号').fill('banned')
  await page.getByLabel('密码').fill('12345678')
  await page.getByRole('button', { name: '登录', exact: true }).click()

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.locator('[data-test="banned-message"]')).toContainText('账号已封禁')
  await expect(page.getByRole('button', { name: '账户菜单：账号已封禁' })).toBeVisible()

  await page.goto('/spaces')
  await expect(page).toHaveURL(/\/login/)
})

/**
 * 新路由从顶部开始；浏览器后退时恢复进入详情前的滚动位置。
 * 用 DOM click 触发导航，避免 Playwright 为点击自动滚动而改写保存位置。
 * 后退时图库会先渲染加载骨架，较大的位置会被浏览器按骨架高度截断，
 * 因此这里断言保存位置仍然生效（非 0），而不是精确等于离开时的值。
 */
test('opens a new route at the top and restores the gallery scroll on back', async ({ page }) => {
  await page.goto('/gallery/browse')
  await expect(page.getByRole('link', { name: /黄昏天台/ }).first()).toBeVisible()

  await page.evaluate(() => window.scrollTo(0, 120))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  await page.evaluate(() => {
    document.querySelector<HTMLAnchorElement>('.picture-card__link')?.click()
  })

  await expect(page).toHaveURL(/\/p\/p01$/)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)

  await page.goBack()
  await expect(page).toHaveURL(/\/gallery\/browse$/)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
})
