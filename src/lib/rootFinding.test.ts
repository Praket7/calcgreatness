import { describe, expect, it } from 'vitest'
import { findRoot } from './rootFinding'

describe('root finding methods', () => {
  it('bisects a bracket and records shrinking intervals', () => {
    const result = findRoot({
      expression: 'x^2-2',
      method: 'bisection',
      lower: 1,
      upper: 2,
      tolerance: 1e-8,
      maxIterations: 60,
    })
    expect(result.root).toBeCloseTo(Math.sqrt(2), 7)
    expect(result.converged).toBe(true)
    expect(result.steps.at(-1)!.right! - result.steps.at(-1)!.left!).toBeLessThan(1e-7)
  })
  it('uses Newton updates', () => {
    const result = findRoot({
      expression: 'x^2-2',
      method: 'newton',
      initial: 1,
      tolerance: 1e-10,
      maxIterations: 20,
    })
    expect(result.root).toBeCloseTo(Math.sqrt(2), 9)
    expect(result.steps.length).toBeGreaterThan(1)
  })
  it('uses secant updates', () => {
    const result = findRoot({
      expression: 'cos(x)-x',
      method: 'secant',
      initial: 0,
      second: 1,
      tolerance: 1e-10,
      maxIterations: 30,
    })
    expect(result.root).toBeCloseTo(0.739085, 6)
  })
  it('rejects unbracketed bisection and flat Newton starts', () => {
    expect(() =>
      findRoot({
        expression: 'x^2+1',
        method: 'bisection',
        lower: -1,
        upper: 1,
        tolerance: 1e-6,
        maxIterations: 20,
      }),
    ).toThrow(/opposite signs/)
    expect(() =>
      findRoot({ expression: 'x^2+1', method: 'newton', initial: 0, tolerance: 1e-6, maxIterations: 20 }),
    ).toThrow(/Derivative is too small/)
  })
})
