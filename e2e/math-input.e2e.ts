import { expect, test } from '@playwright/test'
import { compileExpression } from '../src/lib/math'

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

test('named shortcuts render in the editor and persist usable expressions', async ({ page }) => {
  await page.goto('/')
  const field = page.locator('math-field').first()
  await field.click()
  await page.waitForFunction(() => document.activeElement?.tagName === 'MATH-FIELD')
  for (const [input, latex, expected] of [
    ['y=sqrt(9)', '\\sqrt', 3],
    ['y=cbrt(8)', '\\sqrt[3]', 2],
    ['y=abs(-3)', '\\operatorname', 3],
    ['y=ln(e)', '\\operatorname', 1],
    ['y=asin(0)', '\\arcsin', 0],
    ['y=floor(2.8)', '\\operatorname', 2],
    ['y=log10(100)', '\\operatorname', 2],
    ['y=log2(8)', '\\operatorname', 3],
    ['y=asinh(0)', '\\operatorname', 0],
    ['y=ceil(2.1)', '\\operatorname', 3],
    ['y=pi', '\\pi', Math.PI],
    ['y=sin(pi/4)', '\\frac', Math.SQRT1_2],
  ]) {
    await field.evaluate((el: any) => { el.setValue(''); el.focus() })
    await expect.poll(() => field.evaluate((el: any) => el.value)).toBe('')
    await page.keyboard.type(input, { delay: 35 })
    await expect.poll(() => field.evaluate((el: any) => el.value)).toContain(latex)
    const ascii = await field.evaluate((el: any) => el.getValue('ascii-math'))
    try {
      expect(compileExpression(ascii.slice(ascii.indexOf('=') + 1))()).toBeCloseTo(expected as number, 8)
    } catch (error) {
      throw new Error(String(input) + ' produced ' + ascii + ': ' + String(error))
    }
  }
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem('calcgreatness.workspace.v1') || '{}').rows?.[0]?.expr,
      ),
    )
    .toContain('sin')
})
