import { MAX_MATRIX_DIMENSION, validateMatrix, type Matrix } from './matrix'

export interface QRResult {
  q: Matrix
  r: Matrix
  reconstructionError: number
  orthogonalityError: number
  rank: number
}
export interface ConditionResult {
  norm1: number
  normInfinity: number
  condition1: number
  conditionInfinity: number
}
export interface SVDResult {
  u: Matrix
  singularValues: number[]
  vt: Matrix
  pseudoinverse: Matrix
  rank: number
  tolerance: number
  reconstructionError: number
  orthogonalityError: number
}
export interface ProjectionResult {
  coefficients: number[]
  projection: number[]
  residual: number[]
  residualNorm: number
}

const hypot = (values: number[]) => Math.hypot(...values)
const assertFinite = (matrix: Matrix) => {
  if (matrix.some((row) => row.some((value) => !Number.isFinite(value))))
    throw new Error('The calculation overflowed. Rescale the matrix entries and try again.')
}

/** Thin real SVD using scaled one-sided Jacobi rotations. Suitable for small educational matrices. */
export function singularValueDecomposition(input: Matrix): SVDResult {
  const source = validateMatrix(input)
  const m = source.length,
    n = source[0].length,
    k = Math.min(m, n)
  // Jacobi rotations converge most reliably when working with the tall orientation.
  // For a wide input, factor Aᵀ and map its thin factors back to A.
  if (m < n) {
    const transposed = singularValueDecomposition(
      Array.from({ length: n }, (_, row) => Array.from({ length: m }, (_, col) => source[col][row])),
    )
    const transpose = (matrix: Matrix): Matrix =>
      Array.from({ length: matrix[0]?.length ?? 0 }, (_, row) => matrix.map((line) => line[row]))
    return {
      ...transposed,
      u: transpose(transposed.vt),
      vt: transpose(transposed.u),
      pseudoinverse: transpose(transposed.pseudoinverse),
    }
  }
  const scale = Math.max(...source.flat().map(Math.abs))
  const work = source.map((row) => row.map((value) => (scale ? value / scale : 0)))
  const v: Matrix = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => +(i === j)))
  const epsilon = Number.EPSILON
  let converged = false
  for (let sweep = 0; sweep < 100; sweep++) {
    let changed = false
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        const alpha = work.reduce((sum, row) => sum + row[p] * row[p], 0)
        const beta = work.reduce((sum, row) => sum + row[q] * row[q], 0)
        const gamma = work.reduce((sum, row) => sum + row[p] * row[q], 0)
        if (Math.abs(gamma) <= epsilon * Math.sqrt(alpha * beta) * 4 || gamma === 0) continue
        changed = true
        const tau = (beta - alpha) / (2 * gamma)
        const t = (tau < 0 ? -1 : 1) / (Math.abs(tau) + Math.hypot(1, tau))
        const c = 1 / Math.hypot(1, t),
          s = c * t
        for (let row = 0; row < m; row++) {
          const x = work[row][p],
            y = work[row][q]
          work[row][p] = c * x - s * y
          work[row][q] = s * x + c * y
        }
        for (let row = 0; row < n; row++) {
          const x = v[row][p],
            y = v[row][q]
          v[row][p] = c * x - s * y
          v[row][q] = s * x + c * y
        }
      }
    if (!changed) {
      converged = true
      break
    }
  }
  if (!converged && n > 1)
    throw new Error('SVD did not converge. Try a smaller or better-conditioned matrix.')
  const order = Array.from({ length: n }, (_, i) => i).sort(
    (a, b) => hypot(work.map((row) => row[b])) - hypot(work.map((row) => row[a])),
  )
  const singularValues = order.slice(0, k).map((col) => hypot(work.map((row) => row[col])) * scale)
  const tolerance = (singularValues[0] ?? 0) * epsilon * Math.max(m, n) * 8
  const rank = singularValues.filter((value) => value > tolerance).length
  const vt = order.slice(0, k).map((col) => v.map((row) => row[col]))
  const u = Array.from({ length: m }, () => Array(k).fill(0))
  for (let index = 0; index < k; index++) {
    if (singularValues[index] <= tolerance) continue
    const col = order[index],
      norm = hypot(work.map((line) => line[col]))
    for (let row = 0; row < m; row++) u[row][index] = work[row][col] / norm
  }
  // Complete zero-singular-value columns so the reported thin U remains orthonormal.
  for (let index = 0; index < k; index++)
    if (singularValues[index] <= tolerance) {
      let best: number[] | null = null
      for (let seed = 0; seed < m; seed++) {
        const candidate = Array.from({ length: m }, (_, row) => +(row === seed))
        for (let col = 0; col < k; col++)
          if (col !== index) {
            const projection = candidate.reduce((sum, value, row) => sum + value * u[row][col], 0)
            for (let row = 0; row < m; row++) candidate[row] -= projection * u[row][col]
          }
        const norm = hypot(candidate)
        if (!best || norm > hypot(best)) best = candidate
      }
      const norm = hypot(best ?? [])
      if (norm > epsilon) for (let row = 0; row < m; row++) u[row][index] = best![row] / norm
    }
  const pseudoinverse: Matrix = Array.from({ length: n }, (_, row) =>
    Array.from({ length: m }, (_, col) => {
      let sum = 0
      for (let i = 0; i < rank; i++) sum += (vt[i][row] * u[col][i]) / singularValues[i]
      return sum
    }),
  )
  assertFinite(u)
  assertFinite(vt)
  assertFinite(pseudoinverse)
  if (singularValues.some((value) => !Number.isFinite(value)) || !Number.isFinite(tolerance))
    throw new Error('The SVD overflowed. Rescale the matrix entries and try again.')
  const reconstructed = u.map((row) =>
    Array.from({ length: n }, (_, col) =>
      row.reduce((sum, value, i) => sum + value * singularValues[i] * vt[i][col], 0),
    ),
  )
  const relativeError =
    hypot(
      reconstructed.flatMap((row, i) =>
        row.map((value, j) => (scale ? value / scale - source[i][j] / scale : 0)),
      ),
    ) / Math.max(hypot(work.flat()), Number.MIN_VALUE)
  const orthogonality = u[0].map((_, i) =>
    u[0].map((_, j) => u.reduce((sum, row) => sum + row[i] * row[j], 0) - +(i === j)),
  )
  const orthogonalityError = hypot(orthogonality.flat())
  if (![relativeError, orthogonalityError].every(Number.isFinite))
    throw new Error('The SVD overflowed. Rescale the matrix entries and try again.')
  return {
    u,
    singularValues,
    vt,
    pseudoinverse,
    rank,
    tolerance,
    reconstructionError: relativeError,
    orthogonalityError,
  }
}

