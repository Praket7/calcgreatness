import { test, expect } from '@playwright/test'
import { catalog } from '../src/lib/labCatalog'

test('every scientific example opens from search and returns a result on mobile', async ({ page }) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/')
  for (const [name] of catalog) {
    await page.locator('.command-launcher').click()
    await page.getByRole('combobox', { name: 'Search commands' }).fill(name)
    await expect(page.getByRole('option', { selected: true }).locator('strong')).toHaveText(name)
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Scientific lab', exact: true })
    await expect(dialog.getByRole('heading', { name, exact: true })).toBeVisible()
    await expect(dialog.locator('output')).not.toBeEmpty()
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth), name).toBeLessThanOrEqual(1)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
})
test('lab inputs survive reload and invalid values replace stale answers', async ({ page }) => {
  await page.goto('/')
  const lab = page.getByRole('button', { name: 'Scientific lab', exact: true })
  await lab.click()
  const order = page.getByLabel('Order', { exact: true })
  await order.fill('20')
  await page.getByRole('button', { name: 'Calculate', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('12')
  await expect(page.locator('.research-lab output')).toHaveCount(0)
  await order.fill('0')
  await page.reload()
  await lab.click()
  await expect(order).toHaveValue('0')
  await expect(page.locator('.research-lab output')).toContainText('-0.3971498')
  await page.getByText('Reset example').click()
  await expect(order).toHaveValue('2')
})

test('the finite-element reference resolves the quadratic solution on successively finer meshes', async ({
  page,
}) => {
  await page.goto('/')
  await page.locator('.command-launcher').click()
  await page.getByRole('combobox', { name: 'Search commands' }).fill('Poisson')
  await page.keyboard.press('Enter')
  await page.getByText('Check a uniform mesh against an exact solution').click()
  await page.getByRole('combobox', { name: 'Reference elements' }).selectOption('64')
  const cells = page.locator('.mesh-example tbody tr').last().getByRole('cell')
  await expect(cells.first()).toHaveText('512')
  expect(Number(await cells.last().innerText())).toBeLessThan(1e-10)
})

test('a named graph retains its edited visibility when reloaded', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Hide expression' }).first().click()
  await page.locator('.save-button').click()
  await page.getByLabel('Graph name').fill('Curve comparison')
  await page.getByRole('dialog').getByRole('button', { name: 'Save graph', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Show expression', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Saved graphs', exact: true }).click()
  await expect(page.getByRole('dialog').getByText('Curve comparison', { exact: true })).toBeVisible()
})
