import { describe, expect, it } from 'vitest'
import { exportExperimentCsv, runExperiment, type ExperimentConfig } from './experiment'

const config: ExperimentConfig = {
  expression: 'x + u',
  parameter: 'x',
  start: 0,
  end: 2,
  points: 3,
  trials: 100,
  seed: 42,
}

describe('numerical experiment runner', () => {
  it('repeats the same experiment exactly for the same seed', async () => {
    expect(await runExperiment(config)).toEqual(await runExperiment(config))
  })

  it('uses the configured sweep and computes sample summaries', async () => {
    const results = await runExperiment({ ...config, expression: 'x', trials: 4 })
    expect(results.map((row) => row.parameter)).toEqual([0, 1, 2])
    expect(results.map((row) => row.mean)).toEqual([0, 1, 2])
    expect(results.every((row) => row.standardDeviation === 0 && row.valid === 4)).toBe(true)
  })

  it('changes random outcomes when the seed changes', async () => {
    const first = await runExperiment({ ...config, expression: 'u' })
    const second = await runExperiment({ ...config, expression: 'u', seed: 43 })
    expect(first).not.toEqual(second)
  })

  it('rejects unsupported sizes, reserved variables, and invalid expressions', async () => {
    await expect(runExperiment({ ...config, points: 0 })).rejects.toThrow('1 and 250')
    await expect(runExperiment({ ...config, parameter: 'u' })).rejects.toThrow('reserved')
    await expect(runExperiment({ ...config, expression: 'unknown + u' })).rejects.toThrow('undefined')
  })

  it('returns completed rows and any current partial row when cancelled', async () => {
    const aborter = new AbortController()
    const result = await runExperiment(
      { ...config, points: 5, trials: 5000 },
      {
        signal: aborter.signal,
        yieldEvery: 100,
        onProgress: (progress) => {
          if (progress.completed >= 100) aborter.abort()
        },
      },
    )
    expect(result.length).toBe(1)
    expect(result[0].valid).toBe(100)
  })

  it('yields after a small parameter batch so the UI can deliver cancellation', async () => {
    const aborter = new AbortController()
    const result = await runExperiment(
      { ...config, points: 1, trials: 5 },
      {
        signal: aborter.signal,
        onProgress: (progress) => {
          if (progress.completed === 5) setTimeout(() => aborter.abort(), 0)
        },
      },
    )
    expect(result).toHaveLength(1)
    expect(result[0].valid).toBe(5)
    expect(aborter.signal.aborted).toBe(true)
  })

  it('exports reproducibility inputs and result columns as CSV', () => {
    const csv = exportExperimentCsv({ ...config, expression: 'x + "u"' }, [
      { parameter: 0, mean: 0.5, standardDeviation: 0.2, minimum: 0, maximum: 1, valid: 100 },
    ])
    expect(csv).toContain('"expression","x + ""u"""')
    expect(csv).toContain('"trials_per_point","100"')
    expect(csv).toContain('"parameter_value","mean","standard_deviation","minimum","maximum","valid_trials"')
    expect(csv).toContain('0,0.5,0.2,0,1,100')
  })
})
