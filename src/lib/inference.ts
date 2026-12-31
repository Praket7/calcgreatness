export type Alternative = 'two-sided' | 'less' | 'greater'
export type MeanSummary = { mean: number; sd: number; n: number }

function logGamma(z: number): number {
  const coefficients = [
    676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905,
    -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7,
  ]
  if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z)
  const shifted = z - 1
  let sum = 0.9999999999998099
  coefficients.forEach((value, index) => {
    sum += value / (shifted + index + 1)
  })
  const t = shifted + coefficients.length - 0.5
  return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(sum)
}

function betaFraction(a: number, b: number, x: number): number {
  const maxIterations = 200,
    epsilon = 3e-14,
    floor = 1e-300
  const qab = a + b,
    qap = a + 1,
    qam = a - 1
  let c = 1,
    d = 1 - (qab * x) / qap
  if (Math.abs(d) < floor) d = floor
  d = 1 / d
  let h = d
  for (let m = 1; m <= maxIterations; m++) {
    const m2 = 2 * m
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2))
    d = 1 + aa * d
    if (Math.abs(d) < floor) d = floor
    c = 1 + aa / c
    if (Math.abs(c) < floor) c = floor
    d = 1 / d
    h *= d * c
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2))
    d = 1 + aa * d
    if (Math.abs(d) < floor) d = floor
    c = 1 + aa / c
    if (Math.abs(c) < floor) c = floor
    d = 1 / d
    const delta = d * c
    h *= delta
    if (Math.abs(delta - 1) < epsilon) break
  }
  return h
}

function regularizedBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log1p(-x))
  return x < (a + 1) / (a + b + 2)
    ? (front * betaFraction(a, b, x)) / a
    : 1 - (front * betaFraction(b, a, 1 - x)) / b
}

export function studentTCdf(t: number, degreesOfFreedom: number): number {
  if (!(degreesOfFreedom > 0) || !Number.isFinite(t))
    throw new Error('Use a finite t statistic and positive degrees of freedom.')
  if (t === 0) return 0.5
  const x = degreesOfFreedom / (degreesOfFreedom + t * t)
  const tail = 0.5 * regularizedBeta(x, degreesOfFreedom / 2, 0.5)
  return t > 0 ? 1 - tail : tail
}

export function validateMeanSummary(input: MeanSummary): void {
  if (![input.mean, input.sd, input.n].every(Number.isFinite))
    throw new Error('Enter finite summary statistics.')
  if (input.sd <= 0 || input.n < 2 || !Number.isInteger(input.n))
    throw new Error('Use a positive sample standard deviation and an integer sample size of at least 2.')
}

export function meanInterval(input: MeanSummary, confidence: number) {
  validateMeanSummary(input)
  if (!(confidence > 0 && confidence < 1)) throw new Error('Confidence level must be between 0 and 1.')
  const alpha = 1 - confidence,
    se = input.sd / Math.sqrt(input.n)
  let low = 0,
    high = 100
  for (let i = 0; i < 70; i++) {
    const mid = (low + high) / 2
    if (studentTCdf(mid, input.n - 1) < 1 - alpha / 2) low = mid
    else high = mid
  }
  const critical = (low + high) / 2
  return { lower: input.mean - critical * se, upper: input.mean + critical * se, standardError: se, critical }
}

export function meanTest(input: MeanSummary, nullMean: number, alternative: Alternative) {
  validateMeanSummary(input)
  if (!Number.isFinite(nullMean)) throw new Error('Enter a finite null mean.')
  const standardError = input.sd / Math.sqrt(input.n),
    statistic = (input.mean - nullMean) / standardError
  const cdf = studentTCdf(statistic, input.n - 1)
  const pValue =
    alternative === 'two-sided'
      ? Math.min(1, 2 * Math.min(cdf, 1 - cdf))
      : alternative === 'less'
        ? cdf
        : 1 - cdf
  return { statistic, degreesOfFreedom: input.n - 1, standardError, pValue }
}

export function proportionInterval(successes: number, n: number, confidence: number) {
  if (!Number.isInteger(n) || !Number.isInteger(successes) || n < 1 || successes < 0 || successes > n)
    throw new Error('Use integer counts with 0 ≤ successes ≤ sample size.')
  if (!(confidence > 0 && confidence < 1)) throw new Error('Confidence level must be between 0 and 1.')
  const p = successes / n,
    alpha = 1 - confidence
  let low = 0,
    high = 9
  for (let i = 0; i < 70; i++) {
    const mid = (low + high) / 2
    if (normalCdf(mid) < 1 - alpha / 2) low = mid
    else high = mid
  }
  const z = (low + high) / 2,
    denominator = 1 + (z * z) / n
  const center = (p + (z * z) / (2 * n)) / denominator
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denominator
  return { lower: center - half, upper: center + half, estimate: p, critical: z }
}

