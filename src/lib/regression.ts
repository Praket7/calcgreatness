export interface RegressionResult {
  degree: number
  center: number
  scale: number
  coefficients: number[]
  residuals: [number, number][]
  rSquared: number
  weights: number[]
}

type WeightedPoint = { x: number; y: number; weight: number; index: number }
function fitWeighted(data: WeightedPoint[], degree: number): RegressionResult {
  const active = data.filter((point) => point.weight > 0)
  if (active.length <= degree)
    throw new Error(`Degree ${degree} needs at least ${degree + 1} finite points with positive weight.`)
  const xs = active.map(({ x }) => x),
    min = Math.min(...xs),
    max = Math.max(...xs)
  const spansZero = min <= 0 && max >= 0
  const center = spansZero ? min / 2 + max / 2 : min + (max - min) / 2
  const scale = spansZero ? max / 2 - min / 2 : (max - min) / 2
  if (!Number.isFinite(scale) || scale === 0)
    throw new Error('Regression needs at least two distinct x values.')
  const n = active.length,
    columns = Array.from({ length: degree + 1 }, (_, power) =>
      active.map(({ x, weight }) => ((x - center) / scale) ** power * Math.sqrt(weight)),
    )
  const q: number[][] = [],
    r = Array.from({ length: degree + 1 }, () => Array(degree + 1).fill(0))
  for (let j = 0; j <= degree; j++) {
    let v = [...columns[j]]
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < j; i++) {
        const projection = q[i].reduce((sum, value, row) => sum + value * v[row], 0)
        r[i][j] += projection
        v = v.map((value, row) => value - projection * q[i][row])
      }
    const norm = Math.hypot(...v)
    if (!Number.isFinite(norm) || norm <= 1e-12 * Math.sqrt(n))
      throw new Error('These x values do not support that polynomial degree.')
    r[j][j] = norm
    q.push(v.map((value) => value / norm))
  }
  const qty = q.map((column) =>
    column.reduce((sum, value, i) => sum + value * active[i].y * Math.sqrt(active[i].weight), 0),
  )
  const coefficients = Array(degree + 1).fill(0)
  for (let i = degree; i >= 0; i--)
    coefficients[i] =
      (qty[i] - r[i].slice(i + 1).reduce((sum, value, k) => sum + value * coefficients[k + i + 1], 0)) /
      r[i][i]
  if (!coefficients.every(Number.isFinite))
    throw new Error('Regression could not produce finite coefficients for these data.')
  const predict = (x: number) =>
    coefficients.reduceRight((value, coefficient) => value * ((x - center) / scale) + coefficient, 0)
  const residuals = data.map(({ x, y }) => [x, y - predict(x)] as [number, number])
  const weightSum = active.reduce((sum, point) => sum + point.weight, 0)
  const mean = active.reduce((sum, point) => sum + point.weight * point.y, 0) / weightSum
  const sse = active.reduce((sum, point) => sum + point.weight * (point.y - predict(point.x)) ** 2, 0)
  const sst = active.reduce((sum, point) => sum + point.weight * (point.y - mean) ** 2, 0)
  if (!Number.isFinite(sse) || !Number.isFinite(sst))
    throw new Error('Regression error is too large to represent safely.')
  return {
    degree,
    center,
    scale,
    coefficients,
    residuals,
    weights: data.map((point) => point.weight),
    rSquared: sst === 0 ? (sse <= 1e-20 ? 1 : 0) : 1 - sse / sst,
  }
}

export function fitPolynomial(
  points: [number, number][],
  degree: number,
  weights?: number[],
): RegressionResult {
  if (!Number.isInteger(degree) || degree < 1 || degree > 6)
    throw new Error('Choose a polynomial degree from 1 to 6.')
  if (weights && weights.length !== points.length) throw new Error('Provide one weight for each data point.')
  if (weights && weights.some((weight) => !Number.isFinite(weight) || weight < 0))
    throw new Error('Weights must be finite and non-negative.')
  const data = points.flatMap(([x, y], index) =>
    Number.isFinite(x) && Number.isFinite(y) ? [{ x, y, weight: weights?.[index] ?? 1, index }] : [],
  )
  return fitWeighted(data, degree)
}

export function fitWeightedPolynomial(
  points: [number, number][],
  degree: number,
  weights: number[],
): RegressionResult {
  if (!Number.isInteger(degree) || degree < 1 || degree > 6)
    throw new Error('Choose a polynomial degree from 1 to 6.')
  if (weights.length !== points.length) throw new Error('Provide one weight for each data point.')
  if (weights.some((weight) => !Number.isFinite(weight) || weight < 0))
    throw new Error('Weights must be finite and non-negative.')
  const data = points.flatMap(([x, y], index) =>
    Number.isFinite(x) && Number.isFinite(y) ? [{ x, y, weight: weights[index], index }] : [],
  )
  return fitWeighted(data, degree)
}

