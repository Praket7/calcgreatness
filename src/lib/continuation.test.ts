import { describe, expect, it } from 'vitest'
import { continueRoot } from './continuation'

const base = {
  expression: 'x^2 - a',
  parameter: 'a',
  startParameter: 1,
  endParameter: 4,
  initialX: 1,
  tolerance: 1e-8,
  initialStep: 0.12,
  maxSteps: 120,
}

describe('parameter continuation', () => {
  it('tracks the selected positive root to the target parameter with small residuals', () => {
    const result = continueRoot(base)
    expect(result.reachedTarget).toBe(true)
    expect(result.points.at(-1)?.parameter).toBe(4)
    expect(result.points.at(-1)?.x).toBeCloseTo(2, 7)
    expect(Math.max(...result.points.map((point) => point.residual))).toBeLessThan(1e-7)
    expect(result.points.length).toBeGreaterThan(5)
  })

  it('keeps the negative branch selected by the starting root', () => {
    const result = continueRoot({ ...base, initialX: -1 })
    expect(result.reachedTarget).toBe(true)
    expect(result.points.at(-1)?.x).toBeCloseTo(-2, 7)
    expect(result.points.every((point) => point.x < 0)).toBe(true)
  })

  it('tracks through a parameter fold and reports an unreachable target', () => {
    const result = continueRoot({
      ...base,
      expression: 'x^2 + a',
      startParameter: -1,
      endParameter: 1,
      maxSteps: 100,
    })
    expect(result.reachedTarget).toBe(false)
    expect(Math.min(...result.points.map((point) => Math.abs(point.parameter)))).toBeLessThan(0.1)
    expect(result.points.at(-1)!.parameter).toBeLessThan(0)
    expect(result.points.at(-1)!.x).toBeLessThan(0)
  })

  it('validates parameter names, range, and step budget', () => {
    expect(() => continueRoot({ ...base, parameter: 'x' })).toThrow(/x is reserved/)
    expect(() => continueRoot({ ...base, startParameter: 1, endParameter: 1 })).toThrow(/must differ/)
    expect(() => continueRoot({ ...base, maxSteps: 1001 })).toThrow(/1,000/)
  })
})
