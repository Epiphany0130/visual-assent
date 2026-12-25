import { test, expect, type Page } from '@playwright/test'

/**
 * P2 集成验收：admin 登录后跑通六个后台页面核心操作、流转审批与协作房间。
 * 数据由 MSW 内存 mock 提供，不依赖真实后端；P2 验收只覆盖桌面端。
 */
test.skip(({ isMobile }) => isMobile, 'P2 验收只覆盖桌面端')

async function loginAsAdmin(page: Page): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('账号').fill('admin')
  await page.getByLabel('密码').fill('12345678')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page).toHaveURL(/\/spaces$/)
}

test('p2: admin sections render core controls and guard destructive actions', async ({ page }) => {
  await loginAsAdmin(page)

  // 1. 用户管理：列表可见，新建/删除入口可用，删除必须先确认。
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/users$/)
  await expect(page.getByRole('heading', { name: '用户管理' })).toBeVisible()
  await expect(page.locator('[data-test="admin-breadcrumb"]')).toHaveText('后台 / 用户管理')
  await expect(page.locator('[data-test="user-row"]').filter({ hasText: 'admin' })).toBeVisible()

  await page.locator('[data-test="create-user"]').click()
  await expect(page.getByRole('dialog', { name: '新建用户' })).toBeVisible()
  await page.locator('[data-test="user-form-cancel"]').last().click()
  await expect(page.getByRole('dialog', { name: '新建用户' })).toBeHidden()

  await page.locator('[data-test="delete-user-u02"]').click()
  const deleteUser = page.getByRole('dialog', { name: '删除用户' })
  await expect(deleteUser).toBeVisible()
  await expect(deleteUser).toContainText('不可撤销')
  await page.locator('[data-test="cancel"]').click()
  await expect(deleteUser).toBeHidden()

  // 2. 图片管理：表格/审核状态可见，详情抽屉可开，删除先确认。
  await page.locator('[data-test="admin-nav-pictures"]').click()
  await expect(page).toHaveURL(/\/admin\/pictures$/)
  await expect(page.getByRole('heading', { name: '图片管理' })).toBeVisible()
  await expect(page.locator('[data-test="picture-row-p06"]')).toBeVisible()
  await expect(page.locator('[data-test="picture-status-p06"]')).toHaveText('待审核')

  await page.locator('[data-test="detail-picture-p06"]').click()
  await expect(page.getByRole('dialog', { name: '图片详情' })).toBeVisible()
  await page.locator('[data-test="picture-drawer-close"]').click()
  await expect(page.locator('[data-test="picture-drawer"]')).toBeHidden()

  await page.locator('[data-test="delete-picture-p06"]').click()
  const deletePicture = page.getByRole('dialog', { name: '删除图片' })
  await expect(deletePicture).toBeVisible()
  await expect(deletePicture).toContainText('不可撤销')
  await page.locator('[data-test="cancel"]').click()
  await expect(deletePicture).toBeHidden()

  // 3. 空间管理：列表可见，额度编辑可开，删除必须提示级联清理。
  await page.locator('[data-test="admin-nav-spaces"]').click()
  await expect(page).toHaveURL(/\/admin\/spaces$/)
  await expect(page.getByRole('heading', { name: '空间管理' })).toBeVisible()
  await expect(page.locator('[data-test="space-row-s02"]')).toBeVisible()

  await page.locator('[data-test="edit-space-s02"]').click()
  await expect(page.getByRole('dialog', { name: '编辑空间额度' })).toBeVisible()
  await page.getByRole('button', { name: '关闭编辑' }).click()
  await expect(page.locator('[data-test="space-edit-dialog"]')).toBeHidden()

  await page.locator('[data-test="delete-space-s02"]').click()
  const deleteSpace = page.getByRole('dialog', { name: '删除空间' })
  await expect(deleteSpace).toBeVisible()
  await expect(deleteSpace).toContainText('级联删除')
  await page.locator('[data-test="cancel"]').click()
  await expect(deleteSpace).toBeHidden()

  // 4. 流转审批：待审队列可见，详情可开，审核必须先经过确认弹窗。
  await page.locator('[data-test="admin-nav-transfers"]').click()
  await expect(page).toHaveURL(/\/admin\/transfers$/)
  await expect(page.getByRole('heading', { name: '流转审批' })).toBeVisible()
  await expect(page.locator('[data-test="transfer-row-t01"]')).toBeVisible()

  await page.locator('[data-test="detail-transfer-t01"]').click()
  await expect(page.getByRole('dialog', { name: '流转详情' })).toBeVisible()
  await page.locator('[data-test="transfer-drawer-close"]').click()
  await expect(page.locator('[data-test="transfer-drawer"]')).toBeHidden()

  await page.locator('[data-test="approve-transfer-t01"]').click()
  await expect(page.getByRole('dialog', { name: '审核流转' })).toBeVisible()
  await page.locator('[data-test="transfer-review-cancel"]').click()
  await expect(page.locator('[data-test="transfer-review-dialog"]')).toBeHidden()

  // 5. 操作日志：筛选表单与列表可见，详情展示格式化后的 operationDetail。
  await page.locator('[data-test="admin-nav-logs"]').click()
  await expect(page).toHaveURL(/\/admin\/logs$/)
  await expect(page.getByRole('heading', { name: '操作日志' })).toBeVisible()
  const logRow = page.locator('[data-test^="log-row-"]').first()
  await expect(logRow).toBeVisible()

  await logRow.getByRole('button', { name: '详情' }).click()
  await expect(page.locator('[data-test="log-drawer"]')).toBeVisible()
  await expect(page.locator('[data-test="log-detail"]')).toContainText('{')
  await page.locator('[data-test="log-drawer-close"]').click()
  await expect(page.locator('[data-test="log-drawer"]')).toBeHidden()

  // 6. 全站分析：三个分析区块与时间维度切换均可用。
  await page.locator('[data-test="admin-nav-analyze"]').click()
  await expect(page).toHaveURL(/\/admin\/analyze$/)
  await expect(page.getByRole('heading', { name: '全站分析' })).toBeVisible()
  await expect(page.locator('[data-test="analyze-usage"]')).toBeVisible()
  await expect(page.locator('[data-test="analyze-rank"]')).toBeVisible()
  await expect(page.locator('[data-test="analyze-user"]')).toBeVisible()

  await page.locator('[data-test="analyze-range-month"]').click()
  await expect(page.locator('[data-test="analyze-range-month"]')).toHaveAttribute(
    'aria-pressed',
    'true'
  )
})