export interface RobustRegressionResult extends RegressionResult {
  robustWeights: number[]
  standardizedResiduals: number[]
  outlierFlags: boolean[]
  robustScale: number
  iterations: number
  converged: boolean
}

/** Huber iteratively reweighted least squares. Flags are review cues, not outlier decisions. */
export function fitHuberPolynomial(
  points: [number, number][],
  degree: number,
  baseWeights?: number[],
  tuning = 1.345,
): RobustRegressionResult {
  if (!Number.isInteger(degree) || degree < 1 || degree > 6)
    throw new Error('Choose a polynomial degree from 1 to 6.')
  if (!Number.isFinite(tuning) || tuning <= 0)
    throw new Error('Huber tuning must be a positive finite number.')
  if (baseWeights && baseWeights.length !== points.length)
    throw new Error('Provide one weight for each data point.')
  if (baseWeights && baseWeights.some((weight) => !Number.isFinite(weight) || weight < 0))
    throw new Error('Weights must be finite and non-negative.')
  const valid = points
    .map(([x, y], index) => ({ x, y, weight: baseWeights?.[index] ?? 1, index }))
    .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
  if (valid.filter((point) => point.weight > 0).length <= degree)
    throw new Error(`Degree ${degree} needs at least ${degree + 1} finite points with positive weight.`)
  let combined = valid.map((point) => point.weight),
    result = fitWeighted(valid, degree)
  let robustScale = 0,
    converged = false,
    iterations = 0
  const median = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b),
      middle = Math.floor(sorted.length / 2)
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
  }
  for (iterations = 1; iterations <= 50; iterations++) {
    const residuals = result.residuals.map(([, residual]) => residual)
    const residualCenter = median(residuals)
    robustScale = 1.4826 * median(residuals.map((value) => Math.abs(value - residualCenter)))
    if (robustScale <= Number.EPSILON * Math.max(1, ...valid.map((point) => Math.abs(point.y)))) {
      robustScale = Math.sqrt(
        residuals.reduce((sum, residual, index) => sum + valid[index].weight * residual * residual, 0) /
          Math.max(
            1,
            valid.reduce((sum, point) => sum + point.weight, 0),
          ),
      )
    }
    if (!Number.isFinite(robustScale))
      throw new Error('Robust residual scale is too large to represent safely.')
    if (robustScale === 0) {
      converged = true
      iterations--
      break
    }
    const nextWeights = valid.map((point, index) => {
      const standardized = Math.abs(residuals[index] - residualCenter) / robustScale
      return point.weight * (standardized <= tuning ? 1 : tuning / standardized)
    })
    const next = fitWeighted(
      valid.map((point, index) => ({ ...point, weight: nextWeights[index] })),
      degree,
    )
    const change = Math.hypot(...next.coefficients.map((value, index) => value - result.coefficients[index]))
    const magnitude = 1 + Math.hypot(...result.coefficients)
    result = next
    combined = nextWeights
    if (change <= 1e-8 * magnitude) {
      converged = true
      break
    }
  }
  const residuals = result.residuals.map(([, residual]) => residual)
  const residualCenter = median(residuals)
  robustScale = 1.4826 * median(residuals.map((residual) => Math.abs(residual - residualCenter)))
  if (robustScale <= Number.EPSILON * Math.max(1, ...valid.map((point) => Math.abs(point.y)))) {
    robustScale = Math.sqrt(
      residuals.reduce((sum, residual, index) => sum + combined[index] * residual * residual, 0) /
        Math.max(
          1,
          combined.reduce((sum, weight) => sum + weight, 0),
        ),
    )
  }
  const standardizedResiduals = residuals.map((residual) =>
    robustScale > 0 ? (residual - residualCenter) / robustScale : 0,
  )
  const robustWeights = Array(points.length).fill(0),
    flags = Array(points.length).fill(false),
    standardized = Array(points.length).fill(NaN)
  valid.forEach((point, i) => {
    robustWeights[point.index] = combined[i]
    standardized[point.index] = standardizedResiduals[i]
    flags[point.index] = combined[i] > 0 && Math.abs(standardizedResiduals[i]) > tuning
  })
  return {
    ...result,
    robustWeights,
    standardizedResiduals: standardized,
    outlierFlags: flags,
    robustScale,
    iterations: Math.min(iterations, 50),
    converged,
  }
}

function number(value: number): string {
  if (!Number.isFinite(value)) throw new Error('Regression produced a non-finite graph expression.')
  return Number(value.toPrecision(12)).toString()
}

export function regressionExpression(result: RegressionResult): string {
  const z = `(x-${number(result.center)})/${number(result.scale)}`
  const terms = result.coefficients
    .map((coefficient, power) => {
      if (coefficient === 0) return ''
      const magnitude = number(Math.abs(coefficient))
      const body = power === 0 ? magnitude : `${magnitude}*(${z})${power === 1 ? '' : `^${power}`}`
      return `${coefficient < 0 ? '-' : '+'}${body}`
    })
    .filter(Boolean)
  return `y=${terms.join('').replace(/^\+/, '') || '0'}`
}
