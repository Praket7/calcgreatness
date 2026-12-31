import { describe, expect, it } from 'vitest'
import { inverseStandardNormal, runCopula, validateCorrelationMatrix, type CopulaConfig } from './copula'

const config: CopulaConfig = {
  correlation: [
    [1, 0.7],
    [0.7, 1],
  ],
  marginals: [
    { kind: 'normal', mean: 2, sd: 3 },
    { kind: 'uniform', min: -1, max: 4 },
  ],
  samples: 12_000,
  seed: 42,
}

describe('Gaussian copula sampling', () => {
  it('validates symmetry, unit diagonal, range, and positive definiteness', () => {
    expect(() =>
      validateCorrelationMatrix([
        [1, 0.2],
        [0.1, 1],
      ]),
    ).toThrow(/symmetric/)
    expect(() =>
      validateCorrelationMatrix([
        [0.9, 0],
        [0, 1],
      ]),
    ).toThrow(/diagonal/)
    expect(() =>
      validateCorrelationMatrix([
        [1, 1.1],
        [1.1, 1],
      ]),
    ).toThrow(/between/)
    expect(() =>
      validateCorrelationMatrix([
        [1, 1],
        [1, 1],
      ]),
    ).toThrow(/positive definite/)
    const factor = validateCorrelationMatrix([
      [1, 0.7],
      [0.7, 1],
    ])
    expect(factor[1][0]).toBeCloseTo(0.7)
    expect(factor[1][1]).toBeCloseTo(Math.sqrt(1 - 0.7 ** 2))
  })

  it('repeats exactly for a seed and changes when the seed changes', () => {
    const first = runCopula(config)
    expect(runCopula(config)).toEqual(first)
    expect(runCopula({ ...config, seed: 43 }).values[0]).not.toEqual(first.values[0])
  })

  it('maps the Gaussian dependence through requested marginals', () => {
    const result = runCopula(config)
    expect(result.means[0]).toBeCloseTo(2, 1)
    expect(result.means[1]).toBeCloseTo(1.5, 1)
    expect(result.values.flatMap((row) => row[1]).every((value) => value >= -1 && value <= 4)).toBe(true)
    expect(result.empiricalCorrelation[0][1]).toBeGreaterThan(0.6)
    expect(result.empiricalCorrelation[0][1]).toBeLessThan(0.8)
  })

  it('validates sample counts, seeds, and marginal parameters', () => {
    expect(() => runCopula({ ...config, samples: 99 })).toThrow(/Samples/)
    expect(() => runCopula({ ...config, seed: -1 })).toThrow(/Seed/)
    expect(() =>
      runCopula({ ...config, marginals: [{ kind: 'normal', mean: 0, sd: 0 }, config.marginals[1]] }),
    ).toThrow(/Variable 1/)
  })

  it('evaluates standard normal quantiles including symmetric tails', () => {
    expect(inverseStandardNormal(0.5)).toBeCloseTo(0, 10)
    expect(inverseStandardNormal(0.975)).toBeCloseTo(1.9599639845, 7)
    expect(inverseStandardNormal(0.025)).toBeCloseTo(-1.9599639845, 7)
    expect(() => inverseStandardNormal(0)).toThrow(/strictly between/)
  })
})
