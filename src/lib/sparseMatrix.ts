export interface SparseEntry {
  row: number
  column: number
  value: number
}
export interface CSRMatrix {
  rows: number
  columns: number
  values: number[]
  columnIndices: number[]
  rowPointers: number[]
}
export interface IterativeOptions {
  tolerance: number
  maxIterations: number
}
export interface IterativeResult {
  solution: number[]
  residualHistory: number[]
  converged: boolean
  iterations: number
  relativeResidual: number
}

export const MAX_SPARSE_DIMENSION = 256
export const MAX_SPARSE_ENTRIES = 25_000

function validShape(rows: number, columns: number) {
  if (
    !Number.isInteger(rows) ||
    !Number.isInteger(columns) ||
    rows < 1 ||
    columns < 1 ||
    rows > MAX_SPARSE_DIMENSION ||
    columns > MAX_SPARSE_DIMENSION
  ) {
    throw new Error(`Dimensions must be integers from 1 to ${MAX_SPARSE_DIMENSION}.`)
  }
}

/** Canonical CSR conversion: duplicate coordinates are summed and exact zeros omitted. Indices are zero based. */
export function toCSR(rows: number, columns: number, entries: SparseEntry[]): CSRMatrix {
  validShape(rows, columns)
  if (!Array.isArray(entries) || entries.length > MAX_SPARSE_ENTRIES)
    throw new Error(`Enter at most ${MAX_SPARSE_ENTRIES} coordinate entries.`)
  const sums = new Map<string, number>()
  for (const entry of entries) {
    if (
      !Number.isInteger(entry.row) ||
      !Number.isInteger(entry.column) ||
      entry.row < 0 ||
      entry.row >= rows ||
      entry.column < 0 ||
      entry.column >= columns
    ) {
      throw new Error('Every coordinate must be an integer inside the matrix dimensions.')
    }
    if (!Number.isFinite(entry.value)) throw new Error('Every matrix entry must be finite.')
    const key = `${entry.row},${entry.column}`
    const value = (sums.get(key) ?? 0) + entry.value
    if (!Number.isFinite(value))
      throw new Error('Combining duplicate entries overflowed; rescale the values.')
    sums.set(key, value)
  }
  const byRow = Array.from({ length: rows }, () => [] as { column: number; value: number }[])
  for (const [key, value] of sums)
    if (value !== 0) {
      const [row, column] = key.split(',').map(Number)
      byRow[row].push({ column, value })
    }
  const values: number[] = [],
    columnIndices: number[] = [],
    rowPointers = [0]
  for (const row of byRow) {
    row.sort((a, b) => a.column - b.column)
    for (const item of row) {
      columnIndices.push(item.column)
      values.push(item.value)
    }
    rowPointers.push(values.length)
  }
  return { rows, columns, values, columnIndices, rowPointers }
}

export function multiplyCSR(matrix: CSRMatrix, vector: number[]): number[] {
  if (vector.length !== matrix.columns || vector.some((value) => !Number.isFinite(value)))
    throw new Error('The vector must have one finite value per matrix column.')
  const result = Array(matrix.rows).fill(0)
  for (let row = 0; row < matrix.rows; row++)
    for (let i = matrix.rowPointers[row]; i < matrix.rowPointers[row + 1]; i++) {
      result[row] += matrix.values[i] * vector[matrix.columnIndices[i]]
    }
  if (result.some((value) => !Number.isFinite(value)))
    throw new Error('Matrix-vector multiplication overflowed; rescale the inputs.')
  return result
}

const dot = (a: number[], b: number[]) => a.reduce((sum, value, i) => sum + value * b[i], 0)
const norm = (values: number[]) => Math.hypot(...values)
const checkOptions = ({ tolerance, maxIterations }: IterativeOptions) => {
  if (!Number.isFinite(tolerance) || tolerance <= 0 || tolerance >= 1)
    throw new Error('Tolerance must be greater than 0 and less than 1.')
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 10_000)
    throw new Error('Maximum iterations must be an integer from 1 to 10,000.')
}
const checkRhs = (matrix: CSRMatrix, rhs: number[]) => {
  if (matrix.rows !== matrix.columns) throw new Error('Iterative solvers require a square matrix.')
  if (rhs.length !== matrix.rows || rhs.some((value) => !Number.isFinite(value)))
    throw new Error('The right-hand side must have one finite value per matrix row.')
}
const residual = (matrix: CSRMatrix, x: number[], rhs: number[]) => {
  const product = multiplyCSR(matrix, x)
  return rhs.map((value, i) => value - product[i])
}

