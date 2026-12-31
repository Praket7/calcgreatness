import { compileExpression, numeric, type Evaluator } from './math'

export type SystemConfig = {
  variables: string[]
  equations: string[]
  initial: number[]
  variableScales: number[]
  residualScales: number[]
  tolerance?: number
  maxIterations?: number
}
export type SystemStep = {
  iteration: number
  values: number[]
  residuals: number[]
  residualNorm: number
  damping: number
  condition: number
}
export type SystemResult = {
  values: number[]
  residuals: number[]
  jacobian: number[][]
  scaledJacobian: number[][]
  condition: number
  iterations: SystemStep[]
  converged: boolean
  reason: 'converged' | 'singular-jacobian' | 'line-search-failed' | 'iteration-limit'
  message: string
}

const norm = (values: number[]) => Math.max(0, ...values.map(Math.abs))
const finite = (values: number[]) => values.every(Number.isFinite)

function solveLinear(matrix: number[][], rhs: number[]): number[] | null {
  const a = matrix.map((row, i) => [...row, rhs[i]])
  const n = rhs.length
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    if (!Number.isFinite(a[pivot][col]) || Math.abs(a[pivot][col]) < 1e-14) return null
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    const divisor = a[col][col]
    for (let j = col; j <= n; j++) a[col][j] /= divisor
    for (let row = 0; row < n; row++)
      if (row !== col) {
        const factor = a[row][col]
        for (let j = col; j <= n; j++) a[row][j] -= factor * a[col][j]
      }
  }
  const result = a.map((row) => row[n])
  return finite(result) ? result : null
}

function conditionInfinity(matrix: number[][]): number {
  const n = matrix.length
  const inverseColumns = Array.from({ length: n }, (_, col) =>
    solveLinear(
      matrix,
      Array.from({ length: n }, (_, row) => (row === col ? 1 : 0)),
    ),
  )
  if (inverseColumns.some((column) => !column)) return Infinity
  const inverse = Array.from({ length: n }, (_, row) => inverseColumns.map((column) => column![row]))
  return (
    Math.max(...matrix.map((row) => row.reduce((sum, value) => sum + Math.abs(value), 0))) *
    Math.max(...inverse.map((row) => row.reduce((sum, value) => sum + Math.abs(value), 0)))
  )
}

function jacobianAt(
  functions: Evaluator[],
  values: number[],
  variables: string[],
  variableScales: number[],
  residualScales: number[],
) {
  const jacobian = functions.map((fn, i) =>
    variables.map((_, j) => {
      const h = Math.cbrt(Number.EPSILON) * Math.max(Math.abs(values[j]), variableScales[j], 1e-12)
      const plus = [...values],
        minus = [...values]
      plus[j] += h
      minus[j] -= h
      const fPlus = numeric(fn(Object.fromEntries(variables.map((name, k) => [name, plus[k]]))))
      const fMinus = numeric(fn(Object.fromEntries(variables.map((name, k) => [name, minus[k]]))))
      return (((fPlus - fMinus) / (2 * h)) * variableScales[j]) / residualScales[i]
    }),
  )
  return jacobian
}

