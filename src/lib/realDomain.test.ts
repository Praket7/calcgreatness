import { describe, expect, it } from 'vitest'
import { analyzeRealDomain } from './realDomain'

describe('real function domain analysis', () => {
  it('finds a removable rational hole and keeps its algebraic graph value undefined', () => {
    const result = analyzeRealDomain('(x^2-1)/(x-1)')
    expect(result.excludedPoints).toEqual([1])
    expect(result.intervals).toEqual(['(-∞, 1)', '(1, ∞)'])
    expect(result.evaluate(0)).toBeCloseTo(1)
    expect(result.evaluate(1)).toBeNull()
  })

  it('returns closed square-root boundaries and open logarithm boundaries', () => {
    expect(analyzeRealDomain('sqrt(x+2)').intervals).toEqual(['[-2, ∞)'])
    expect(analyzeRealDomain('ln(x^2-4)').intervals).toEqual(['(-∞, -2)', '(2, ∞)'])
  })

  it('intersects independent restrictions and evaluates points against all of them', () => {
    const result = analyzeRealDomain('sqrt(x+1)/(x-2)')
    expect(result.excludedPoints).toEqual([2])
    expect(result.intervals).toEqual(['[-1, 2)', '(2, ∞)'])
    expect(result.evaluate(-1)).toBeCloseTo(0)
    expect(result.evaluate(0)).toBeCloseTo(-0.5)
    expect(result.evaluate(2)).toBeNull()
  })

  it('handles quadratic nonzero restrictions and unrestricted functions', () => {
    expect(analyzeRealDomain('1/(x^2-1)').intervals).toEqual(['(-∞, -1)', '(-1, 1)', '(1, ∞)'])
    expect(analyzeRealDomain('x^-2').intervals).toEqual(['(-∞, 0)', '(0, ∞)'])
    expect(analyzeRealDomain('sin(x)+x^2').intervals).toEqual(['(-∞, ∞)'])
    expect(analyzeRealDomain('asin(x)').intervals).toEqual(['[-1, 1]'])
    expect(analyzeRealDomain('ln(-x^2-1)').intervals).toEqual([])
  })

  it('rejects unsupported symbols, fractional powers, and non-quadratic restriction boundaries', () => {
    expect(() => analyzeRealDomain('sqrt(secret)')).toThrow(/Unknown symbol/)
    expect(() => analyzeRealDomain('x^0.5')).toThrow(/integer constants/)
    expect(() => analyzeRealDomain('sqrt(x^3)')).toThrow(/degree at most 2/)
    expect(() => analyzeRealDomain('')).toThrow(/1 to 180/)
  })
})
