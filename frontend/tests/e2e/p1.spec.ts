import { Buffer } from 'node:buffer'
import { test, expect } from '@playwright/test'

/** 1×1 透明 PNG，仅用于触发 mock 上传流程，不依赖磁盘文件。 */
const SMALL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64'
)

/**
 * P1 集成验收：demo 登录 → 私人空间 → 图片 → 上传 → 成员邀请 → 分析 → AI 生图。
 * mock 账号 demo / 12345678；状态保存在 MSW 内存中，因此断言均使用相对值。
 * P1 验收只覆盖桌面端，run 全量 e2e 时在 mobile/WebKit 项目跳过。
 */
test.skip(({ isMobile }) => isMobile, 'P1 验收只覆盖桌面端')
test('p1: space tabs, upload, member invite, analysis and ai generation', async ({ page }) => {
  const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  const projectName = `P1-${runId}`
  const prompt = `P1 验收 ${runId} 黄昏天台的霓虹招牌与青柠色轮廓光`

  await page.goto('/login')
  await page.getByLabel('账号').fill('demo')
  await page.getByLabel('密码').fill('12345678')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page).toHaveURL(/\/spaces$/)

  // 1. 进入 Demo 私人空间，图片 tab 默认选中且有内容。
  await page.getByRole('link', { name: /Demo 私人空间/ }).first().click()
  await expect(page).toHaveURL(/\/spaces\/s01$/)
  await expect(page.getByRole('heading', { name: 'Demo 私人空间' })).toBeVisible()
  await expect(page.locator('[data-test="space-tab-pictures"]')).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await expect(page.locator('[data-test="space-detail-picture"]').first()).toBeVisible()
  const pictureCount = page.locator('[data-test="space-pictures-count"]')
  const before = Number((await pictureCount.textContent())?.match(/\d+/)?.[0] ?? 0)
  expect(before).toBeGreaterThan(0)

  // 2. 上传 tab：用内存 buffer 选择一个小 PNG，成功后会刷新空间额度。
  await page.locator('[data-test="space-tab-upload"]').click()
  const quota = page.locator('[data-test="upload-quota-text"]')
  const quotaBefore = Number((await quota.textContent())?.match(/\d+/)?.[0] ?? 0)
  await page.locator('[data-test="upload-project-name"]').fill(projectName)
  await page.locator('[data-test="upload-input"]').setInputFiles({
    name: `${projectName}.png`,
    mimeType: 'image/png',
    buffer: SMALL_PNG
  })
  await expect(quota).toHaveText(new RegExp(`^${quotaBefore + 1} /`), { timeout: 10_000 })

  // 3. 回到图片 tab：数量 +1，且新图片按创建时间排在第一页。
  await page.locator('[data-test="space-tab-pictures"]').click()
  await expect(pictureCount).toHaveText(`${before + 1} 张`, { timeout: 10_000 })
  await expect(page.locator('[data-test="space-detail-picture"]').filter({ hasText: projectName })).toBeVisible()

  // 4. 成员 tab：若上次运行残留 team，先移除，保证邀请流程可重复执行。
  await page.locator('[data-test="space-tab-members"]').click()
  await expect(page.locator('[data-test="space-members"]')).toBeVisible()
  const teamRow = page.locator('[data-test="member-row"]').filter({ hasText: 'team' })
  if ((await teamRow.count()) > 0) {
    await teamRow.getByRole('button', { name: '移除' }).click()
    await page
      .getByRole('dialog', { name: '移除成员' })
      .getByRole('button', { name: '移除', exact: true })
      .click()
    await expect(teamRow).toHaveCount(0)
  }

  await page.locator('[data-test="member-search"]').fill('team')
  await page.locator('[data-test="member-search-submit"]').click()
  const searchResult = page
    .locator('[data-test="member-search-result"]')
    .filter({ hasText: 'team' })
  await expect(searchResult).toBeVisible()
  await searchResult.click()
  await expect(page.locator('[data-test="member-add-panel"]')).toBeVisible()
  await page.locator('[data-test="member-add-role"]').selectOption('viewer')
  await page.locator('[data-test="member-add"]').click()
  const invitedRow = page.locator('[data-test="member-row"]').filter({ hasText: 'team' })
  await expect(invitedRow).toBeVisible()
  await expect(invitedRow.locator('[data-test="member-role"]')).toHaveValue('viewer')

  // 5. 分析 tab：五类图表标题齐全。
  await page.locator('[data-test="space-tab-analysis"]').click()
  const analysis = page.locator('[data-test="space-analysis"]')
  await expect(analysis).toBeVisible()
  await expect(analysis.locator('[data-test="chart-title"]')).toHaveCount(5)
  for (const title of ['空间用量', '图片分类', '标签分布', '图片大小', '上传行为']) {
    await expect(analysis.getByRole('heading', { name: title, exact: true })).toBeVisible()
  }

  // 6. AI 页：提交唯一 prompt，等待轮询到达成功并确认已入库公共图库。
  await page.goto('/ai')
  await expect(page.getByRole('heading', { name: 'AI 生图' })).toBeVisible()
  await page.locator('[data-test="ai-prompt"]').fill(prompt)
  await page.locator('[data-test="generate"]').click()
  await expect(page.locator('[data-test="result-success"]')).toContainText('已存入公共图库', {
    timeout: 15_000
  })
  await expect(page.locator('[data-test="history"]')).toContainText(prompt)
})
