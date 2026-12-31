import { expect, test, type Page } from '@playwright/test'

async function launch(page: Page, label: string) {
  await page.getByRole('button', { name: /Open command palette/ }).click()
  await page.getByRole('combobox', { name: 'Search commands' }).fill(label)
  await page.getByRole('option').filter({ hasText: label }).first().click()
}

test('saved graph scenario comparison sweeps a shared parameter responsively', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.addInitScript(() => {
    const make = (title: string, value: string, output: string) => ({
      version: 1,
      title,
      rows: [
        {
          id: `${title}-a`,
          kind: 'expression',
          latex: `a=${value}`,
          expr: `a=${value}`,
          color: '#c74440',
          visible: true,
        },
        {
          id: `${title}-z`,
          kind: 'expression',
          latex: output,
          expr: output,
          color: '#2d70b3',
          visible: true,
        },
      ],
      bounds: { xMin: -10, xMax: 10, yMin: -6, yMax: 6 },
      settings: { grid: true, axes: true, numbers: true, degrees: false, aspect: true },
      annotations: { points: [], measurements: [] },
    })
    localStorage.setItem(
      'calcgreatness.library.v1',
      JSON.stringify([
        { id: 'square', updated: 1, workspace: make('Square', '1', 'z=a^2') },
        { id: 'linear', updated: 2, workspace: make('Linear', '2', 'z=2*a+3') },
      ]),
    )
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Saved graphs' }).click()
  await page.getByRole('button', { name: 'Compare graphs' }).click()
  const dialog = page.getByRole('dialog', { name: 'Compare saved graphs' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Square').check()
  await dialog.getByLabel('Linear').check()
  await dialog.getByLabel('Sweep from').fill('-1')
  await dialog.getByLabel('Sweep to').fill('1')
  await expect(dialog.getByRole('table')).toContainText('1')
  await expect(dialog.getByRole('table')).toContainText('5')
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('specialized workspace chunks load only when opened', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.command-launcher')).toBeVisible()
  const initialScripts = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .filter((entry) => /\.(js|tsx)(\?|$)/.test(entry.name))
      .map((entry) => entry.name),
  )
  expect(initialScripts.some((url) => url.includes('UnitsWorkspace'))).toBe(false)

  await launch(page, 'Open unit calculator')
  await expect(page.getByRole('textbox', { name: 'Expression' })).toBeVisible()
  const loadedScripts = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .filter((entry) => /\.(js|tsx)(\?|$)/.test(entry.name))
      .map((entry) => entry.name),
  )
  expect(loadedScripts.some((url) => url.includes('UnitsWorkspace'))).toBe(true)
  expect(loadedScripts.length).toBeGreaterThan(initialScripts.length)
})

test('share link is generated on demand and restores the current graph', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Share graph' }).click()
  const link = page.getByRole('textbox', { name: 'Graph share link' })
  await expect(link).toHaveValue(/^http:\/\/[^#]+#graph=[A-Za-z0-9_-]+$/)
  const shared = await link.inputValue()
  const shareHash = new URL(shared).hash

  await page.getByRole('button', { name: 'Close dialog' }).click()
  await page.goto('about:blank')
  await page.goto(shared)
  await expect(page.locator('math-field').first()).toHaveJSProperty('value', 'y=\\sin(x)')
  await expect.poll(() => new URL(page.url()).hash).toBe('')
  expect(shareHash).toMatch(/^#graph=/)
})

test('compact navigation keeps every workspace launcher reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')

  await page.getByRole('button', { name: /Open command palette/ }).click()
  await expect(page.getByRole('option', { name: /Open calculation notebook/ })).toBeVisible()
  await page.getByRole('option', { name: /Open complex numbers/ }).click()
  await expect(page.getByRole('dialog', { name: 'Complex function explorer' })).toBeVisible()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
})

test('mobile shared controls keep comfortable touch targets and visible keyboard focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')

  const add = page.getByRole('button', { name: 'Add item' })
  const undo = page.getByRole('button', { name: 'Undo' })
  const rowOptions = page.getByRole('button', { name: 'Expression options' }).first()
  for (const control of [add, undo, rowOptions]) {
    const bounds = await control.boundingBox()
    expect(bounds).not.toBeNull()
    expect(bounds!.width).toBeGreaterThanOrEqual(40)
    expect(bounds!.height).toBeGreaterThanOrEqual(40)
  }

  await page.keyboard.press('Tab')
  const focused = page.locator(':focus')
  await expect(focused).toBeVisible()
  await expect(focused).toHaveCSS('outline-style', 'solid')
  await expect(focused).toHaveCSS('outline-width', '3px')
})

