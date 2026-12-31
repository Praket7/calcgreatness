import { describe, expect, it } from 'vitest'
import { add, divide, evaluateInterval, interval, isolateRoots, multiply } from './interval'

describe('outward interval arithmetic', () => {
  it('rounds arithmetic bounds outwards and encloses scalar results', () => {
    const sum = add(interval(0.1, 0.1), interval(0.2, 0.2))
    expect(sum.lower).toBeLessThan(0.1 + 0.2)
    expect(sum.upper).toBeGreaterThan(0.1 + 0.2)
    expect(multiply(interval(-2, 3), interval(4, 5))).toEqual({
      lower: expect.any(Number),
      upper: expect.any(Number),
    })
    const product = multiply(interval(-2, 3), interval(4, 5))
    expect(product.lower).toBeLessThanOrEqual(-10)
    expect(product.upper).toBeGreaterThanOrEqual(15)
  })
  it('encloses powers, trig extrema, and supported functions', () => {
    expect(evaluateInterval('x^2', interval(-2, 3)).lower).toBe(0)
    expect(evaluateInterval('sin(x)', interval(0, Math.PI)).upper).toBe(1)
    const values = evaluateInterval('sqrt(abs(x)) + exp(0) + log(e)', interval(-4, 9))
    expect(values.lower).toBeLessThanOrEqual(2)
    expect(values.upper).toBeGreaterThanOrEqual(5)
  })
  it('rejects singular divisions, invalid domains, and unsupported expressions', () => {
    expect(() => divide(interval(1, 2), interval(-1, 1))).toThrow(/containing zero/)
    expect(() => evaluateInterval('log(x)', interval(-1, 2))).toThrow(/strictly above zero/)
    expect(() => evaluateInterval('tan(x)', interval(0, 1))).toThrow(/not supported/)
    expect(() => evaluateInterval('x^0.5', interval(1, 2))).toThrow(/integer constant/)
  })
})

describe('interval root isolation', () => {
  it('returns small possible-root enclosures and excludes root-free regions', () => {
    const result = isolateRoots('x^2 - 2', interval(0, 2), 1e-4)
    expect(result.complete).toBe(true)
    expect(result.intervals).toHaveLength(1)
    expect(result.intervals[0].lower).toBeLessThan(Math.sqrt(2))
    expect(result.intervals[0].upper).toBeGreaterThan(Math.sqrt(2))
    expect(result.intervals[0].upper - result.intervals[0].lower).toBeLessThanOrEqual(1e-4)
    expect(isolateRoots('x^2 + 1', interval(-2, 2), 1e-4).intervals).toEqual([])
  })
  it('keeps a repeated root candidate and reports budget exhaustion', () => {
    expect(isolateRoots('x^2', interval(-1, 1), 1e-3).intervals.length).toBeGreaterThan(0)
    const limited = isolateRoots('sin(x)', interval(-10, 10), 1e-9, 1)
    expect(limited.complete).toBe(false)
  })
})