export function proportionTest(
  successes: number,
  n: number,
  nullProportion: number,
  alternative: Alternative,
) {
  if (!Number.isInteger(n) || !Number.isInteger(successes) || n < 1 || successes < 0 || successes > n)
    throw new Error('Use integer counts with 0 ≤ successes ≤ sample size.')
  if (!(nullProportion > 0 && nullProportion < 1)) throw new Error('Null proportion must be between 0 and 1.')
  const estimate = successes / n,
    standardError = Math.sqrt((nullProportion * (1 - nullProportion)) / n)
  const statistic = (estimate - nullProportion) / standardError,
    cdf = normalCdf(statistic)
  const pValue =
    alternative === 'two-sided'
      ? Math.min(1, 2 * Math.min(cdf, 1 - cdf))
      : alternative === 'less'
        ? cdf
        : 1 - cdf
  return {
    estimate,
    statistic,
    standardError,
    pValue,
    expectedSuccesses: n * nullProportion,
    expectedFailures: n * (1 - nullProportion),
  }
}

export type Population = 'normal' | 'uniform' | 'exponential'
export function simulateMeans(population: Population, n: number, repetitions: number, seed = 20261230) {
  if (
    !Number.isInteger(n) ||
    n < 2 ||
    n > 1000 ||
    !Number.isInteger(repetitions) ||
    repetitions < 100 ||
    repetitions > 10000
  )
    throw new Error('Use sample size 2–1,000 and 100–10,000 repetitions.')
  let state = seed >>> 0
  const random = () => {
    state = (1664525 * state + 1013904223) >>> 0
    return (state + 0.5) / 4294967296
  }
  const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random())
  const means = Array.from({ length: repetitions }, () => {
    let sum = 0
    for (let i = 0; i < n; i++) {
      const value =
        population === 'normal'
          ? normal()
          : population === 'uniform'
            ? Math.sqrt(12) * (random() - 0.5)
            : -Math.log(random()) - 1
      sum += value
    }
    return sum / n
  })
  const mean = means.reduce((sum, value) => sum + value, 0) / repetitions
  return {
    means,
    mean,
    standardDeviation: Math.sqrt(
      means.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (repetitions - 1),
    ),
    theoreticalStandardError: 1 / Math.sqrt(n),
  }
}

export type BayesianModel = 'beta-binomial' | 'normal-normal'
export type BayesianSummary = {
  model: BayesianModel
  prior: { mean: number; sd: number }
  posterior: { mean: number; sd: number }
  interval: { lower: number; upper: number; level: number }
  density: Array<{ x: number; prior: number; posterior: number }>
}

function normalQuantile(p: number): number {
  if (!(p > 0 && p < 1)) throw new Error('Probability must be between 0 and 1.')
  let low = -10,
    high = 10
  for (let i = 0; i < 80; i++) {
    const mid = (low + high) / 2
    if (normalCdf(mid) < p) low = mid
    else high = mid
  }
  return (low + high) / 2
}

function betaPdf(x: number, a: number, b: number): number {
  if (x <= 0 || x >= 1)
    return (a === 1 && x === 0) || (b === 1 && x === 1)
      ? Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b))
      : 0
  return Math.exp(
    (a - 1) * Math.log(x) + (b - 1) * Math.log1p(-x) + logGamma(a + b) - logGamma(a) - logGamma(b),
  )
}

function betaQuantile(p: number, a: number, b: number): number {
  let low = 0,
    high = 1
  for (let i = 0; i < 80; i++) {
    const mid = (low + high) / 2
    if (regularizedBeta(mid, a, b) < p) low = mid
    else high = mid
  }
  return (low + high) / 2
}

