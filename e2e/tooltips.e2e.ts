import { expect, test } from '@playwright/test'

test('graph buttons explain their purpose on hover and keyboard focus', async ({ page }) => {
  await page.goto('/')
  const zoom = page.getByRole('button', { name: 'Zoom in', exact: true })
  await zoom.hover()
  const tip = page.getByRole('tooltip')
  await expect(tip).toHaveText('Zoom in on the graph')
  await expect(zoom).toHaveAttribute('aria-describedby', 'calculator-button-tooltip')
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await page.getByRole('button', { name: 'Scientific lab', exact: true }).focus()
  await expect(tip).toHaveText('Explore scientific examples')
  await page.getByRole('button', { name: 'Scientific lab', exact: true }).click()
  await expect(tip).toHaveCount(0)
  await page.getByRole('button', { name: 'Close dialog' }).hover()
  await expect(tip).toHaveText('Close this dialog')
})

test('tooltips stay inside the viewport on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Zoom out', exact: true }).hover()
  const tip = page.getByRole('tooltip')
  await expect(tip).toBeVisible()
  const box = (await tip.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(320)
})
