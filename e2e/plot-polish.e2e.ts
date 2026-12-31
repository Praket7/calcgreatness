import { expect, test, type Page } from '@playwright/test'

async function openTool(page: Page, name: string) {
  await page.getByRole('button', { name: /Open command palette/ }).click()
  await page.getByRole('combobox', { name: 'Search commands' }).fill(name)
  await page.getByRole('option').filter({ hasText: name }).first().click()
}

test('construction plane zooms at the pointer and resets', async ({ page }) => {
  await page.goto('/')
  await openTool(page, 'Open computational geometry')
  const plane = page.getByRole('application', { name: /Construction plane/ })
  const scene = plane.locator('g[transform]')
  const initial = await scene.getAttribute('transform')
  await plane.hover()
  await page.mouse.wheel(0, -180)
  await expect.poll(() => scene.getAttribute('transform')).not.toBe(initial)
  await page.getByRole('button', { name: 'Reset view' }).click()
  await expect(scene).toHaveAttribute('transform', initial!)
  await plane.focus()
  await page.keyboard.press('+')
  await expect.poll(() => scene.getAttribute('transform')).not.toBe(initial)
  await page.keyboard.press('Home')
  await expect(scene).toHaveAttribute('transform', initial!)
})

test('limit formulas are typeset and calculation details stay collapsed', async ({ page }) => {
  await page.goto('/')
  await openTool(page, 'Open multivariable calculus')
  await page.getByRole('button', { name: 'One-sided limits' }).click()
  await expect(page.locator('.limit-controls math-span')).toHaveCount(1)
  await expect(page.locator('.limit-formula math-span')).toHaveCount(1)
  await expect(page.locator('.limit-reasoning details')).not.toHaveAttribute('open', '')
  await page.getByText('Calculation details').click()
  await expect(page.locator('.limit-reasoning details')).toHaveAttribute('open', '')
})

test('clicking below expressions adds a focused row', async ({ page }) => {
  await page.goto('/')
  const rows = page.locator('.expression-row')
  const count = await rows.count()
  await page.getByRole('button', { name: 'Add expression below' }).click()
  await expect(rows).toHaveCount(count + 1)
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('MATH-FIELD')
})