test('p2: transfer submitted from detail can be approved by admin', async ({ page }) => {
  await loginAsAdmin(page)

  // 详情页发起流转：admin 拥有 picture:transfer 权限。
  await page.goto('/p/p01')
  await expect(page.getByRole('heading', { name: /黄昏天台/ })).toBeVisible()
  await page.locator('[data-test="action-transfer"]').click()

  const dialog = page.getByRole('dialog', { name: '发起流转' })
  await expect(dialog).toBeVisible()
  await expect(page.locator('[data-test="transfer-target-s04"]')).toBeVisible()
  await page.locator('[data-test="transfer-target-s04"]').click()
  await page.locator('[data-test="transfer-submit"]').click()

  // 提交成功后弹窗关闭，详情页状态条展示待审与记录 ID。
  const success = page.locator('[data-test="transfer-status"]')
  await expect(success).toContainText('待审核')
  await expect(success).toContainText('记录 ID')
  const transferId = (await success.textContent())?.match(/记录 ID：(\w+)/)?.[1] ?? ''
  expect(transferId).not.toBe('')

  // 后台待审队列出现新记录，通过后状态更新为已通过。
  // 用站内导航而不是 page.goto，避免刷新页面重置 MSW 内存中的流转记录。
  await page.getByRole('button', { name: /账户菜单/ }).click()
  await page.locator('[data-test="admin"]').click()
  await expect(page).toHaveURL(/\/admin\/users$/)
  await page.locator('[data-test="admin-nav-transfers"]').click()
  await expect(page.getByRole('heading', { name: '流转审批' })).toBeVisible()
  const row = page.locator(`[data-test="transfer-row-${transferId}"]`)
  await expect(row).toBeVisible()

  await page.locator(`[data-test="approve-transfer-${transferId}"]`).click()
  await expect(page.getByRole('dialog', { name: '审核流转' })).toBeVisible()
  await page.locator('[data-test="transfer-review-submit"]').click()
  await expect(page.locator('[data-test="transfer-success"]')).toContainText('已通过')

  await page.locator('[data-test="transfer-tab-all"]').click()
  await expect(page.locator(`[data-test="transfer-row-${transferId}"]`)).toBeVisible()
  await expect(page.locator(`[data-test="transfer-status-${transferId}"]`)).toHaveText('已通过')
})

