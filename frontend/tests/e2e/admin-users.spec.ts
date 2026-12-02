import { test, expect } from '@playwright/test'

/** 管理员用户中心：查看列表并修改用户昵称。 */
test('admin can open the user center and edit a user', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('账号').fill('admin')
  await page.getByLabel('密码').fill('12345678')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page).toHaveURL(/\/spaces$/)

  await page.getByRole('button', { name: /账户菜单/ }).click()
  await page.getByRole('menuitem', { name: '后台' }).click()
  await expect(page).toHaveURL(/\/admin\/users$/)
  await expect(page.getByRole('heading', { name: '用户管理' })).toBeVisible()
  await expect(page.locator('[data-test="user-row"]').filter({ hasText: 'banned' })).toBeVisible()

  await page.locator('[data-test="edit-user-u04"]').click()
  await expect(page.getByRole('dialog', { name: '编辑用户' })).toBeVisible()
  await page.locator('[data-test="user-form-name"]').fill('已封禁用户 E2E')
  await page.locator('[data-test="user-form-submit"]').click()

  await expect(page.locator('[data-test="user-success"]')).toContainText('已更新')
  await expect(page.locator('[data-test="user-row"]').filter({ hasText: '已封禁用户 E2E' })).toBeVisible()
})
