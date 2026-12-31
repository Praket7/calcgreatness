export type Marginal =
  | { kind: 'normal'; mean: number; sd: number }
  | { kind: 'uniform'; min: number; max: number }
  | { kind: 'exponential'; rate: number }

export type CopulaConfig = {
  correlation: number[][]
  marginals: Marginal[]
  samples: number
  seed: number
}

export type CopulaResult = {
  values: number[][]
  means: number[]
  empiricalCorrelation: number[][]
  samples: number
}

const MAX_DIMENSIONS = 8
const MAX_SAMPLES = 100_000

export function validateCorrelationMatrix(matrix: number[][]): number[][] {
  const n = matrix.length
  if (n < 2 || n > MAX_DIMENSIONS || matrix.some((row) => !Array.isArray(row) || row.length !== n)) {
    throw new Error(`Correlation matrix must be square with 2 to ${MAX_DIMENSIONS} variables.`)
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const value = matrix[i][j]
      if (!Number.isFinite(value) || value < -1 || value > 1)
        throw new Error('Every correlation must be finite and between −1 and 1.')
      if (Math.abs(value - matrix[j][i]) > 1e-10) throw new Error('Correlation matrix must be symmetric.')
      if (i === j && Math.abs(value - 1) > 1e-10) throw new Error('Every diagonal entry must equal 1.')
    }
  }

  // Cholesky factorization both validates positive definiteness and supplies
  // the transform used by the sampler. Singular matrices are rejected because
  // this implementation intentionally uses an ordinary Cholesky factor.
  const lower = Array.from({ length: n }, () => Array<number>(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let residual = matrix[i][j]
      for (let k = 0; k < j; k++) residual -= lower[i][k] * lower[j][k]
      if (i === j) {
        if (!(residual > 1e-12))
          throw new Error(
            'Correlation matrix must be positive definite; singular and near-singular matrices are not supported.',
          )
        lower[i][j] = Math.sqrt(residual)
      } else lower[i][j] = residual / lower[j][j]
    }
  }
  return lower
}

export function inverseStandardNormal(p: number): number {
  if (!(p > 0 && p < 1)) throw new Error('Normal quantile input must be strictly between 0 and 1.')
  // Peter J. Acklam's rational approximation, with relative error below 1e-9.
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1,
    2.506628277459239,
  ]
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1,
    -1.328068155288572e1,
  ]
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968,
    2.938163982698783,
  ]
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416]
  const low = 0.02425,
    high = 1 - low
  if (p < low) {
    const q = Math.sqrt(-2 * Math.log(p))
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    )
  }
  if (p > high) {
    const q = Math.sqrt(-2 * Math.log(1 - p))
    return (
      -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    )
  }
  const q = p - 0.5,
    r = q * q
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  )
}

function makeRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function validateMarginal(marginal: Marginal, index: number): void {
  const bad = () => {
    throw new Error(`Variable ${index + 1} has invalid marginal parameters.`)
  }
  if (
    marginal.kind === 'normal' &&
    (!Number.isFinite(marginal.mean) || !Number.isFinite(marginal.sd) || marginal.sd <= 0)
  )
    bad()
  if (
    marginal.kind === 'uniform' &&
    (!Number.isFinite(marginal.min) || !Number.isFinite(marginal.max) || marginal.min >= marginal.max)
  )
    bad()
  if (marginal.kind === 'exponential' && (!Number.isFinite(marginal.rate) || marginal.rate <= 0)) bad()
}

function transform(marginal: Marginal, z: number): number {
  if (marginal.kind === 'normal') return marginal.mean + marginal.sd * z
  // The normal CDF is evaluated by a fast, standard rational approximation.
  const p = Math.min(1 - Number.EPSILON, Math.max(Number.EPSILON, 0.5 * (1 + erf(z / Math.SQRT2))))
  if (marginal.kind === 'uniform') return marginal.min + (marginal.max - marginal.min) * p
  return -Math.log1p(-p) / marginal.rate
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1,
    a = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * a)
  const polynomial =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t
  return sign * (1 - polynomial * Math.exp(-a * a))
}

export function runCopula(config: CopulaConfig): CopulaResult {
  const n = config.marginals.length
  if (!Number.isInteger(config.samples) || config.samples < 100 || config.samples > MAX_SAMPLES)
    throw new Error(`Samples must be an integer from 100 to ${MAX_SAMPLES.toLocaleString()}.`)
  if (!Number.isInteger(config.seed) || config.seed < 0 || config.seed > 0xffffffff)
    throw new Error('Seed must be an integer from 0 to 4,294,967,295.')
  if (n < 2 || n > MAX_DIMENSIONS || config.correlation.length !== n)
    throw new Error(`Choose 2 to ${MAX_DIMENSIONS} variables and provide a matching correlation matrix.`)
  config.marginals.forEach(validateMarginal)
  const lower = validateCorrelationMatrix(config.correlation)
  const random = makeRandom(config.seed)
  const values = Array.from({ length: config.samples }, () => Array<number>(n))
  for (let row = 0; row < config.samples; row++) {
    const independent: number[] = []
    for (let i = 0; i < n; i += 2) {
      const u1 = Math.max(random(), Number.MIN_VALUE),
        u2 = random()
      const radius = Math.sqrt(-2 * Math.log(u1)),
        angle = 2 * Math.PI * u2
      independent.push(radius * Math.cos(angle))
      if (independent.length < n) independent.push(radius * Math.sin(angle))
    }
    for (let i = 0; i < n; i++) {
      let z = 0
      for (let j = 0; j <= i; j++) z += lower[i][j] * independent[j]
      const p = Math.min(1 - Number.EPSILON, Math.max(Number.EPSILON, 0.5 * (1 + erf(z / Math.SQRT2))))
      values[row][i] = transform(config.marginals[i], inverseStandardNormal(p))
    }
  }
  const means = Array.from(
    { length: n },
    (_, column) => values.reduce((sum, row) => sum + row[column], 0) / config.samples,
  )
  const empiricalCorrelation = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      const covariance = values.reduce((sum, row) => sum + (row[i] - means[i]) * (row[j] - means[j]), 0)
      if (i === j) return 1
      const varianceI = values.reduce((sum, row) => sum + (row[i] - means[i]) ** 2, 0)
      const varianceJ = values.reduce((sum, row) => sum + (row[j] - means[j]) ** 2, 0)
      return covariance / Math.sqrt(varianceI * varianceJ)
    }),
  )
  return { values, means, empiricalCorrelation, samples: config.samples }
}
