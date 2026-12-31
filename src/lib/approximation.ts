import { fitPolynomial, type RegressionResult } from './regression'

export type DataPoint = [number, number]
export type ApproximationMethod = 'interpolation' | 'spline' | 'least-squares'

export interface ApproximationResult {
  method: ApproximationMethod
  points: DataPoint[]
  evaluate: (x: number) => number
  residuals: DataPoint[]
  regression?: RegressionResult
}

function sortedPoints(points: DataPoint[], minimum: number): DataPoint[] {
  const data = points
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    .map((point) => [...point] as DataPoint)
    .sort((a, b) => a[0] - b[0])
  if (data.length < minimum) throw new Error(`At least ${minimum} finite data points are required.`)
  for (let i = 1; i < data.length; i++)
    if (data[i][0] === data[i - 1][0]) throw new Error('Each data point must have a distinct x value.')
  return data
}

export function polynomialInterpolator(points: DataPoint[]): (x: number) => number {
  const data = sortedPoints(points, 1)
  const coefficients = data.map(([, y]) => y)
  for (let order = 1; order < data.length; order++) {
    for (let i = data.length - 1; i >= order; i--) {
      coefficients[i] = (coefficients[i] - coefficients[i - 1]) / (data[i][0] - data[i - order][0])
    }
  }
  return (x: number) => {
    if (!Number.isFinite(x)) return NaN
    let value = coefficients[data.length - 1]
    for (let i = data.length - 2; i >= 0; i--) value = value * (x - data[i][0]) + coefficients[i]
    return value
  }
}

export function naturalCubicSpline(points: DataPoint[]): (x: number) => number {
  const data = sortedPoints(points, 2),
    n = data.length
  const h = Array.from({ length: n - 1 }, (_, i) => data[i + 1][0] - data[i][0])
  const alpha = Array(n).fill(0)
  for (let i = 1; i < n - 1; i++)
    alpha[i] = (3 / h[i]) * (data[i + 1][1] - data[i][1]) - (3 / h[i - 1]) * (data[i][1] - data[i - 1][1])
  const l = Array(n).fill(1),
    mu = Array(n).fill(0),
    z = Array(n).fill(0),
    c = Array(n).fill(0),
    b = Array(n - 1).fill(0),
    d = Array(n - 1).fill(0)
  for (let i = 1; i < n - 1; i++) {
    l[i] = 2 * (data[i + 1][0] - data[i - 1][0]) - h[i - 1] * mu[i - 1]
    if (!Number.isFinite(l[i]) || Math.abs(l[i]) < Number.EPSILON)
      throw new Error('The x spacing is too small for a stable spline.')
    mu[i] = h[i] / l[i]
    z[i] = (alpha[i] - h[i - 1] * z[i - 1]) / l[i]
  }
  for (let j = n - 2; j >= 0; j--) {
    c[j] = z[j] - mu[j] * c[j + 1]
    b[j] = (data[j + 1][1] - data[j][1]) / h[j] - (h[j] * (c[j + 1] + 2 * c[j])) / 3
    d[j] = (c[j + 1] - c[j]) / (3 * h[j])
  }
  return (x: number) => {
    if (!Number.isFinite(x)) return NaN
    let low = 0,
      high = n - 1
    while (low + 1 < high) {
      const mid = (low + high) >> 1
      if (x < data[mid][0]) high = mid
      else low = mid
    }
    const dx = x - data[low][0]
    return data[low][1] + b[low] * dx + c[low] * dx * dx + d[low] * dx * dx * dx
  }
}

export function approximate(
  points: DataPoint[],
  method: ApproximationMethod,
  degree = 1,
): ApproximationResult {
  const data = sortedPoints(points, method === 'spline' ? 2 : 1)
  let evaluate: (x: number) => number, regression: RegressionResult | undefined
  if (method === 'interpolation') evaluate = polynomialInterpolator(data)
  else if (method === 'spline') evaluate = naturalCubicSpline(data)
  else {
    regression = fitPolynomial(data, degree)
    const { center, scale, coefficients } = regression
    evaluate = (x) => {
      const z = (x - center) / scale
      return coefficients.reduceRight((value, coefficient) => value * z + coefficient, 0)
    }
  }
  const residuals = data.map(([x, y]) => [x, y - evaluate(x)] as DataPoint)
  if (residuals.some(([, residual]) => !Number.isFinite(residual)))
    throw new Error('The approximation overflowed for these values. Try smaller x or y values.')
  return { method, points: data, evaluate, residuals, regression }
}
