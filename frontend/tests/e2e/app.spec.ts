import { test, expect } from '@playwright/test'

test('boots the app', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /每一帧/ })).toBeVisible()
})
