import { test, expect } from '@playwright/test'

test('applies LUMEN tokens', async ({ page }) => {
  await page.goto('/')
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(bg).toBe('rgb(10, 11, 13)')
  const volt = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--volt').trim()
  )
  expect(volt).toBe('#C8FF2E')
})

test('keeps LUMEN surface tokens distinct', async ({ page }) => {
  await page.goto('/')
  const surfaces = await page.evaluate(() =>
    ['--night', '--charcoal', '--ash', '--dusk'].map((name) => {
      const probe = document.createElement('div')
      probe.style.backgroundColor = `var(${name})`
      document.body.appendChild(probe)
      return getComputedStyle(probe).backgroundColor
    })
  )

  expect(new Set(surfaces).size).toBe(4)
})