test('workspace launchers keep accessible names and modals fit narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')

  for (const [launcher, dialog] of [
    ['Math tools', 'Math tools'],
    ['Data analysis', 'Data analysis'],
    ['Graph analysis', 'Graph analysis'],
    ['ODE explorer', 'Differential equation explorer'],
    ['Open probability distributions', 'Probability distribution explorer'],
    ['Open complex numbers', 'Complex function explorer'],
  ]) {
    await launch(page, launcher)
    const panel = page.getByRole('dialog', { name: dialog })
    await expect(panel).toBeVisible()
    const bounds = await panel.boundingBox()
    expect(bounds).not.toBeNull()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320)
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
    await page.getByRole('button', { name: 'Close dialog' }).click()
  }
})

test('interpolation workspace edits graph data and shows fit and error plots', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await launch(page, 'Open data analysis')
  const dialog = page.getByRole('dialog', { name: 'Data analysis' })
  await expect(dialog).toBeVisible()
  await page.getByRole('button', { name: 'Create data table' }).click()
  await expect(page.getByRole('img', { name: /Least squares curve/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /Residual plot/ })).toBeVisible()
  await page.getByLabel('Approximation method').selectOption('interpolation')
  await page.getByLabel('Dataset x row 1').fill('0')
  await expect(page.getByRole('alert')).toContainText('distinct x value')
  await page.getByLabel('Dataset x row 1').fill('-2')
  await expect(page.getByText(/polynomial · exact at each point/)).toBeVisible()
  await expect(page.getByRole('img', { name: /Polynomial interpolation curve/ })).toBeVisible()
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('surface workspace stacks its controls at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')
  await launch(page, 'Open 3D surface')
  await expect(page.getByRole('region', { name: '3D surface graph workspace' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Surface expression' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reset camera' })).toBeVisible()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
})

test('signal workspace exposes sampled data and reports an aliased tone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')
  await launch(page, 'Open signal analysis')
  await expect(page.getByRole('region', { name: 'Signal analysis workspace' })).toBeVisible()
  await expect(page.getByRole('img', { name: /Sampled time signal with 128 samples/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /Single-sided FFT amplitude spectrum/ })).toBeVisible()
  await page.getByRole('combobox', { name: 'Signal', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('spinbutton', { name: 'Base frequency' })).toBeFocused()
  await page.getByRole('spinbutton', { name: 'Sample rate' }).fill('200')
  await expect(page.getByRole('status')).toContainText('125 Hz appears at 75.0 Hz')
  await page.getByLabel('Window function').selectOption('rectangular')
  await expect(page.getByText('rectangular window')).toBeVisible()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
})

test('specialized workspace inputs survive switching and page reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await launch(page, 'Open signal analysis')
  await page.getByRole('spinbutton', { name: 'Base frequency' }).fill('440')
  await page.getByLabel('Window function').selectOption('hamming')

  await launch(page, 'Open unit calculator')
  await page.getByRole('textbox', { name: 'Expression' }).fill('12 km / 30 min')
  await page.getByLabel('Convert result to').selectOption('km/h')
  await launch(page, 'Open signal analysis')
  await expect(page.getByRole('spinbutton', { name: 'Base frequency' })).toHaveValue('440')
  await expect(page.getByLabel('Window function')).toHaveValue('hamming')

  await page.reload()
  await launch(page, 'Open signal analysis')
  await expect(page.getByRole('spinbutton', { name: 'Base frequency' })).toHaveValue('440')
  await expect(page.getByLabel('Window function')).toHaveValue('hamming')
  await launch(page, 'Open unit calculator')
  await expect(page.getByRole('textbox', { name: 'Expression' })).toHaveValue('12 km / 30 min')
  await expect(page.getByLabel('Convert result to')).toHaveValue('km/h')
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390)
})

