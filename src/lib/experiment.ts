import { compileExpression, numeric } from './math'

export interface ExperimentConfig {
  expression: string
  parameter: string
  start: number
  end: number
  points: number
  trials: number
  seed: number
}

export interface ExperimentPoint {
  parameter: number
  mean: number
  standardDeviation: number
  minimum: number
  maximum: number
  valid: number
}

export interface ExperimentProgress {
  completed: number
  total: number
  point: number
}

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

export function validateExperiment(config: ExperimentConfig): void {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(config.parameter) || ['u', 'pi', 'e', 'i'].includes(config.parameter))
    throw new Error('Use a parameter name such as x or rate. “u” is reserved for random samples.')
  if (!config.expression.trim()) throw new Error('Enter an expression to evaluate.')
  if (!Number.isFinite(config.start) || !Number.isFinite(config.end) || config.start === config.end)
    throw new Error('Enter two different finite parameter bounds.')
  if (!Number.isInteger(config.points) || config.points < 1 || config.points > 250)
    throw new Error('Choose between 1 and 250 parameter points.')
  if (!Number.isInteger(config.trials) || config.trials < 1 || config.trials > 100_000)
    throw new Error('Choose between 1 and 100,000 trials per point.')
  if (!Number.isInteger(config.seed) || config.seed < 0 || config.seed > 4_294_967_295)
    throw new Error('Seed must be an integer from 0 to 4,294,967,295.')
}

export async function runExperiment(
  config: ExperimentConfig,
  options: {
    signal?: AbortSignal
    onProgress?: (progress: ExperimentProgress) => void
    yieldEvery?: number
  } = {},
): Promise<ExperimentPoint[]> {
  validateExperiment(config)
  const evaluate = compileExpression(config.expression)
  const random = seededRandom(config.seed)
  const points: ExperimentPoint[] = []
  const total = config.points * config.trials
  const yieldEvery = Math.max(100, options.yieldEvery ?? 2000)
  let completed = 0
  for (let point = 0; point < config.points; point++) {
    const parameter =
      config.points === 1
        ? config.start
        : config.start + ((config.end - config.start) * point) / (config.points - 1)
    let count = 0,
      mean = 0,
      sumSquares = 0,
      minimum = Infinity,
      maximum = -Infinity
    for (let trial = 0; trial < config.trials; trial++) {
      if (options.signal?.aborted) break
      const value = numeric(evaluate({ [config.parameter]: parameter, u: random() }))
      if (Number.isFinite(value)) {
        count++
        const delta = value - mean
        mean += delta / count
        sumSquares += delta * (value - mean)
        minimum = Math.min(minimum, value)
        maximum = Math.max(maximum, value)
      }
      completed++
      if (completed % yieldEvery === 0) {
        options.onProgress?.({ completed, total, point })
        await new Promise<void>((resolve) => setTimeout(resolve, 0))
      }
    }
    if (count || !options.signal?.aborted)
      points.push({
        parameter,
        mean: count ? mean : NaN,
        standardDeviation: count ? Math.sqrt(sumSquares / count) : NaN,
        minimum: count ? minimum : NaN,
        maximum: count ? maximum : NaN,
        valid: count,
      })
    if (options.signal?.aborted) return points
    options.onProgress?.({ completed, total, point })
    // Yield at every parameter boundary so small runs also let the UI render
    // progress and process a Stop click. The per-trial yield above bounds the
    // latency for a single very large parameter batch.
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    if (options.signal?.aborted) return points
  }
  return points
}

export function exportExperimentCsv(config: ExperimentConfig, results: ExperimentPoint[]): string {
  const quote = (value: string) => `"${value.replaceAll('"', '""')}"`
  return [
    ['expression', config.expression],
    ['parameter', config.parameter],
    ['start', String(config.start)],
    ['end', String(config.end)],
    ['points', String(config.points)],
    ['trials_per_point', String(config.trials)],
    ['seed', String(config.seed)],
    [],
    ['parameter_value', 'mean', 'standard_deviation', 'minimum', 'maximum', 'valid_trials'],
    ...results.map((row) => [
      row.parameter,
      row.mean,
      row.standardDeviation,
      row.minimum,
      row.maximum,
      row.valid,
    ]),
  ]
    .map((row) => row.map((value) => (typeof value === 'number' ? String(value) : quote(value))).join(','))
    .join('\n')
}