/** Least-squares coefficients and orthogonal projection of b onto col(A). */
export function projectOntoColumnSpace(
  input: Matrix,
  vector: number[],
  decomposition = singularValueDecomposition(input),
): ProjectionResult {
  const matrix = validateMatrix(input)
  if (vector.length !== matrix.length || vector.some((value) => !Number.isFinite(value)))
    throw new Error(`Enter ${matrix.length} finite values for vector b.`)
  const coefficients = decomposition.pseudoinverse.map((row) =>
    row.reduce((sum, value, col) => sum + value * vector[col], 0),
  )
  const projection = matrix.map((row) => row.reduce((sum, value, col) => sum + value * coefficients[col], 0))
  const residual = vector.map((value, row) => value - projection[row])
  assertFinite([coefficients, projection, residual])
  return { coefficients, projection, residual, residualNorm: hypot(residual) }
}

function estimateRank(input: Matrix, tolerance: number): number {
  const work = input.map((row) => [...row])
  let pivotRow = 0
  for (let col = 0; col < work[0].length && pivotRow < work.length; col++) {
    let pivot = pivotRow
    for (let row = pivotRow + 1; row < work.length; row++)
      if (Math.abs(work[row][col]) > Math.abs(work[pivot][col])) pivot = row
    if (Math.abs(work[pivot][col]) <= tolerance) continue
    ;[work[pivotRow], work[pivot]] = [work[pivot], work[pivotRow]]
    for (let row = pivotRow + 1; row < work.length; row++) {
      const factor = work[row][col] / work[pivotRow][col]
      for (let j = col; j < work[0].length; j++) work[row][j] -= factor * work[pivotRow][j]
    }
    pivotRow++
  }
  return pivotRow
}

