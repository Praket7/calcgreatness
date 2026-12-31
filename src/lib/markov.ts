export type TransitionMatrix = number[][]
export interface MarkovRun {
  states: number[]
  counts: number[]
  seed: number
  steps: number
}

const MAX_STATES = 12
const MAX_STEPS = 1_000_000
const finite = (n: number) => Number.isFinite(n) && Math.abs(n) <= 1e9

export function validateTransitionMatrix(matrix: TransitionMatrix, tolerance = 1e-9): string[] {
  const errors: string[] = []
  if (!Array.isArray(matrix) || matrix.length < 1 || matrix.length > MAX_STATES)
    return [`Use between 1 and ${MAX_STATES} states.`]
  matrix.forEach((row, i) => {
    if (!Array.isArray(row) || row.length !== matrix.length) {
      errors.push(`Row ${i + 1} must contain ${matrix.length} probabilities.`)
      return
    }
    if (row.some((value) => !finite(value))) {
      errors.push(`Row ${i + 1} contains a non-finite or unsupported value.`)
      return
    }
    if (row.some((value) => value < 0 || value > 1))
      errors.push(`Row ${i + 1} must contain probabilities from 0 to 1.`)
    const sum = row.reduce((total, value) => total + value, 0)
    if (Math.abs(sum - 1) > tolerance) errors.push(`Row ${i + 1} sums to ${sum.toPrecision(6)}; expected 1.`)
  })
  return errors
}

/** Solve pi P = pi and sum(pi)=1. Returns null when the stationary distribution is not unique. */
export function stationaryDistribution(matrix: TransitionMatrix): number[] | null {
  const errors = validateTransitionMatrix(matrix)
  if (errors.length) throw new Error(errors[0])
  const n = matrix.length
  const a: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === n - 1 ? 1 : matrix[j][i] - (i === j ? 1 : 0))),
  )
  const b: number[] = Array.from({ length: n }, (_, i) => (i === n - 1 ? 1 : 0))
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    if (Math.abs(a[pivot][col]) < 1e-12) return null
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    ;[b[col], b[pivot]] = [b[pivot], b[col]]
    const divisor = a[col][col]
    for (let j = col; j < n; j++) a[col][j] /= divisor
    b[col] /= divisor
    for (let row = 0; row < n; row++)
      if (row !== col) {
        const factor = a[row][col]
        for (let j = col; j < n; j++) a[row][j] -= factor * a[col][j]
        b[row] -= factor * b[col]
      }
  }
  const distribution = b.map((value) => (Math.abs(value) < 1e-12 ? 0 : value))
  if (distribution.some((value) => value < -1e-9 || !Number.isFinite(value))) return null
  const total = distribution.reduce((sum, value) => sum + value, 0)
  return total > 0 ? distribution.map((value) => Math.max(0, value) / total) : null
}

function random(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function simulateMarkovChain(
  matrix: TransitionMatrix,
  start: number,
  steps: number,
  seed: number,
): MarkovRun {
  const errors = validateTransitionMatrix(matrix)
  if (errors.length) throw new Error(errors[0])
  if (!Number.isInteger(start) || start < 0 || start >= matrix.length)
    throw new Error('Choose a valid starting state.')
  if (!Number.isInteger(steps) || steps < 1 || steps > MAX_STEPS)
    throw new Error(`Steps must be an integer from 1 to ${MAX_STEPS.toLocaleString()}.`)
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new Error('Seed must be an integer from 0 to 4,294,967,295.')
  const draw = random(seed),
    states = [start],
    counts = Array(matrix.length).fill(0)
  counts[start]++
  for (let step = 0; step < steps; step++) {
    const row = matrix[states.at(-1)!],
      value = draw()
    let cumulative = 0,
      next = row.length - 1
    for (let i = 0; i < row.length; i++) {
      cumulative += row[i]
      if (value < cumulative) {
        next = i
        break
      }
    }
    states.push(next)
    counts[next]++
  }
  return { states, counts, seed, steps }
}
