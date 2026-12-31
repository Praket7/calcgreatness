import { describe, expect, it } from 'vitest'
import {
  cumulative,
  density,
  distributionPlot,
  intervalProbability,
  validateDistribution,
} from './distributions'

describe('distribution parameters', () => {
  it('rejects invalid scales, bounds, and discrete parameters', () => {
    expect(() => validateDistribution({ kind: 'normal', a: 0, b: 0 })).toThrow('standard deviation')
    expect(() => validateDistribution({ kind: 'normal', a: Number.NaN, b: 1 })).toThrow('finite')
    expect(() => validateDistribution({ kind: 'uniform', a: 2, b: 2 })).toThrow('plottable interval')
    expect(() => validateDistribution({ kind: 'binomial', a: 2.5, b: 0.5 })).toThrow('integer')
    expect(() => validateDistribution({ kind: 'poisson', a: 0, b: 0 })).toThrow('greater than 0')
    expect(() => validateDistribution({ kind: 'normal', a: 0, b: 1e-310 })).toThrow('plotted')
  })
})

describe('density, mass, and cumulative probability', () => {
  it('evaluates the normal and exponential distributions', () => {
    expect(density({ kind: 'normal', a: 0, b: 1 }, 0)).toBeCloseTo(1 / Math.sqrt(2 * Math.PI), 8)
    expect(cumulative({ kind: 'normal', a: 0, b: 1 }, 0)).toBeCloseTo(0.5, 6)
    expect(cumulative({ kind: 'exponential', a: 2, b: 0 }, 1)).toBeCloseTo(1 - Math.exp(-2), 8)
  })

  it('preserves representable normal probabilities in the tails', () => {
    const normal = { kind: 'normal' as const, a: 0, b: 1 }
    expect(cumulative(normal, -8)).toBeGreaterThan(0)
    expect(1 - cumulative(normal, 8)).toBeGreaterThan(0)
    expect(intervalProbability(normal, 8, 8.1) / 3.4730011818738e-16).toBeCloseTo(1, 6)
  })

  it('normalizes binomial and Poisson masses over their plotted support', () => {
    const binomial = distributionPlot({ kind: 'binomial', a: 12, b: 0.3 })
    expect(binomial.reduce((sum, point) => sum + point.y, 0)).toBeCloseTo(1, 12)
    expect(density({ kind: 'poisson', a: 4, b: 0 }, 0)).toBeCloseTo(Math.exp(-4), 12)
    expect(cumulative({ kind: 'poisson', a: 4, b: 0 }, 100)).toBeCloseTo(1, 12)
  })

  it('uses inclusive integer endpoints for discrete intervals', () => {
    const input = { kind: 'binomial' as const, a: 2, b: 0.5 }
    expect(intervalProbability(input, 1, 1)).toBeCloseTo(0.5)
    expect(intervalProbability(input, 0, 2)).toBeCloseTo(1)
    expect(() => intervalProbability(input, 0.5, 1)).toThrow('integers')
    expect(() => intervalProbability(input, 2, 1)).toThrow('lower less than or equal')
  })

  it('calculates continuous interval probability from cumulative values', () => {
    expect(intervalProbability({ kind: 'uniform', a: 0, b: 4 }, 1, 3)).toBeCloseTo(0.5)
  })
})
