export type EqualityConstraint = { coefficients: number[]; value: number }
export type ConstrainedRegressionResult = {
  degree: number
  center: number
  scale: number
  coefficients: number[]
  residuals: [number, number][]
  weights: number[]
  rSquared: number
  weightedSse: number
  designRank: number
  constraintRank: number
  degreesOfFreedom: number
}

/** Fits a polynomial in t=(x-center)/scale subject to exact linear equalities on its coefficients. */
export function fitConstrainedPolynomial(
  points: [number, number][],
  degree: number,
  constraints: EqualityConstraint[],
  weights?: number[],
): ConstrainedRegressionResult {
  if (!Number.isInteger(degree) || degree < 0 || degree > 6)
    throw new Error('Choose a polynomial degree from 0 to 6.')
  const p = degree + 1
  if (!constraints.length) throw new Error('Add at least one equality constraint.')
  if (
    constraints.some(
      (row) =>
        row.coefficients.length !== p ||
        !Number.isFinite(row.value) ||
        row.coefficients.some((v) => !Number.isFinite(v)),
    )
  )
    throw new Error(`Each constraint needs ${p} finite coefficients and a finite right-hand side.`)
  if (weights && (weights.length !== points.length || weights.some((w) => !Number.isFinite(w) || w < 0)))
    throw new Error('Weights must be finite, non-negative, and match the data points.')
  const valid = points
    .map(([x, y], i) => ({ x, y, w: weights?.[i] ?? 1 }))
    .filter((row) => Number.isFinite(row.x) && Number.isFinite(row.y))
  const active = valid.filter((row) => row.w > 0)
  if (active.length === 0) throw new Error('At least one finite point must have positive weight.')
  const min = Math.min(...active.map((row) => row.x)),
    max = Math.max(...active.map((row) => row.x))
  const center = min / 2 + max / 2,
    scale = max / 2 - min / 2
  if (!Number.isFinite(scale)) throw new Error('The x range is too large to scale safely.')
  const safeScale = degree === 0 || scale === 0 ? 1 : scale

  // Reduced row echelon form yields a particular solution and a null-space basis.
  const a = constraints.map((row) => [...row.coefficients, row.value]),
    pivots: number[] = []
  const matrixScale = Math.max(1, ...constraints.flatMap((row) => row.coefficients.map(Math.abs)))
  const tol = 1e-11 * matrixScale
  let pivotRow = 0
  for (let col = 0; col < p && pivotRow < a.length; col++) {
    let best = pivotRow
    for (let r = pivotRow + 1; r < a.length; r++) if (Math.abs(a[r][col]) > Math.abs(a[best][col])) best = r
    if (Math.abs(a[best][col]) <= tol) continue
    ;[a[pivotRow], a[best]] = [a[best], a[pivotRow]]
    const divisor = a[pivotRow][col]
    a[pivotRow] = a[pivotRow].map((value) => value / divisor)
    for (let r = 0; r < a.length; r++)
      if (r !== pivotRow) {
        const factor = a[r][col]
        if (factor !== 0) a[r] = a[r].map((value, j) => value - factor * a[pivotRow][j])
      }
    pivots.push(col)
    pivotRow++
  }
  for (const row of a)
    if (row.slice(0, p).every((value) => Math.abs(value) <= tol) && Math.abs(row[p]) > tol * 10)
      throw new Error('Equality constraints are inconsistent; no coefficient vector satisfies all rows.')
  const free = Array.from({ length: p }, (_, i) => i).filter((i) => !pivots.includes(i))
  const particular = Array(p).fill(0)
  pivots.forEach((col, row) => {
    particular[col] = a[row][p]
  })
  const basis = free.map((freeCol) => {
    const vector = Array(p).fill(0)
    vector[freeCol] = 1
    pivots.forEach((col, row) => {
      vector[col] = -a[row][freeCol]
    })
    return vector
  })
  if (basis.length > active.length)
    throw new Error(
      `Rank deficient constrained fit: ${basis.length} free coefficient directions exceed ${active.length} positive-weight observations.`,
    )

  const design = active.map(({ x, y, w }) => {
    const t = (x - center) / safeScale,
      powers = Array.from({ length: p }, (_, i) => t ** i)
    return {
      row: basis.map((vector) => Math.sqrt(w) * vector.reduce((sum, value, i) => sum + value * powers[i], 0)),
      target: Math.sqrt(w) * (y - particular.reduce((sum, value, i) => sum + value * powers[i], 0)),
    }
  })
  const q: number[][] = [],
    r = Array.from({ length: basis.length }, () => Array(basis.length).fill(0))
  for (let j = 0; j < basis.length; j++) {
    let v = design.map((row) => row.row[j])
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < j; i++) {
        const projection = q[i].reduce((sum, value, k) => sum + value * v[k], 0)
        r[i][j] += projection
        v = v.map((value, k) => value - projection * q[i][k])
      }
    const norm = Math.hypot(...v)
    if (!Number.isFinite(norm) || norm <= 1e-11 * Math.sqrt(active.length))
      throw new Error(
        `Rank deficient constrained fit: the data identify only ${j} of ${basis.length} free coefficient directions.`,
      )
    r[j][j] = norm
    q.push(v.map((value) => value / norm))
  }
  const qty = q.map((column) => column.reduce((sum, value, i) => sum + value * design[i].target, 0)),
    z = Array(basis.length).fill(0)
  for (let i = basis.length - 1; i >= 0; i--)
    z[i] = (qty[i] - r[i].slice(i + 1).reduce((sum, value, k) => sum + value * z[k + i + 1], 0)) / r[i][i]
  const coefficients = particular.map(
    (value, i) => value + basis.reduce((sum, vector, j) => sum + vector[i] * z[j], 0),
  )
  if (!coefficients.every(Number.isFinite))
    throw new Error('Constrained regression produced non-finite coefficients.')
  const evaluate = (x: number) =>
    coefficients.reduceRight((sum, value) => sum * ((x - center) / safeScale) + value, 0)
  const residuals = valid.map(({ x, y }) => [x, y - evaluate(x)] as [number, number])
  const weightSum = active.reduce((sum, row) => sum + row.w, 0),
    mean = active.reduce((sum, row) => sum + row.w * row.y, 0) / weightSum
  const weightedSse = active.reduce((sum, row) => sum + row.w * (row.y - evaluate(row.x)) ** 2, 0)
  const sst = active.reduce((sum, row) => sum + row.w * (row.y - mean) ** 2, 0)
  if (![weightedSse, sst, ...residuals.flat()].every(Number.isFinite))
    throw new Error('Constrained regression error is too large to represent safely.')
  return {
    degree,
    center,
    scale: safeScale,
    coefficients,
    residuals,
    weights: valid.map((row) => row.w),
    weightedSse,
    designRank: basis.length,
    constraintRank: pivots.length,
    degreesOfFreedom: active.length - basis.length,
    rSquared: sst === 0 ? (weightedSse <= 1e-20 ? 1 : 0) : 1 - weightedSse / sst,
  }
}
