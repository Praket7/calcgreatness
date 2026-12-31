import { describe, expect, it } from 'vitest'
import { expandTaylor } from './series'

describe('Taylor expansions', () => {
  it('matches the known exponential series through order four', () => {
    const result = expandTaylor('exp(x)', 0, 4, 0.5)
    expect(result.terms.map((term) => term.coefficient)).toEqual([1, 1, 0.5, 1 / 6, 1 / 24])
    expect(result.comparisons.at(-1)?.approximation).toBeCloseTo(1.6484375)
    expect(result.originalValue).toBeCloseTo(Math.exp(0.5))
  })

  it('expands around a nonzero center and preserves zero coefficients', () => {
    const result = expandTaylor('x^2 + 3*x + 2', 2, 4, 3)
    expect(result.terms.map((term) => term.coefficient)).toEqual([12, 7, 1, 0, 0])
    expect(result.comparisons.at(-1)?.absoluteError).toBeCloseTo(0)
  })

  it('matches sine and logarithm coefficients', () => {
    expect(expandTaylor('sin(x)', 0, 5, 0.25).terms.map((term) => term.coefficient)).toEqual([
      0,
      1,
      0,
      -1 / 6,
      0,
      1 / 120,
    ])
    expect(expandTaylor('log(x)', 1, 3, 1.2).terms.map((term) => term.coefficient)).toEqual([
      0,
      1,
      -0.5,
      1 / 3,
    ])
  })

  it('rejects invalid ranges, non-finite values and unsupported symbols or functions', () => {
    expect(() => expandTaylor('sin(x)', 0, 13, 1)).toThrow(/whole number/)
    expect(() => expandTaylor('x + y', 0, 2, 1)).toThrow(/undefined/)
    expect(() => expandTaylor('abs(x)', 0, 2, 1)).toThrow(/supported series subset/)
    expect(() => expandTaylor('x!', 0, 2, 1)).toThrow(/supported series subset/)
    expect(() => expandTaylor('log(x)', 0, 3, 1)).toThrow(/not finite at the expansion center/)
    expect(() => expandTaylor('x', 0, 1, Infinity)).toThrow(/finite numbers/)
  })
})
