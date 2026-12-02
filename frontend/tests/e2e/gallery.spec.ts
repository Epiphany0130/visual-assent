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
