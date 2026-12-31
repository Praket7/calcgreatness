import { compileExpression, numeric } from './math'
import type { Evaluator } from './math'

export interface RegionInput {
  lower: string
  upper: string
  xMin: number
  xMax: number
  slices?: number
}
export interface RegionResult {
  area: number
  reversedArea: number
  discrepancy: number
  samples: number
  polygon: { x: number; y: number }[]
}
const LIMIT = 1e6
const evaluate = (fn: Evaluator, x: number) => {
  try {
    const value = numeric(fn({ x }))
    return Number.isFinite(value) && Math.abs(value) <= LIMIT ? value : NaN
  } catch {
    return NaN
  }
}

/** Numerically compare vertical and horizontal slices for y=lower(x)..upper(x). */
export function integrateRegion(input: RegionInput): RegionResult {
  const { lower, upper, xMin, xMax } = input
  const slices = input.slices ?? 480
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMin >= xMax || xMax - xMin > LIMIT)
    throw new Error('Use finite x bounds with the minimum below the maximum (span at most 1,000,000).')
  if (!Number.isInteger(slices) || slices < 40 || slices > 2000)
    throw new Error('Use between 40 and 2,000 numeric slices.')
  let low: Evaluator, high: Evaluator
  try {
    low = compileExpression(lower)
    high = compileExpression(upper)
  } catch {
    throw new Error('Check both boundary expressions and their parentheses.')
  }
  const n = Math.max(128, Math.min(512, slices))
  const xs = Array.from({ length: n + 1 }, (_, i) => xMin + ((xMax - xMin) * i) / n)
  const lows = xs.map((x) => evaluate(low, x)),
    highs = xs.map((x) => evaluate(high, x))
  if (lows.some((v) => !Number.isFinite(v)) || highs.some((v) => !Number.isFinite(v)))
    throw new Error('A boundary is undefined or non-finite inside the x interval.')
  if (lows.some((v, i) => i > 0 && i < n && v >= highs[i]) || lows[0] > highs[0] || lows[n] > highs[n])
    throw new Error('Boundaries cross inside the x interval. Split the region at each intersection.')
  const minY = Math.min(...lows),
    maxY = Math.max(...highs)
  if (maxY - minY > LIMIT) throw new Error('The region is taller than the supported numeric range.')
  const dx = (xMax - xMin) / n
  let area = 0
  for (let i = 0; i < n; i++) area += (highs[i] - lows[i] + (highs[i + 1] - lows[i + 1])) * 0.5 * dx
  const rootsAt = (fn: Evaluator, y: number): number[] => {
    const roots: number[] = []
    for (let i = 0; i < n; i++) {
      let a = xs[i],
        b = xs[i + 1],
        fa = evaluate(fn, a) - y,
        fb = evaluate(fn, b) - y
      if (fa === 0) roots.push(a)
      if (fa * fb < 0) {
        for (let j = 0; j < 36; j++) {
          const m = (a + b) / 2,
            fm = evaluate(fn, m) - y
          if (fa * fm <= 0) {
            b = m
            fb = fm
          } else {
            a = m
            fa = fm
          }
        }
        roots.push((a + b) / 2)
      }
    }
    if (evaluate(fn, xMax) === y) roots.push(xMax)
    return roots
  }
  const horizontalWidth = (y: number) => {
    const cuts = [xMin, xMax, ...rootsAt(low, y), ...rootsAt(high, y)].sort((a, b) => a - b)
    let width = 0
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i],
        b = cuts[i + 1],
        x = (a + b) / 2,
        l = evaluate(low, x),
        h = evaluate(high, x)
      if (l <= y && y <= h) width += b - a
    }
    return width
  }
  const ny = Math.max(128, Math.min(512, slices)),
    dy = (maxY - minY) / ny
  let reversedArea = 0
  for (let i = 0; i < ny; i++) reversedArea += horizontalWidth(minY + (i + 0.5) * dy) * dy
  const polygon = [
    ...xs.map((x, i) => ({ x, y: highs[i] })),
    ...xs
      .slice()
      .reverse()
      .map((x, j) => ({ x, y: lows[n - j] })),
  ]
  return { area, reversedArea, discrepancy: Math.abs(area - reversedArea), samples: n + ny, polygon }
}