export function solveNonlinearSystem(config: SystemConfig): SystemResult {
  const { variables, equations, initial, variableScales, residualScales } = config
  const n = variables.length
  if (n < 1 || n > 8 || equations.length !== n)
    throw new Error('Use 1–8 unknowns and the same number of equations.')
  if (new Set(variables).size !== n || variables.some((name) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(name)))
    throw new Error('Unknowns must have unique simple names such as x, y, or rate_1.')
  if (
    [initial, variableScales, residualScales].some(
      (values) => values.length !== n || values.some((value) => !Number.isFinite(value)),
    ) ||
    variableScales.some((value) => value <= 0) ||
    residualScales.some((value) => value <= 0)
  )
    throw new Error('Enter one finite initial value and positive finite scale for each unknown and equation.')
  const tolerance = config.tolerance ?? 1e-8,
    maxIterations = config.maxIterations ?? 40
  if (
    !Number.isFinite(tolerance) ||
    tolerance <= 0 ||
    tolerance >= 1 ||
    !Number.isInteger(maxIterations) ||
    maxIterations < 1 ||
    maxIterations > 200
  )
    throw new Error('Tolerance must be between 0 and 1; iterations must be an integer from 1 to 200.')
  const functions = equations.map((equation) => {
    const pieces = equation.split('=')
    if (pieces.length !== 2 || !pieces[0].trim() || !pieces[1].trim())
      throw new Error('Write each equation with exactly one equals sign, for example x^2 + y = 5.')
    return compileExpression(`(${pieces[0]})-(${pieces[1]})`, [], variables)
  })
  const evaluate = (values: number[]) => {
    try {
      return functions.map((fn) =>
        numeric(fn(Object.fromEntries(variables.map((name, i) => [name, values[i]])))),
      )
    } catch (error) {
      throw new Error(
        `Equation could not be evaluated at the current values: ${error instanceof Error ? error.message : 'undefined function or value'}`,
      )
    }
  }
  let values = [...initial]
  const iterations: SystemStep[] = []
  let residuals = evaluate(values)
  if (!finite(residuals))
    throw new Error(
      'Initial values produce a non-finite residual. Move the starting point into the equations’ real domain.',
    )
  const residualNorm = (items: number[]) => norm(items.map((value, i) => value / residualScales[i]))
  for (let iteration = 0; iteration <= maxIterations; iteration++) {
    const jacobian = jacobianAt(functions, values, variables, variableScales, residualScales)
    if (!jacobian.flat().every(Number.isFinite))
      throw new Error('The Jacobian contains non-finite values near this point; check domains and scales.')
    const condition = conditionInfinity(jacobian)
    const currentNorm = residualNorm(residuals)
    if (currentNorm <= tolerance)
      return {
        values,
        residuals,
        jacobian: jacobian.map((row, i) => row.map((v, j) => (v * residualScales[i]) / variableScales[j])),
        scaledJacobian: jacobian,
        condition,
        iterations,
        converged: true,
        reason: 'converged',
        message: `Scaled residual norm is within ${tolerance}.`,
      }
    if (iteration === maxIterations)
      return {
        values,
        residuals,
        jacobian: jacobian.map((row, i) => row.map((v, j) => (v * residualScales[i]) / variableScales[j])),
        scaledJacobian: jacobian,
        condition,
        iterations,
        converged: false,
        reason: 'iteration-limit',
        message: `Stopped after ${maxIterations} iterations; scaled residual norm is ${currentNorm.toPrecision(4)}.`,
      }
    const scaledResiduals = residuals.map((value, i) => value / residualScales[i])
    const delta = solveLinear(
      jacobian,
      scaledResiduals.map((value) => -value),
    )
    if (!delta)
      return {
        values,
        residuals,
        jacobian: jacobian.map((row, i) => row.map((v, j) => (v * residualScales[i]) / variableScales[j])),
        scaledJacobian: jacobian,
        condition,
        iterations,
        converged: false,
        reason: 'singular-jacobian',
        message:
          'The scaled Jacobian is singular at this point; the local Newton step is not uniquely determined.',
      }
    let damping = 1,
      nextValues: number[] | null = null,
      nextResiduals: number[] | null = null
    while (damping >= 1 / 128) {
      const candidate = values.map((value, i) => value + damping * delta[i] * variableScales[i])
      try {
        const candidateResiduals = evaluate(candidate)
        if (finite(candidateResiduals) && residualNorm(candidateResiduals) < currentNorm) {
          nextValues = candidate
          nextResiduals = candidateResiduals
          break
        }
      } catch {
        /* Backtrack across points outside an expression's domain. */
      }
      damping /= 2
    }
    iterations.push({
      iteration: iteration + 1,
      values: [...values],
      residuals: [...residuals],
      residualNorm: currentNorm,
      damping: nextValues ? damping : 0,
      condition,
    })
    if (!nextValues || !nextResiduals)
      return {
        values,
        residuals,
        jacobian: jacobian.map((row, i) => row.map((v, j) => (v * residualScales[i]) / variableScales[j])),
        scaledJacobian: jacobian,
        condition,
        iterations,
        converged: false,
        reason: 'line-search-failed',
        message:
          'No damped Newton step reduced the scaled residual. Try another initial point or review scaling.',
      }
    values = nextValues
    residuals = nextResiduals
  }
  throw new Error('Unexpected solver state.')
}
