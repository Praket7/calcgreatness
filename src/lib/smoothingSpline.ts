export type CurvePoint = [number, number]

export interface SmoothingSplineFit {
  points: CurvePoint[]
  lambda: number
  evaluate: (x: number) => number
  fittedValues: CurvePoint[]
  rmse: number
}

function cleanPoints(points: CurvePoint[], minimum = 3): CurvePoint[] {
  if (!Array.isArray(points) || points.length < minimum || points.length > 200) {
    throw new Error(`Enter between ${minimum} and 200 finite data points.`)
  }
  const sorted = points
    .map(([x, y]) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Every x and y value must be finite.')
      return [x, y] as CurvePoint
    })
    .sort((a, b) => a[0] - b[0])
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i][0] === sorted[i - 1][0]) throw new Error('Each x value must be distinct.')
  }
  if (!(sorted.at(-1)![0] > sorted[0][0])) throw new Error('The x interval must have positive width.')
  return sorted
}

function solve(matrix: number[][], rhs: number[]): number[] {
  const n = rhs.length
  const a = matrix.map((row, i) => [...row, rhs[i]])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    if (Math.abs(a[pivot][col]) < 1e-13)
      throw new Error('The spline system is numerically singular; check the x spacing.')
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    const divisor = a[col][col]
    for (let j = col; j <= n; j++) a[col][j] /= divisor
    for (let row = 0; row < n; row++) {
      if (row === col) continue
      const factor = a[row][col]
      for (let j = col; j <= n; j++) a[row][j] -= factor * a[col][j]
    }
  }
  return a.map((row) => row[n])
}

function solveMany(matrix: number[][], rightSides: number[][]): number[][] {
  const n = matrix.length,
    count = rightSides[0]?.length ?? 0
  const a = matrix.map((row, i) => [...row, ...rightSides[i]])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    if (Math.abs(a[pivot][col]) < 1e-13)
      throw new Error('The spline system is numerically singular; check the x spacing.')
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    const divisor = a[col][col]
    for (let j = col; j < n + count; j++) a[col][j] /= divisor
    for (let row = 0; row < n; row++) {
      if (row === col) continue
      const factor = a[row][col]
      for (let j = col; j < n + count; j++) a[row][j] -= factor * a[col][j]
    }
  }
  return a.map((row) => row.slice(n))
}

function interpolatingSpline(data: CurvePoint[]): (x: number) => number {
  const n = data.length
  const h = Array.from({ length: n - 1 }, (_, i) => data[i + 1][0] - data[i][0])
  const matrix = Array.from({ length: n }, () => Array(n).fill(0))
  const rhs = Array(n).fill(0)
  matrix[0][0] = matrix[n - 1][n - 1] = 1 // natural: second derivative is zero at both endpoints
  for (let i = 1; i < n - 1; i++) {
    matrix[i][i - 1] = h[i - 1]
    matrix[i][i] = 2 * (h[i - 1] + h[i])
    matrix[i][i + 1] = h[i]
    rhs[i] = 6 * ((data[i + 1][1] - data[i][1]) / h[i] - (data[i][1] - data[i - 1][1]) / h[i - 1])
  }
  const second = solve(matrix, rhs)
  return (x) => {
    let low = 0,
      high = n - 1
    while (low + 1 < high) {
      const mid = (low + high) >> 1
      if (x <= data[mid][0]) high = mid
      else low = mid
    }
    const width = h[low],
      a = (data[low + 1][0] - x) / width,
      b = (x - data[low][0]) / width
    return (
      a * data[low][1] +
      b * data[low + 1][1] +
      (((a ** 3 - a) * second[low] + (b ** 3 - b) * second[low + 1]) * width ** 2) / 6
    )
  }
}

function penalizedSpline(points: CurvePoint[], lambda: number): (x: number) => number {
  const data = cleanPoints(points)
  if (!Number.isFinite(lambda) || lambda < 0 || lambda > 1e6)
    throw new Error('Smoothing strength must be between 0 and 1,000,000.')
  const n = data.length
  if (lambda === 0) return interpolatingSpline(data)

  // Scale x to [0,1] so the smoothing parameter has stable behavior across units.
  const xmin = data[0][0],
    span = data[n - 1][0] - xmin
  const normalized = data.map(([x, y]) => [(x - xmin) / span, y] as CurvePoint)
  const h = Array.from({ length: n - 1 }, (_, i) => normalized[i + 1][0] - normalized[i][0])
  const columns = n - 2
  const q = Array.from({ length: n }, () => Array(columns).fill(0))
  const r = Array.from({ length: columns }, () => Array(columns).fill(0))
  for (let j = 0; j < columns; j++) {
    q[j][j] = 1 / h[j]
    q[j + 1][j] = -(1 / h[j] + 1 / h[j + 1])
    q[j + 2][j] = 1 / h[j + 1]
    r[j][j] = (h[j] + h[j + 1]) / 3
    if (j + 1 < columns) r[j][j + 1] = r[j + 1][j] = h[j + 1] / 6
  }
  const rInverseQt = solveMany(
    r,
    q[0].map((_, k) => q.map((row) => row[k])),
  )
  const system = Array.from({ length: n }, (_, i) =>
    Array.from(
      { length: n },
      (_, j) => (i === j ? 1 : 0) + lambda * q[i].reduce((sum, left, k) => sum + left * rInverseQt[k][j], 0),
    ),
  )
  const fitted = solve(
    system,
    normalized.map(([, y]) => y),
  )
  const curve = interpolatingSpline(normalized.map(([x], i) => [x, fitted[i]]))
  return (x) => curve((x - xmin) / span)
}

export function fitSmoothingSpline(points: CurvePoint[], lambda: number): SmoothingSplineFit {
  const data = cleanPoints(points)
  const spline = penalizedSpline(data, lambda)
  const evaluate = (x: number) => (x < data[0][0] || x > data.at(-1)![0] ? NaN : spline(x))
  const fittedValues = data.map(([x]) => [x, evaluate(x)] as CurvePoint)
  const rmse = Math.sqrt(fittedValues.reduce((sum, [, y], i) => sum + (y - data[i][1]) ** 2, 0) / data.length)
  return { points: data, lambda, evaluate, fittedValues, rmse }
}

export interface CrossValidationResult {
  lambda: number
  score: number
  candidates: Array<{ lambda: number; score: number }>
}

export function selectSmoothingByCrossValidation(points: CurvePoint[]): CrossValidationResult {
  const data = cleanPoints(points, 4)
  if (data.length > 40)
    throw new Error(
      'Cross validation supports at most 40 points; choose manual smoothing for larger datasets.',
    )
  // A logarithmic grid covers interpolation through heavy smoothing. Held-out endpoints
  // use the nearest spline segment's cubic extension for scoring only; final fits never extrapolate.
  const lambdas = [0, 1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 0.1, 1, 10, 100, 1000, 1e4]
  const candidates = lambdas.map((lambda) => {
    let squared = 0
    for (let held = 0; held < data.length; held++) {
      const training = data.filter((_, index) => index !== held)
      const curve = penalizedSpline(training, lambda)
      const x = data[held][0]
      const estimate = curve(x)
      squared += (estimate - data[held][1]) ** 2
    }
    return { lambda, score: Math.sqrt(squared / data.length) }
  })
  const best = candidates.reduce((current, candidate) =>
    candidate.score < current.score ? candidate : current,
  )
  return { ...best, candidates }
}