test('calculus workspace updates numerical checks and fits at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')
  await launch(page, 'Open multivariable calculus')
  await expect(page.getByRole('region', { name: 'Calculus workspace' })).toBeVisible()
  await expect(page.getByText('Dᵤf', { exact: true })).toBeVisible()
  await expect(page.getByText('Dᵤf', { exact: true }).locator('..')).toContainText('2.8284')
  await page.getByLabel('Point x').fill('2')
  await expect(page.getByText('∇f', { exact: true }).locator('..')).toContainText('(4, 2)')
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
  await page.keyboard.press('Tab')
  await expect(page.locator(':focus')).toBeVisible()
})

test('math tools trap focus and return it to the launcher on Escape', async ({ page }) => {
  await page.goto('/')
  await launch(page, 'Open math tools')
  await expect(page.getByRole('dialog', { name: 'Math tools' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close dialog' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', { name: 'Calculate' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Math tools' })).toHaveCount(0)
  await expect(page.locator('.command-launcher')).toBeFocused()
})

test('matrix workspace shows eigenpairs and a responsive transformation preview', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await launch(page, 'Open math tools')
  await page.getByRole('tab', { name: 'Matrices' }).click()
  const dialog = page.getByRole('dialog', { name: 'Matrix workspace' })
  await expect(dialog).toBeVisible()
  await expect(page.getByRole('region', { name: 'Two dimensional transformation preview' })).toBeVisible()
  await page.getByLabel('Operation').selectOption('eigen')
  await page.getByRole('button', { name: 'Calculate' }).click()
  await expect(page.getByRole('region', { name: 'Eigenvalue and eigenvector results' })).toContainText(
    'Eigenpairs',
  )
  await expect(page.getByRole('region', { name: 'Eigenvalue and eigenvector results' })).toContainText(
    'Eigenvector',
  )
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('unit workspace converts values, explains dimensions, and handles incompatible units on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')
  await launch(page, 'Open unit calculator')
  await expect(page.getByRole('region', { name: 'Unit-aware calculation workspace' })).toBeVisible()
  const expression = page.getByRole('textbox', { name: 'Expression' })
  const target = page.getByLabel('Convert result to')
  await expect(page.getByRole('status')).toContainText('235 cm')
  await expect(page.getByText('Length', { exact: true })).toBeVisible()
  await expression.fill('12 km / 30 min')
  await target.selectOption('km/h')
  await expect(page.getByRole('status')).toContainText('24 km / h')
  await expect(page.getByText('Velocity', { exact: true })).toBeVisible()
  await expression.fill('2 m + 3 s')
  await expect(page.getByRole('alert')).toContainText('incompatible')
  await expression.focus()
  await page.keyboard.press('Tab')
  await expect(target).toBeFocused()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
})

test('Laplace tools show validated forward and inverse examples on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')
  await launch(page, 'Open Laplace transforms')
  await expect(page.getByRole('region', { name: 'Laplace transform workspace' })).toBeVisible()
  await expect(
    page
      .locator('.laplace-result')
      .first()
      .getByText(/1\/\(s − \(-2\)\)\^2/),
  ).toBeVisible()
  await expect(
    page
      .locator('.laplace-result')
      .last()
      .getByText(/t\^1·e\^\(-2t\)/),
  ).toBeVisible()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
  await page.keyboard.press('Tab')
  await expect(page.locator(':focus')).toBeVisible()
  await page.getByRole('textbox', { name: 'Function of t' }).fill('sin(t)')
  await expect(page.getByRole('alert')).toContainText('Supported inputs')
})

test('workspace shortcuts do not steal field input and graph popovers close with Escape', async ({
  page,
}) => {
  await page.goto('/')
  await launch(page, 'Open unit calculator')
  const expression = page.getByRole('textbox', { name: 'Expression' })
  await expression.fill('2 m + 3 s')
  await expression.press('Control+s')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(expression).toHaveValue('2 m + 3 s')

  await page.getByRole('button', { name: 'Graph workspace' }).click()
  const settings = page.getByRole('button', { name: 'Graph settings' })
  await settings.click()
  await expect(page.getByRole('region', { name: 'Graph settings' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Graph settings' })).toHaveCount(0)
  await expect(settings).toHaveAttribute('aria-expanded', 'false')
})

test('workspace errors share the same visible treatment and honor reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await launch(page, 'Open unit calculator')
  await page.getByRole('textbox', { name: 'Expression' }).fill('2 m + 3 s')
  const unitError = page.getByRole('alert')
  await expect(unitError).toBeVisible()
  const unitStyle = await unitError.evaluate((element) => {
    const style = getComputedStyle(element)
    return {
      background: style.backgroundColor,
      border: style.borderLeftColor,
      motion: getComputedStyle(document.querySelector('.rail-button')!).transitionDuration,
    }
  })
  expect(Number.parseFloat(unitStyle.motion)).toBeLessThanOrEqual(0.00001)

  await page.getByRole('button', { name: 'Graph workspace' }).click()
  await launch(page, 'Open optimization')
  await page.getByRole('button', { name: '1D bounded search' }).click()
  await page.getByRole('textbox', { name: 'Objective function f of x' }).fill('(')
  await page.getByRole('button', { name: 'Run optimization' }).click()
  const optimizationError = page.getByRole('alert')
  await expect(optimizationError).toBeVisible()
  await expect(optimizationError).toHaveClass(/workspace-error/)
  await expect(optimizationError).toHaveCSS('background-color', unitStyle.background)
  await expect(optimizationError).toHaveCSS('border-left-color', unitStyle.border)
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
})

test('optimization applies constraints and exposes feasibility diagnostics on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await launch(page, 'Open optimization')
  await page.getByRole('button', { name: '1D bounded search' }).click()
  const constraints = page.getByRole('textbox', { name: 'Constraints' })
  await constraints.fill('x >= -1\nx <= 3')
  await page.getByRole('button', { name: 'Run optimization' }).click()
  await expect(page.getByRole('status')).toContainText('Feasible: x ∈ [-1, 3]')
  await expect(page.getByRole('img', { name: /Interval width decreased/ })).toBeVisible()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390)
  await constraints.focus()
  await page.keyboard.press('Tab')
  await expect(page.locator(':focus')).toBeVisible()
})

test('calculation notebook evaluates named dependencies, persists, exports, and fits on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await launch(page, 'Open calculation notebook')
  await expect(page.getByRole('heading', { name: 'Calculation notebook' })).toBeVisible()
  await page.getByRole('button', { name: 'Add first cell' }).click()

  const totalName = page.getByRole('textbox', { name: 'Cell 1 result name' })
  const totalExpression = page.getByRole('textbox', { name: 'Cell 1 expression' })
  await totalName.fill('total')
  await totalExpression.fill('taxRate * 20')
  await page.getByRole('button', { name: 'Add cell' }).click()
  await page.getByRole('textbox', { name: 'Cell 2 result name' }).fill('taxRate')
  await page.getByRole('textbox', { name: 'Cell 2 expression' }).fill('1.08')
  await expect(page.locator('.notebook-result strong').first()).toHaveText('21.6')
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390)

  await totalName.focus()
  await page.keyboard.press('Tab')
  await expect(totalExpression).toBeFocused()
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const saved = localStorage.getItem('calcgreatness.specialized.v1')
        return saved ? JSON.parse(saved).workspaces.notebook?.cells[0]?.expression : null
      }),
    )
    .toBe('taxRate * 20')
  await page.reload()
  await launch(page, 'Open calculation notebook')
  await expect(page.locator('.notebook-result strong').first()).toHaveText('21.6')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export results' }).click()
  expect((await download).suggestedFilename()).toBe('calcgreatness-notebook.csv')
})

