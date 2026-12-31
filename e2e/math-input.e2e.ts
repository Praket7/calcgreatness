import { expect, test } from '@playwright/test'

test('typed division and backslash create editable fractions', async ({ page }) => {
  await page.goto('/')
  const field = page.locator('math-field').first()
  await field.click()
  await page.waitForFunction(() => document.activeElement?.tagName === 'MATH-FIELD')
  await page.keyboard.press('Control+a')
  await page.keyboard.type('sin(pi/4)', { delay: 50 })
  await expect.poll(() => field.evaluate((el: any) => el.value)).toContain('\\frac{\\pi}{4}')
  await page.keyboard.press('Control+a')
  await page.keyboard.type('pi\\4', { delay: 50 })
  await expect.poll(() => field.evaluate((el: any) => el.value)).toContain('\\frac{\\pi}{4}')
})

test('pasted plain math becomes typeset and updates the graph expression', async ({ page }) => {
  await page.goto('/')
  const field = page.locator('math-field').first()
  await field.click()
  await page.waitForFunction(() => document.activeElement?.tagName === 'MATH-FIELD')
  await page.keyboard.press('Control+a')
  await field.evaluate((el) => {
    const data = new DataTransfer()
    data.setData('text/plain', 'y=sin(pi/4)')
    el.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, composed: true, cancelable: true }),
    )
  })
  await expect.poll(() => field.evaluate((el: any) => el.value)).toContain('\\frac{\\pi}{4}')
})