/** Householder QR with a square Q and an m by n R. No column pivoting is used. */
export function qrFactor(input: Matrix): QRResult {
  const source = validateMatrix(input)
  const m = source.length,
    n = source[0].length
  const r = source.map((row) => [...row])
  const q: Matrix = Array.from({ length: m }, (_, row) =>
    Array.from({ length: m }, (_, col) => (row === col ? 1 : 0)),
  )
  const scale = Math.max(...r.flat().map(Math.abs), 0)
  const tolerance = Number.EPSILON * Math.max(m, n) * scale
  for (let col = 0; col < Math.min(m, n); col++) {
    const segment = r.slice(col).map((row) => row[col])
    const norm = hypot(segment)
    if (norm <= tolerance) continue
    const alpha = -Math.sign(segment[0] || 1) * norm
    const v = [...segment]
    v[0] -= alpha
    const vNorm = hypot(v)
    if (!vNorm) continue
    for (let i = 0; i < v.length; i++) v[i] /= vNorm
    for (let j = col; j < n; j++) {
      let projection = 0
      for (let i = 0; i < v.length; i++) projection += v[i] * r[col + i][j]
      for (let i = 0; i < v.length; i++) r[col + i][j] -= 2 * v[i] * projection
    }
    for (let i = 0; i < m; i++) {
      let projection = 0
      for (let j = 0; j < v.length; j++) projection += q[i][col + j] * v[j]
      for (let j = 0; j < v.length; j++) q[i][col + j] -= 2 * projection * v[j]
    }
    for (let row = col + 1; row < m; row++) if (Math.abs(r[row][col]) <= tolerance) r[row][col] = 0
  }
  assertFinite(q)
  assertFinite(r)
  const reconstructed = q.map((row) =>
    Array.from({ length: n }, (_, col) => row.reduce((sum, value, k) => sum + value * r[k][col], 0)),
  )
  const difference = hypot(reconstructed.flatMap((row, i) => row.map((value, j) => value - source[i][j])))
  const inputNorm = hypot(source.flat())
  const orthogonality = q.map((row, i) =>
    row.map((_, j) => row.reduce((sum, _value, k) => sum + q[k][i] * q[k][j], 0) - (i === j ? 1 : 0)),
  )
  const rank = estimateRank(source, tolerance)
  return {
    q,
    r,
    reconstructionError: difference / Math.max(inputNorm, Number.MIN_VALUE),
    orthogonalityError: hypot(orthogonality.flat()),
    rank,
  }
}

function inverse(input: Matrix): Matrix {
  const n = input.length
  const a = input.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))])
  const scale = Math.max(...input.flat().map(Math.abs), 0)
  const tolerance = Number.EPSILON * n * scale
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    if (Math.abs(a[pivot][col]) <= tolerance)
      throw new Error('A is singular to working precision; condition numbers are unbounded.')
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    const divisor = a[col][col]
    for (let j = 0; j < 2 * n; j++) a[col][j] /= divisor
    for (let row = 0; row < n; row++)
      if (row !== col) {
        const factor = a[row][col]
        for (let j = 0; j < 2 * n; j++) a[row][j] -= factor * a[col][j]
      }
  }
  const result = a.map((row) => row.slice(n))
  assertFinite(result)
  return result
}

const norm1 = (matrix: Matrix) =>
  Math.max(...matrix[0].map((_, col) => matrix.reduce((sum, row) => sum + Math.abs(row[col]), 0)))
const normInfinity = (matrix: Matrix) =>
  Math.max(...matrix.map((row) => row.reduce((sum, value) => sum + Math.abs(value), 0)))

/** Computes floating-point 1- and infinity-norm condition numbers for a square matrix. */
export function estimateCondition(input: Matrix): ConditionResult {
  const matrix = validateMatrix(input)
  if (matrix.length !== matrix[0].length) throw new Error('Condition numbers require a square matrix.')
  const inv = inverse(matrix)
  const result = {
    norm1: norm1(matrix),
    normInfinity: normInfinity(matrix),
    condition1: norm1(matrix) * norm1(inv),
    conditionInfinity: normInfinity(matrix) * normInfinity(inv),
  }
  if (Object.values(result).some((value) => !Number.isFinite(value)))
    throw new Error('The condition estimate overflowed; rescale the matrix entries and try again.')
  return result
}

export { MAX_MATRIX_DIMENSION }
