import { test, expect } from '@playwright/test'

test('gallery loads public cards and opens the picture route', async ({ page }) => {
  await page.goto('/gallery')
  await expect(page.getByRole('heading', { name: '公共图库' })).toBeVisible()
  const firstCard = page.getByRole('link', { name: /黄昏天台/ }).first()
  await expect(firstCard).toBeVisible()
  await firstCard.click()
  await expect(page).toHaveURL(/\/p\/p01$/)
})

test('gallery restores search and sort from the URL and writes searches back', async ({ page }) => {
  await page.goto('/gallery?q=%E9%9C%93%E8%99%B9&sort=ascend')
  const search = page.locator('[data-test="search"]')
  await expect(search).toHaveValue('霓虹')
  await expect(page.locator('[data-test="sort"]')).toHaveValue('ascend')
  await expect(page.getByRole('link', { name: /霓虹招牌/ }).first()).toBeVisible()

  await search.fill('美术馆')
  await search.press('Enter')
  await expect(page).toHaveURL(/q=/)
})

test('gallery paginates with explicit page controls', async ({ page }) => {
  await page.goto('/gallery')
  await expect(page.locator('[data-test="gallery-pager"]')).toContainText('第 1 / 2 页')
  await expect(page.locator('[data-test="picture-card"]')).toHaveCount(20)

  await page.locator('[data-test="gallery-next"]').click()
  await expect(page).toHaveURL(/page=2/)
  await expect(page.locator('[data-test="gallery-pager"]')).toContainText('第 2 / 2 页')
  await expect(page.locator('[data-test="picture-card"]')).toHaveCount(12)
  await expect(page.locator('[data-test="gallery-next"]')).toBeDisabled()

  await page.locator('[data-test="gallery-page-1"]').click()
  await expect(page).not.toHaveURL(/page=2/)
  await expect(page.locator('[data-test="gallery-pager"]')).toContainText('第 1 / 2 页')
})

test('runs AI search only when selected and can return to keyword search', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('账号').fill('demo')
  await page.getByLabel('密码').fill('12345678')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page).toHaveURL(/\/spaces$/)
  await page.goto('/gallery')
  await page.getByRole('searchbox', { name: '搜索图库' }).fill('找冷色横图')
  const ai = page.getByRole('button', { name: 'AI 搜索' })
  await ai.click()
  await expect(ai).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/AI 搜索找到 [1-9] 张图片/)).toBeVisible()
  await expect(page.locator('[data-test="picture-card"]').first()).toBeVisible()

  const keyword = page.getByRole('button', { name: '搜索', exact: true })
  await keyword.click()
  await expect(keyword).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('没有找到符合条件的图片')).toBeVisible()
  const input = page.getByRole('searchbox', { name: '搜索图库' })
  await input.fill('相机')
  await ai.click()
  await expect(page.locator('[data-test="picture-card"]').first()).toContainText('相机')
  await input.fill('猫')
  await ai.click()
  await expect(page.getByText('AI 搜索找到 0 张图片')).toBeVisible()
  await expect(page.locator('[data-test="picture-card"]')).toHaveCount(0)
})
