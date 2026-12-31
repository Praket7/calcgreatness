import { compileExpression, numeric } from './math'

export type MonteCarloConfig = {
  estimator: 'pi' | 'integral' | 'mean'
  expression: string
  lower: number
  upper: number
  samples: number
  seed: number
}

export type MonteCarloPoint = { samples: number; estimate: number; lower: number; upper: number }
export type MonteCarloResult = {
  estimate: number
  standardError: number
  interval: [number, number]
  points: MonteCarloPoint[]
  validSamples: number
}

export function validateMonteCarlo(config: MonteCarloConfig): void {
  if (config.estimator !== 'pi' && config.estimator !== 'integral' && config.estimator !== 'mean')
    throw new Error('Choose a supported estimator.')
  if (!Number.isFinite(config.lower) || !Number.isFinite(config.upper) || config.lower >= config.upper)
    throw new Error('Set finite bounds with lower less than upper.')
  if (!Number.isInteger(config.samples) || config.samples < 100 || config.samples > 1_000_000)
    throw new Error('Choose between 100 and 1,000,000 samples.')
  if (!Number.isInteger(config.seed) || config.seed < 0 || config.seed > 4_294_967_295)
    throw new Error('Seed must be an integer from 0 to 4,294,967,295.')
  if (config.estimator !== 'pi' && !config.expression.trim()) throw new Error('Enter a function of x.')
}

function randomFromSeed(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}

export function runMonteCarlo(config: MonteCarloConfig): MonteCarloResult {
  validateMonteCarlo(config)
  const evaluate = config.estimator === 'pi' ? null : compileExpression(config.expression)
  const random = randomFromSeed(config.seed)
  const width = config.upper - config.lower
  let mean = 0,
    sumSquares = 0
  const points: MonteCarloPoint[] = []
  const stride = Math.max(1, Math.ceil(config.samples / 80))
  for (let i = 0; i < config.samples; i++) {
    let value: number
    if (config.estimator === 'pi') {
      const x = random() * 2 - 1,
        y = random() * 2 - 1
      value = (x * x + y * y <= 1 ? 1 : 0) * 4
    } else {
      const x = config.lower + random() * width
      value = numeric(evaluate!({ x })) * (config.estimator === 'integral' ? width : 1)
    }
    if (!Number.isFinite(value))
      throw new Error(
        `The expression returned a non-finite value at sample ${i + 1}. Check its domain and bounds.`,
      )
    const count = i + 1,
      delta = value - mean
    mean += delta / count
    sumSquares += delta * (value - mean)
    if (count >= 2 && (count % stride === 0 || count === config.samples)) {
      const standardError = Math.sqrt(sumSquares / (count - 1) / count)
      points.push({
        samples: count,
        estimate: mean,
        lower: mean - 1.96 * standardError,
        upper: mean + 1.96 * standardError,
      })
    }
  }
  const standardError = Math.sqrt(sumSquares / (config.samples - 1) / config.samples)
  const interval: [number, number] = [mean - 1.96 * standardError, mean + 1.96 * standardError]
  return { estimate: mean, standardError, interval, points, validSamples: config.samples }
}