export function bayesianSummary(input: {
  model: BayesianModel
  priorA: number
  priorB: number
  successes: number
  trials: number
  sampleMean: number
  sampleSize: number
  knownSd: number
  level: number
}): BayesianSummary {
  const { model, priorA, priorB, successes, trials, sampleMean, sampleSize, knownSd, level } = input
  if (!(level > 0 && level < 1)) throw new Error('Credible level must be between 0 and 1.')
  if (model === 'beta-binomial') {
    if (
      !(priorA > 0 && priorB > 0) ||
      !Number.isInteger(trials) ||
      !Number.isInteger(successes) ||
      trials < 1 ||
      successes < 0 ||
      successes > trials
    )
      throw new Error('Use positive Beta prior shapes and integer counts with 0 ≤ successes ≤ trials.')
    const a = priorA + successes,
      b = priorB + trials - successes,
      alpha = (1 - level) / 2
    const density = Array.from({ length: 161 }, (_, i) => {
      const x = (i + 0.5) / 161
      return { x, prior: betaPdf(x, priorA, priorB), posterior: betaPdf(x, a, b) }
    })
    return {
      model,
      prior: {
        mean: priorA / (priorA + priorB),
        sd: Math.sqrt((priorA * priorB) / ((priorA + priorB) ** 2 * (priorA + priorB + 1))),
      },
      posterior: { mean: a / (a + b), sd: Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1))) },
      interval: { lower: betaQuantile(alpha, a, b), upper: betaQuantile(1 - alpha, a, b), level },
      density,
    }
  }
  if (
    ![priorA, priorB, sampleMean, sampleSize, knownSd].every(Number.isFinite) ||
    !(priorB > 0) ||
    !(knownSd > 0) ||
    !(sampleSize > 0)
  )
    throw new Error('Use finite values, positive prior and known SD, and a positive sample size.')
  const priorVariance = priorB ** 2,
    sampleVarianceOfMean = knownSd ** 2 / sampleSize
  const posteriorVariance = 1 / (1 / priorVariance + 1 / sampleVarianceOfMean)
  const posteriorMean = posteriorVariance * (priorA / priorVariance + sampleMean / sampleVarianceOfMean)
  const priorSd = priorB,
    posteriorSd = Math.sqrt(posteriorVariance),
    z = normalQuantile((1 + level) / 2)
  const min = Math.min(priorA - 4 * priorSd, posteriorMean - 4 * posteriorSd),
    max = Math.max(priorA + 4 * priorSd, posteriorMean + 4 * posteriorSd)
  const normalPdf = (x: number, mean: number, sd: number) =>
    Math.exp(-0.5 * ((x - mean) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI))
  const density = Array.from({ length: 161 }, (_, i) => {
    const x = min + ((max - min) * i) / 160
    return { x, prior: normalPdf(x, priorA, priorSd), posterior: normalPdf(x, posteriorMean, posteriorSd) }
  })
  return {
    model,
    prior: { mean: priorA, sd: priorSd },
    posterior: { mean: posteriorMean, sd: posteriorSd },
    interval: { lower: posteriorMean - z * posteriorSd, upper: posteriorMean + z * posteriorSd, level },
    density,
  }
}

export function simulatePosterior(summary: BayesianSummary, repetitions: number, seed: number) {
  if (
    !Number.isInteger(repetitions) ||
    repetitions < 100 ||
    repetitions > 100000 ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 4294967295
  )
    throw new Error('Use 100–100,000 draws and an integer seed from 0 to 4,294,967,295.')
  let state = seed >>> 0
  const random = () => {
    state = (1664525 * state + 1013904223) >>> 0
    return (state + 0.5) / 4294967296
  }
  const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random())
  const values = Array.from({ length: repetitions }, () =>
    summary.model === 'normal-normal'
      ? summary.posterior.mean + summary.posterior.sd * normal()
      : (() => {
          // Beta draws by a gamma ratio (Marsaglia–Tsang, with shape boosting below 1).
          const gamma = (shape: number): number => {
            if (shape < 1) return gamma(shape + 1) * random() ** (1 / shape)
            const d = shape - 1 / 3,
              c = 1 / Math.sqrt(9 * d)
            for (;;) {
              const x = normal(),
                v0 = 1 + c * x
              if (v0 <= 0) continue
              const v = v0 ** 3,
                u = random()
              if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v)))
                return d * v
            }
          }
          // Posterior beta shapes are recovered from mean and variance.
          const concentration =
            (summary.posterior.mean * (1 - summary.posterior.mean)) / summary.posterior.sd ** 2 - 1
          return (
            gamma(summary.posterior.mean * concentration) /
            (gamma(summary.posterior.mean * concentration) +
              gamma((1 - summary.posterior.mean) * concentration))
          )
        })(),
  )
  const mean = values.reduce((sum, value) => sum + value, 0) / repetitions
  return {
    values,
    mean,
    standardDeviation: Math.sqrt(
      values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (repetitions - 1),
    ),
    seed,
  }
}
import { normalCdf } from './probabilityMath'
export { normalCdf } from './probabilityMath'
