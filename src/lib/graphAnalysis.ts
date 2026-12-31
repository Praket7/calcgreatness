import { findRoots } from './math'
import type { Plot } from './plots'

export type GraphAnalysisResult = {
  xIntercepts: number[]
  yIntercept: [number, number] | null
  intersections: [number, number][]
  minimum: [number, number] | null
  maximum: [number, number] | null
}

const explicit = (plot: Plot): plot is Extract<Plot, { kind: 'explicit' }> => plot.kind === 'explicit'
const finite = (fn: (x: number) => number, x: number) => {
  try {
    const y = fn(x)
    return Number.isFinite(y) ? y : NaN
  } catch {
    return NaN
  }
}

export function analyzeGraph(
  first: Plot,
  second: Plot | undefined,
  lower: number,
  upper: number,
): GraphAnalysisResult {
  if (!explicit(first) || (second && !explicit(second)))
    throw new Error('Choose explicit function graphs such as y=x^2.')
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower >= upper)
    throw new Error('Enter finite, increasing interval bounds.')
  const roots = (fn: (x: number) => number) => findRoots('f(x)', lower, upper, { f: fn }, ['f'])
  const y = lower <= 0 && upper >= 0 ? finite(first.fn, 0) : NaN
  const xIntercepts = roots(first.fn).filter((x) => first.valid(x, 0))
  let intersections: [number, number][] = []
  if (second) {
    const xs = roots((x) => finite(first.fn, x) - finite(second.fn, x))
    intersections = xs
      .map((x) => [x, finite(first.fn, x)] as [number, number])
      .filter(([x, value]) => Number.isFinite(value) && first.valid(x, value) && second.valid(x, value))
  }

  const slope = (x: number) => {
    const h = Math.sqrt(Number.EPSILON) * Math.max(1, Math.abs(x))
    const left = finite(first.fn, x - h),
      right = finite(first.fn, x + h)
    return Number.isFinite(left) && Number.isFinite(right) ? (right - left) / (2 * h) : NaN
  }
  let stationary: number[] = []
  try {
    stationary = roots(slope)
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes('zero at every sample')) throw error
  }
  const candidates = [lower, upper, ...stationary]
    .map((x) => [x, finite(first.fn, x)] as [number, number])
    .filter(([x, value]) => Number.isFinite(value) && first.valid(x, value))
  const minimum = candidates.length
    ? candidates.reduce((best, point) => (point[1] < best[1] ? point : best))
    : null
  const maximum = candidates.length
    ? candidates.reduce((best, point) => (point[1] > best[1] ? point : best))
    : null
  return {
    xIntercepts,
    yIntercept: Number.isFinite(y) && first.valid(0, y) ? [0, y] : null,
    intersections,
    minimum,
    maximum,
  }
}
