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

test('applies LUMEN tokens to filled Arco controls and surfaces', async ({ page }) => {
  await page.goto('/')
  const result = await page.evaluate(() => {
    const button = document.createElement('button')
    button.className = 'arco-btn arco-btn-primary'
    button.textContent = 'LUMEN'
    document.body.appendChild(button)

    const resolve = (name: string) => {
      const probe = document.createElement('div')
      probe.style.backgroundColor = `var(${name})`
      document.body.appendChild(probe)
      return getComputedStyle(probe).backgroundColor
    }

    return {
      foreground: getComputedStyle(button).color,
      background: getComputedStyle(button).backgroundColor,
      surfaces: ['--color-bg-2', '--color-bg-4', '--color-bg-5', '--color-neutral-2'].map(resolve)
    }
  })

  expect(result.foreground).toBe('rgb(10, 11, 13)')
  expect(result.background).toBe('rgb(200, 255, 46)')
  expect(new Set(result.surfaces).size).toBe(4)
})