test('p2: collab room shows preview note and leaves the picture unchanged', async ({ page }) => {
  await loginAsAdmin(page)

  await page.goto('/p/p01')
  await expect(page.getByRole('heading', { name: /黄昏天台/ })).toBeVisible()
  const hero = page.locator('.detail__media img')
  const originalSrc = await hero.getAttribute('src')
  expect(originalSrc).toBeTruthy()

  await page.locator('[data-test="action-collab"]').click()
  await expect(page).toHaveURL(/\/p\/p01\/room$/)
  await expect(page.getByRole('heading', { name: '协作房间' })).toBeVisible()
  await expect(page.locator('[data-test="collab-preview"]')).toBeVisible()
  await expect(page.locator('[data-test="collab-note"]')).toContainText('不会保存到图片')
  await expect(page.locator('[data-test="collab-participants"]')).toContainText('LUMEN Admin')

  // MSW 的协作 WS 在浏览器内可用时，连接状态与编辑锁也应可演示。
  const connection = page.locator('[data-test="collab-connection"]')
  await expect(connection).toBeVisible()
  await expect(connection).toContainText('已连接', { timeout: 10_000 })
  await page.locator('[data-test="collab-enter-edit"]').click()
  await expect(page.locator('[data-test="collab-exit-edit"]')).toBeVisible()
  await expect(page.locator('[data-test="collab-editor"]')).toContainText('你正在编辑')
  await page.locator('[data-test="collab-exit-edit"]').click()

  // 返回详情后图片地址不变，说明协作预览不落盘。
  await page.locator('[data-test="collab-back-detail"]').click()
  await expect(page).toHaveURL(/\/p\/p01$/)
  await expect(page.getByRole('heading', { name: /黄昏天台/ })).toBeVisible()
  await expect(page.locator('.detail__media img')).toHaveAttribute('src', originalSrc!)
})

test('p2: an editor can collect a public copy and immediately move a personal picture to a team', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('账号').fill('demo')
  await page.getByLabel('密码').fill('12345678')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page).toHaveURL(/\/spaces$/)

  await page.goto('/p/p02')
  await page.locator('[data-test="action-collect"]').click()
  const targets = page.locator('#collect-space-form select')
  await expect(targets.locator('option[value="s03"]')).toHaveCount(0)
  await targets.selectOption('s02')
  await page.locator('[data-test="collect-submit"]').click()
  await expect(page.locator('[data-test="action-status"]')).toContainText('Team 协作空间')
  await expect(page.locator('[data-test="action-collect"]')).toBeVisible()

  await page.goto('/p/p33')
  await page.locator('[data-test="action-transfer"]').click()
  await expect(page.locator('[data-test="transfer-target-s03"]')).toHaveCount(0)
  await page.locator('[data-test="transfer-target-s02"]').click()
  await page.getByRole('button', { name: '确认移动' }).click()
  await expect(page.locator('[data-test="transfer-status"]')).toContainText('已执行')
  await expect(page.locator('[data-test="action-collab"]')).toBeVisible()
  await expect(page.locator('[data-test="action-transfer"]')).toHaveCount(0)
})