test('calculation notebook flushes edits when navigating away before its debounce', async ({ page }) => {
  await page.goto('/')
  await launch(page, 'Open calculation notebook')
  await page.getByRole('button', { name: 'Add first cell' }).click()
  await page.getByRole('textbox', { name: 'Cell 1 result name' }).fill('answer')
  await page.getByRole('textbox', { name: 'Cell 1 expression' }).fill('6 * 7')

  await page.getByRole('button', { name: 'Graph workspace' }).click()
  await page.reload()
  await launch(page, 'Open calculation notebook')

  await expect(page.getByRole('textbox', { name: 'Cell 1 result name' })).toHaveValue('answer')
  await expect(page.getByRole('textbox', { name: 'Cell 1 expression' })).toHaveValue('6 * 7')
})

test('workspace focus moves into the selected workspace and returns to its launcher', async ({ page }) => {
  await page.goto('/')
  await launch(page, 'Open unit calculator')
  await expect(page.getByRole('main', { name: 'Unit calculation workspace' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('main', { name: 'Graph workspace' })).toBeVisible()
  await expect(page.locator('.command-launcher')).toBeFocused()
})

test('graph keyboard controls announce view changes to screen readers', async ({ page }) => {
  await page.goto('/')
  const graph = page.getByRole('application', { name: /Interactive coordinate graph/ })
  await graph.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('status', { name: 'Graph navigation' })).toContainText('Panned graph. Window:')
  await page.keyboard.press('Home')
  await expect(page.getByRole('status', { name: 'Graph navigation' })).toContainText(
    'Default graph view restored.',
  )
})

test('experiment runner repeats seeded results, cancels work, exports, and reflows on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await launch(page, 'Open numerical experiments')
  await page.getByRole('button', { name: 'Parameter sweep' }).click()
  await expect(page.getByRole('heading', { name: 'Experiment runner' })).toBeVisible()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390)

  await page.getByLabel('Points').fill('3')
  await page.getByLabel('Trials per point').fill('20')
  await page.getByLabel('Expression').fill('x + u')
  await page.getByRole('button', { name: 'Run experiment' }).click()
  const results = page.getByRole('table')
  await expect(results.locator('tbody tr')).toHaveCount(3)
  const firstRun = await results.locator('tbody').innerText()
  await page.getByRole('button', { name: 'Run experiment' }).click()
  await expect.poll(() => results.locator('tbody').innerText()).toBe(firstRun)

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'CSV' }).click()
  expect((await download).suggestedFilename()).toContain('.csv')

  await page.getByLabel('Trials per point').fill('100000')
  await page.getByRole('button', { name: 'Run experiment' }).click()
  await expect(page.getByRole('button', { name: 'Stop run' })).toBeVisible()
  await page.getByRole('button', { name: 'Stop run' }).click()
  await expect(page.getByRole('status')).toContainText('Stopped after')

  await page.keyboard.press('Escape')
  await expect(page.getByRole('main', { name: 'Graph workspace' })).toBeVisible()
})

test('scientific command palette searches, runs commands, and supports keyboard navigation', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.locator('.command-launcher')).toBeVisible()
  await page.keyboard.press('Control+k')
  const palette = page.getByRole('dialog', { name: 'Command palette' })
  await expect(palette).toBeVisible()
  const search = page.getByRole('combobox', { name: 'Search commands' })
  await search.fill('partial differential')
  await expect(page.getByRole('option', { name: /Open PDE explorer/ })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Partial differential equation explorer' })).toBeVisible()
  await expect(palette).toHaveCount(0)

  await page.keyboard.press('Meta+k')
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toHaveCount(0)
})

test('command palette keeps contextual tools reachable on a 320px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')
  await page.getByRole('button', { name: /Open command palette/ }).click()
  await expect(page.getByRole('heading', { name: 'For this workspace' })).toBeVisible()
  await expect(page.getByRole('option', { name: /Add expression/ })).toBeVisible()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320)
  await page.getByRole('combobox', { name: 'Search commands' }).fill('saved graphs')
  await page.getByRole('option', { name: /Open saved graphs/ }).click()
  await expect(page.getByRole('dialog', { name: 'Saved graphs' })).toBeVisible()
})
