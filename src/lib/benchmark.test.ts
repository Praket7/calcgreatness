import { describe, expect, it } from 'vitest'
import { exportBenchmarkCsv, runBenchmark, validateBenchmarkConfig, type BenchmarkConfig } from './benchmark'

const config: BenchmarkConfig = { values: 10_000, repetitions: 2, seed: 17 }

describe('numerical benchmark', () => {
  it('validates bounded integer inputs and seed range', () => {
    expect(validateBenchmarkConfig(config)).toBeNull()
    expect(validateBenchmarkConfig({ ...config, values: 99 })).toMatch(/100 to 1,000,000/)
    expect(validateBenchmarkConfig({ ...config, values: 100.5 })).toMatch(/integer/)
    expect(validateBenchmarkConfig({ ...config, repetitions: 21 })).toMatch(/1 to 20/)
    expect(validateBenchmarkConfig({ ...config, seed: -1 })).toMatch(/Seed/)
    expect(validateBenchmarkConfig({ ...config, seed: Number.NaN })).toMatch(/Seed/)
  })

  it('reproduces results for the same workload and algorithm selection', async () => {
    const algorithms = ['naive', 'kahan', 'neumaier'] as const
    const first = await runBenchmark(config, [...algorithms], {
      now: (() => {
        let tick = 0
        return () => tick++
      })(),
    })
    const second = await runBenchmark(config, [...algorithms], {
      now: (() => {
        let tick = 0
        return () => tick++
      })(),
    })
    expect(first).toEqual(second)
    expect(first.map((row) => row.algorithm)).toEqual([...algorithms])
    expect(first[1].absoluteError).toBeLessThanOrEqual(first[0].absoluteError)
    expect(first[2].absoluteError).toBeLessThanOrEqual(first[0].absoluteError)
  })

  it('reports progress and exports the selected run metadata', async () => {
    const progress: number[] = []
    const result = await runBenchmark({ ...config, repetitions: 2 }, ['kahan'], {
      onProgress: (item) => progress.push(item.completed),
      now: (() => {
        let tick = 0
        return () => tick++
      })(),
    })
    expect(progress).toEqual([1, 2])
    expect(exportBenchmarkCsv(config, result)).toContain('kahan,10000,2,17')
  })

  it('supports cooperative cancellation and rejects empty algorithm sets', async () => {
    const controller = new AbortController()
    await expect(
      runBenchmark(config, ['naive'], { signal: controller.signal, onProgress: () => controller.abort() }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    await expect(runBenchmark(config, [])).rejects.toThrow(/Select at least one/)
  })

  it('checks cancellation during a large algorithm pass', async () => {
    const controller = new AbortController()
    setTimeout(() => controller.abort(), 0)
    await expect(
      runBenchmark({ values: 1_000_000, repetitions: 1, seed: 1 }, ['naive'], { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' })
  })
})
