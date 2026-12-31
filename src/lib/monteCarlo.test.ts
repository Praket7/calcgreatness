import { describe, expect, it } from 'vitest'
import { runMonteCarlo, validateMonteCarlo, type MonteCarloConfig } from './monteCarlo'

const base: MonteCarloConfig = {
  estimator: 'mean',
  expression: 'x',
  lower: 0,
  upper: 1,
  samples: 10_000,
  seed: 42,
}

describe('reproducible Monte Carlo estimators', () => {
  it('repeats exactly for a fixed seed and yields a useful convergence trace', () => {
    const first = runMonteCarlo(base),
      second = runMonteCarlo(base)
    expect(first).toEqual(second)
    expect(first.estimate).toBeCloseTo(0.5, 2)
    expect(first.interval[0]).toBeLessThan(0.5)
    expect(first.interval[1]).toBeGreaterThan(0.5)
    expect(first.points.length).toBeGreaterThan(2)
    expect(first.points.at(-1)?.samples).toBe(base.samples)
  })

  it('estimates the integral of x over [0, 1]', () => {
    const result = runMonteCarlo({ ...base, estimator: 'integral', expression: 'x' })
    expect(result.estimate).toBeCloseTo(0.5, 2)
    expect(runMonteCarlo({ ...base, estimator: 'integral', expression: 'x', upper: 2 }).estimate).toBeCloseTo(
      2,
      1,
    )
  })

  it('changes the sample sequence when the seed changes', () => {
    expect(runMonteCarlo(base).estimate).not.toBe(runMonteCarlo({ ...base, seed: 43 }).estimate)
  })

  it('estimates pi using hit-or-miss sampling', () => {
    const result = runMonteCarlo({ ...base, estimator: 'pi', samples: 100_000 })
    expect(result.estimate).toBeCloseTo(Math.PI, 1)
  })

  it('rejects invalid bounds, sample counts, seeds, and non-finite expression results', () => {
    expect(() => validateMonteCarlo({ ...base, lower: 1, upper: 1 })).toThrow(/lower less than upper/)
    expect(() => validateMonteCarlo({ ...base, samples: 99 })).toThrow(/100 and 1,000,000/)
    expect(() => validateMonteCarlo({ ...base, seed: -1 })).toThrow(/Seed must be an integer/)
    expect(() => runMonteCarlo({ ...base, expression: '1 / (x - x)' })).toThrow(/non-finite value/)
  })
})
