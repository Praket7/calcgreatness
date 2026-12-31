export const BENCHMARK_LIMITS = {
  minValues: 100,
  maxValues: 1_000_000,
  minRepetitions: 1,
  maxRepetitions: 20,
} as const

export type SummationAlgorithm = 'naive' | 'kahan' | 'neumaier'
export type BenchmarkConfig = { values: number; repetitions: number; seed: number }
export type BenchmarkProgress = { completed: number; total: number; algorithm: SummationAlgorithm }
export type BenchmarkResult = {
  algorithm: SummationAlgorithm
  medianMs: number
  minimumMs: number
  maximumMs: number
  result: number
  absoluteError: number
}

export const BENCHMARK_ALGORITHMS: { id: SummationAlgorithm; name: string; description: string }[] = [
  { id: 'naive', name: 'Naive sum', description: 'Adds each value directly.' },
  { id: 'kahan', name: 'Kahan compensated', description: 'Tracks rounding lost during addition.' },
  {
    id: 'neumaier',
    name: 'Neumaier compensated',
    description: 'Compensates for either operand being larger.',
  },
]

export function validateBenchmarkConfig(config: BenchmarkConfig): string | null {
  if (
    !Number.isSafeInteger(config.values) ||
    config.values < BENCHMARK_LIMITS.minValues ||
    config.values > BENCHMARK_LIMITS.maxValues
  ) {
    return `Values must be an integer from ${BENCHMARK_LIMITS.minValues.toLocaleString()} to ${BENCHMARK_LIMITS.maxValues.toLocaleString()}.`
  }
  if (
    !Number.isSafeInteger(config.repetitions) ||
    config.repetitions < BENCHMARK_LIMITS.minRepetitions ||
    config.repetitions > BENCHMARK_LIMITS.maxRepetitions
  ) {
    return `Repetitions must be an integer from ${BENCHMARK_LIMITS.minRepetitions} to ${BENCHMARK_LIMITS.maxRepetitions}.`
  }
  if (!Number.isSafeInteger(config.seed) || config.seed < 0 || config.seed > 0xffff_ffff)
    return 'Seed must be an integer from 0 to 4,294,967,295.'
  return null
}

function createWorkload(config: BenchmarkConfig): { values: Float64Array; reference: number } {
  const values = new Float64Array(config.values)
  let state = config.seed >>> 0
  let reference = 0
  for (let index = 0; index < values.length; index++) {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    const small = (state % 2_001) - 1_000
    const large = index % 4 === 0 ? 1_000_000_000 : index % 4 === 2 ? -1_000_000_000 : 0
    values[index] = large + small
    reference += large + small
  }
  return { values, reference }
}

async function sumRange(
  values: Float64Array,
  algorithm: SummationAlgorithm,
  checkAbort: () => void,
  now: () => number,
): Promise<{ result: number; elapsed: number }> {
  let sum = 0
  let correction = 0
  let elapsed = 0
  const chunkSize = 16_384
  for (let start = 0; start < values.length; start += chunkSize) {
    checkAbort()
    const end = Math.min(values.length, start + chunkSize)
    const began = now()
    for (let index = start; index < end; index++) {
      const value = values[index]
      if (algorithm === 'naive') sum += value
      else if (algorithm === 'kahan') {
        const adjusted = value - correction
        const next = sum + adjusted
        correction = next - sum - adjusted
        sum = next
      } else {
        const next = sum + value
        correction += Math.abs(sum) >= Math.abs(value) ? sum - next + value : value - next + sum
        sum = next
      }
    }
    elapsed += now() - began
    if (end < values.length) await yieldToBrowser()
  }
  return { result: algorithm === 'neumaier' ? sum + correction : sum, elapsed }
}

const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

export async function runBenchmark(
  config: BenchmarkConfig,
  algorithms: SummationAlgorithm[],
  options: {
    signal?: AbortSignal
    onProgress?: (progress: BenchmarkProgress) => void
    now?: () => number
  } = {},
): Promise<BenchmarkResult[]> {
  const issue = validateBenchmarkConfig(config)
  if (issue) throw new Error(issue)
  const selected = BENCHMARK_ALGORITHMS.map((item) => item.id).filter((id) => algorithms.includes(id))
  if (selected.length === 0) throw new Error('Select at least one summation algorithm.')
  const checkAbort = () => {
    if (options.signal?.aborted) throw new DOMException('Benchmark cancelled.', 'AbortError')
  }
  const { values, reference } = createWorkload(config)
  const now = options.now ?? (() => performance.now())
  const total = selected.length * config.repetitions
  const results: BenchmarkResult[] = []
  let completed = 0
  for (const algorithm of selected) {
    const durations: number[] = []
    let result = 0
    for (let repetition = 0; repetition < config.repetitions; repetition++) {
      checkAbort()
      const measured = await sumRange(values, algorithm, checkAbort, now)
      result = measured.result
      durations.push(measured.elapsed)
      completed++
      options.onProgress?.({ completed, total, algorithm })
      await yieldToBrowser()
    }
    const sorted = [...durations].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    const medianMs = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
    results.push({
      algorithm,
      medianMs,
      minimumMs: sorted[0],
      maximumMs: sorted.at(-1)!,
      result,
      absoluteError: Math.abs(result - reference),
    })
  }
  checkAbort()
  return results
}

export function exportBenchmarkCsv(config: BenchmarkConfig, results: BenchmarkResult[]): string {
  const lines = ['algorithm,values,repetitions,seed,median_ms,min_ms,max_ms,result,absolute_error']
  for (const row of results)
    lines.push(
      [
        row.algorithm,
        config.values,
        config.repetitions,
        config.seed,
        row.medianMs,
        row.minimumMs,
        row.maximumMs,
        row.result,
        row.absoluteError,
      ].join(','),
    )
  return lines.join('\n')
}
