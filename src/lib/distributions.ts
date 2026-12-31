export type DistributionKind = 'normal' | 'uniform' | 'exponential' | 'binomial' | 'poisson'
export type DistributionInput = { kind: DistributionKind; a: number; b: number }
export type DistributionPoint = { x: number; y: number }

export function validateDistribution({ kind, a, b }: DistributionInput): void {
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error('Enter finite distribution parameters.')
  if (
    kind === 'normal' &&
    (b <= 0 ||
      !Number.isFinite(a - 4 * b) ||
      !Number.isFinite(a + 4 * b) ||
      !Number.isFinite(8 * b) ||
      1 / (b * Math.sqrt(2 * Math.PI)) > Number.MAX_VALUE / 2)
  )
    throw new Error('Use a finite mean and a positive standard deviation that can be plotted.')
  if (kind === 'uniform' && (b <= a || !Number.isFinite(b - a) || 1 / (b - a) > Number.MAX_VALUE / 2))
    throw new Error('Use finite uniform bounds with a positive, plottable interval.')
  if (
    kind === 'exponential' &&
    (a <= 0 || a > Number.MAX_VALUE / 2 || !Number.isFinite(-Math.log(0.005) / a))
  )
    throw new Error('Use a positive exponential rate that can be plotted.')
  if (kind === 'binomial' && (!Number.isInteger(a) || a < 1 || a > 1000 || b < 0 || b > 1))
    throw new Error('Binomial trials must be an integer from 1 to 1,000 and p must be from 0 to 1.')
  if (kind === 'poisson' && (a <= 0 || a > 1000))
    throw new Error('Poisson rate must be greater than 0 and at most 1,000.')
}

function binomialMass(n: number, p: number, k: number): number {
  if (k < 0 || k > n) return 0
  if (p === 0) return k === 0 ? 1 : 0
  if (p === 1) return k === n ? 1 : 0
  let logChoose = 0
  for (let i = 1; i <= Math.min(k, n - k); i++)
    logChoose += Math.log(n - Math.min(k, n - k) + i) - Math.log(i)
  return Math.exp(logChoose + k * Math.log(p) + (n - k) * Math.log1p(-p))
}
function poissonMass(rate: number, k: number): number {
  if (k < 0) return 0
  let logFactorial = 0
  for (let i = 2; i <= k; i++) logFactorial += Math.log(i)
  return Math.exp(-rate + k * Math.log(rate) - logFactorial)
}

export function density(input: DistributionInput, x: number): number {
  validateDistribution(input)
  const { kind, a, b } = input
  if (kind === 'normal') return Math.exp(-0.5 * ((x - a) / b) ** 2) / (b * Math.sqrt(2 * Math.PI))
  if (kind === 'uniform') return x >= a && x <= b ? 1 / (b - a) : 0
  if (kind === 'exponential') return x < 0 ? 0 : a * Math.exp(-a * x)
  return kind === 'binomial' ? binomialMass(a, b, Math.round(x)) : poissonMass(a, Math.round(x))
}

export function cumulative(input: DistributionInput, x: number): number {
  validateDistribution(input)
  const { kind, a, b } = input
  if (kind === 'normal') return normalCdf((x - a) / b)
  if (kind === 'uniform') return Math.max(0, Math.min(1, (x - a) / (b - a)))
  if (kind === 'exponential') return x < 0 ? 0 : -Math.expm1(-a * x)
  const end = Math.floor(x),
    max = kind === 'binomial' ? a : Math.min(10000, Math.ceil(a + 12 * Math.sqrt(a) + 20))
  let total = 0
  for (let k = 0; k <= Math.min(end, max); k++)
    total += kind === 'binomial' ? binomialMass(a, b, k) : poissonMass(a, k)
  return Math.max(0, Math.min(1, total))
}
export function distributionPlot(input: DistributionInput): DistributionPoint[] {
  validateDistribution(input)
  const { kind, a, b } = input
  if (kind === 'binomial') return Array.from({ length: a + 1 }, (_, x) => ({ x, y: binomialMass(a, b, x) }))
  if (kind === 'poisson') {
    const max = Math.min(1200, Math.ceil(a + 4 * Math.sqrt(a) + 5))
    return Array.from({ length: max + 1 }, (_, x) => ({ x, y: poissonMass(a, x) }))
  }
  const min = kind === 'normal' ? a - 4 * b : 0
  const max = kind === 'normal' ? a + 4 * b : kind === 'uniform' ? b : -Math.log(0.005) / a
  return Array.from({ length: 201 }, (_, i) => {
    const x = min + ((max - min) * i) / 200
    return { x, y: density(input, x) }
  })
}
export function intervalProbability(input: DistributionInput, lower: number, upper: number): number {
  validateDistribution(input)
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower > upper)
    throw new Error('Enter finite bounds with lower less than or equal to upper.')
  if (input.kind === 'binomial' || input.kind === 'poisson') {
    if (!Number.isInteger(lower) || !Number.isInteger(upper))
      throw new Error('Discrete bounds must be integers.')
    return cumulative(input, upper) - cumulative(input, lower - 1)
  }
  if (input.kind === 'normal') {
    return standardNormalIntervalProbability((lower - input.a) / input.b, (upper - input.a) / input.b)
  }
  return cumulative(input, upper) - cumulative(input, lower)
}
import { normalCdf, standardNormalIntervalProbability } from './probabilityMath'
