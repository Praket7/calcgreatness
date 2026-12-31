import { compileExpression, numeric } from './math'
import type { DataPoint } from './approximation'

export interface NonlinearParameter {
  name: string
  initial: number
  lower: number
  upper: number
}
export interface NonlinearFit {
  parameters: number[]
  names: string[]
  residuals: DataPoint[]
  predictions: DataPoint[]
  sse: number
  rmse: number
  rSquared: number
  degreesOfFreedom: number
  standardErrors: (number | null)[]
  converged: boolean
  iterations: number
  evaluate: (x: number) => number
}

function solve(matrix: number[][], vector: number[]): number[] | null {
  const a = matrix.map((row, i) => [...row, vector[i]])
  for (let col = 0; col < vector.length; col++) {
    let pivot = col
    for (let row = col + 1; row < vector.length; row++)
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    if (Math.abs(a[pivot][col]) < 1e-14 || !Number.isFinite(a[pivot][col])) return null
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    const divisor = a[col][col]
    for (let j = col; j <= vector.length; j++) a[col][j] /= divisor
    for (let row = 0; row < vector.length; row++)
      if (row !== col) {
        const factor = a[row][col]
        for (let j = col; j <= vector.length; j++) a[row][j] -= factor * a[col][j]
      }
  }
  return a.map((row) => row[vector.length])
}

function inverseDiagonal(matrix: number[][]): (number | null)[] {
  return matrix.map((_, i) => {
    const unit = matrix.map((__, j) => Number(i === j))
    const column = solve(matrix, unit)
    return column?.[i] != null && column[i] >= 0 && Number.isFinite(column[i]) ? column[i] : null
  })
}

export function fitNonlinear(
  points: DataPoint[],
  expression: string,
  parameters: NonlinearParameter[],
  maxIterations = 250,
): NonlinearFit {
  const data = points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
  if (parameters.length < 1 || parameters.length > 6) throw new Error('Choose between 1 and 6 parameters.')
  if (data.length <= parameters.length)
    throw new Error(`Use at least ${parameters.length + 1} finite data points for this fit.`)
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 2000)
    throw new Error('Maximum iterations must be an integer from 1 to 2,000.')
  for (const p of parameters)
    if (
      ![p.initial, p.lower, p.upper].every(Number.isFinite) ||
      p.lower >= p.upper ||
      p.initial < p.lower ||
      p.initial > p.upper
    )
      throw new Error(`Check the finite bounds and starting value for ${p.name}.`)
  const names = parameters.map((_, i) => `p${i + 1}`)
  const compiled = compileExpression(expression, [], ['x', ...names])
  const evaluateAt = (x: number, values: number[]) => {
    const result = numeric(
      compiled(Object.fromEntries([['x', x], ...names.map((name, i) => [name, values[i]])])),
    )
    if (!Number.isFinite(result))
      throw new Error(`Model is undefined or non-finite at x = ${Number(x.toPrecision(6))}.`)
    return result
  }
  const lower = parameters.map((p) => p.lower),
    upper = parameters.map((p) => p.upper)
  let values = parameters.map((p) => p.initial),
    damping = 1e-3,
    converged = false,
    iterations = 0
  const sseAt = (candidate: number[]) =>
    data.reduce((sum, [x, y]) => sum + (y - evaluateAt(x, candidate)) ** 2, 0)
  let sse = sseAt(values)
  if (!Number.isFinite(sse)) throw new Error('Initial model error is too large to represent.')
  const jacobian = (at: number[]) =>
    data.map(([x]) =>
      names.map((_, j) => {
        const step = Math.sqrt(Number.EPSILON) * Math.max(1, Math.abs(at[j]))
        const plus = [...at],
          minus = [...at]
        plus[j] = Math.min(upper[j], at[j] + step)
        minus[j] = Math.max(lower[j], at[j] - step)
        const span = plus[j] - minus[j]
        return span ? (evaluateAt(x, plus) - evaluateAt(x, minus)) / span : 0
      }),
    )
  for (iterations = 1; iterations <= maxIterations; iterations++) {
    const prediction = data.map(([x]) => evaluateAt(x, values)),
      residual = data.map(([, y], i) => y - prediction[i]),
      jac = jacobian(values),
      n = names.length
    const normal = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => jac.reduce((sum, row) => sum + row[i] * row[j], 0)),
    )
    const gradient = Array.from({ length: n }, (_, j) =>
      jac.reduce((sum, row, i) => sum + row[j] * residual[i], 0),
    )
    const damped = normal.map((row, i) =>
      row.map((value, j) => value + (i === j ? damping * Math.max(normal[i][i], 1e-12) : 0)),
    )
    const delta = solve(damped, gradient)
    if (!delta) break
    const candidate = values.map((value, i) => Math.max(lower[i], Math.min(upper[i], value + delta[i])))
    const nextSse = sseAt(candidate)
    if (nextSse < sse) {
      const movement = Math.hypot(...candidate.map((value, i) => value - values[i]))
      values = candidate
      const improvement = sse - nextSse
      sse = nextSse
      damping = Math.max(1e-12, damping / 3)
      if (movement <= 1e-8 * (1 + Math.hypot(...values)) || improvement <= 1e-12 * (1 + sse)) {
        converged = true
        break
      }
    } else {
      if (
        Math.hypot(...candidate.map((value, i) => value - values[i])) <=
        1e-8 * (1 + Math.hypot(...values))
      ) {
        converged = true
        break
      }
      damping *= 10
      if (damping > 1e14) break
    }
  }
  const predictions = data.map(([x]) => [x, evaluateAt(x, values)] as DataPoint)
  const residuals = data.map(([x, y], i) => [x, y - predictions[i][1]] as DataPoint)
  sse = residuals.reduce((sum, [, residual]) => sum + residual ** 2, 0)
  const mean = data.reduce((sum, [, y]) => sum + y, 0) / data.length
  const sst = data.reduce((sum, [, y]) => sum + (y - mean) ** 2, 0)
  const degreesOfFreedom = data.length - names.length
  const jac = jacobian(values),
    normal = names.map((_, i) => names.map((__, j) => jac.reduce((sum, row) => sum + row[i] * row[j], 0)))
  const diagonal = inverseDiagonal(normal)
  const standardErrors = diagonal.map((value, i) => {
    const atBound =
      values[i] - lower[i] <= 1e-8 * (1 + Math.abs(lower[i])) ||
      upper[i] - values[i] <= 1e-8 * (1 + Math.abs(upper[i]))
    return degreesOfFreedom > 0 && value != null && !atBound
      ? Math.sqrt((sse / degreesOfFreedom) * value)
      : null
  })
  return {
    parameters: values,
    names,
    residuals,
    predictions,
    sse,
    rmse: Math.sqrt(sse / data.length),
    rSquared: sst === 0 ? (sse < 1e-20 ? 1 : 0) : 1 - sse / sst,
    degreesOfFreedom,
    standardErrors,
    converged,
    iterations: Math.min(iterations, maxIterations),
    evaluate: (x) => evaluateAt(x, values),
  }
}

export function nonlinearExpression(expression: string, parameters: number[]): string {
  return `y=${expression.replace(/\bp([1-6])\b/g, (_, index: string) => {
    const value = parameters[Number(index) - 1]
    if (value == null || !Number.isFinite(value)) throw new Error('Fit parameters must be finite.')
    return `(${Number(value.toPrecision(12)).toString()})`
  })}`
}