/** Symmetry plus pivotless Cholesky with a scale-relative positive-pivot threshold. */
export function checkPositiveDefinite(matrix: CSRMatrix): { positiveDefinite: boolean; reason: string } {
  if (matrix.rows !== matrix.columns)
    return { positiveDefinite: false, reason: 'A positive definite matrix must be square.' }
  const n = matrix.rows
  const dense = Array.from({ length: n }, () => Array(n).fill(0))
  for (let row = 0; row < n; row++)
    for (let i = matrix.rowPointers[row]; i < matrix.rowPointers[row + 1]; i++)
      dense[row][matrix.columnIndices[i]] = matrix.values[i]
  const scale = Math.max(...dense.map((row, i) => Math.abs(row[i])))
  if (!scale)
    return {
      positiveDefinite: false,
      reason: 'There is no positive diagonal scale; the matrix is not positive definite.',
    }
  const symmetryTolerance = Number.EPSILON * n * Math.max(...dense.flat().map(Math.abs)) * 32
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      if (Math.abs(dense[i][j] - dense[j][i]) > symmetryTolerance) {
        return {
          positiveDefinite: false,
          reason: 'The matrix is not symmetric within floating-point tolerance.',
        }
      }
  const lower = Array.from({ length: n }, () => Array(n).fill(0))
  const pivotTolerance = Number.EPSILON * n * scale * 32
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let value = dense[i][j]
      for (let k = 0; k < j; k++) value -= lower[i][k] * lower[j][k]
      if (i === j) {
        if (!(value > pivotTolerance))
          return {
            positiveDefinite: false,
            reason: 'Cholesky found a nonpositive or numerically zero pivot.',
          }
        lower[i][j] = Math.sqrt(value)
      } else lower[i][j] = value / lower[j][j]
    }
  return {
    positiveDefinite: true,
    reason: 'Symmetric; Cholesky pivots are positive at the current floating-point scale.',
  }
}

function result(
  matrix: CSRMatrix,
  solution: number[],
  rhs: number[],
  residualHistory: number[],
  converged: boolean,
): IterativeResult {
  const rhsNorm = norm(rhs)
  const relativeResidual = norm(residual(matrix, solution, rhs)) / (rhsNorm || 1)
  if (!Number.isFinite(relativeResidual) || solution.some((value) => !Number.isFinite(value)))
    throw new Error('The iteration overflowed; rescale the matrix and vector.')
  return { solution, residualHistory, converged, iterations: residualHistory.length - 1, relativeResidual }
}

export function solveJacobi(matrix: CSRMatrix, rhs: number[], options: IterativeOptions): IterativeResult {
  checkRhs(matrix, rhs)
  checkOptions(options)
  const diagonal = Array(matrix.rows).fill(0)
  for (let row = 0; row < matrix.rows; row++)
    for (let i = matrix.rowPointers[row]; i < matrix.rowPointers[row + 1]; i++)
      if (matrix.columnIndices[i] === row) diagonal[row] = matrix.values[i]
  if (diagonal.some((value) => value === 0))
    throw new Error('Jacobi requires a nonzero diagonal entry in every row.')
  let x = Array(matrix.rows).fill(0)
  const rhsNorm = norm(rhs),
    history = [rhsNorm / (rhsNorm || 1)]
  if (history[0] <= options.tolerance) return result(matrix, x, rhs, history, true)
  for (let iteration = 0; iteration < options.maxIterations; iteration++) {
    const ax = multiplyCSR(matrix, x)
    const next = rhs.map((value, row) => x[row] + (value - ax[row]) / diagonal[row])
    const relative = norm(residual(matrix, next, rhs)) / (rhsNorm || 1)
    if (!Number.isFinite(relative) || next.some((value) => !Number.isFinite(value)))
      throw new Error('The iteration diverged or overflowed; try another method or rescale the inputs.')
    x = next
    history.push(relative)
    if (relative <= options.tolerance) return result(matrix, x, rhs, history, true)
  }
  return result(matrix, x, rhs, history, false)
}

export function solveConjugateGradient(
  matrix: CSRMatrix,
  rhs: number[],
  options: IterativeOptions,
): IterativeResult {
  checkRhs(matrix, rhs)
  checkOptions(options)
  const positive = checkPositiveDefinite(matrix)
  if (!positive.positiveDefinite)
    throw new Error(`Conjugate gradient requires a positive definite matrix. ${positive.reason}`)
  let x = Array(matrix.rows).fill(0)
  let r = [...rhs],
    p = [...r]
  const rhsNorm = norm(rhs),
    history = [norm(r) / (rhsNorm || 1)]
  if (history[0] <= options.tolerance) return result(matrix, x, rhs, history, true)
  let rr = dot(r, r)
  for (let iteration = 0; iteration < options.maxIterations; iteration++) {
    const ap = multiplyCSR(matrix, p),
      denominator = dot(p, ap)
    if (!(denominator > 0) || !Number.isFinite(denominator))
      throw new Error(
        'Conjugate gradient encountered a nonpositive direction; the matrix may be ill-conditioned.',
      )
    const alpha = rr / denominator
    x = x.map((value, i) => value + alpha * p[i])
    r = r.map((value, i) => value - alpha * ap[i])
    const nextRR = dot(r, r),
      relative = Math.sqrt(nextRR) / (rhsNorm || 1)
    if (!Number.isFinite(relative) || x.some((value) => !Number.isFinite(value)))
      throw new Error('The iteration overflowed; rescale the inputs.')
    history.push(relative)
    if (relative <= options.tolerance) return result(matrix, x, rhs, history, true)
    const beta = nextRR / rr
    p = r.map((value, i) => value + beta * p[i])
    rr = nextRR
  }
  return result(matrix, x, rhs, history, false)
}
