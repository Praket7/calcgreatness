import { describe, expect, it } from 'vitest'
import { optimizeBounded } from './optimization'

describe('bounded optimization', () => {
  it('finds a minimum and records a narrowing interval at every iteration', () => {
    const result = optimizeBounded('(x - 2)^2 + 3', -5, 8, { tolerance: 1e-7 })
    expect(result.converged).toBe(true)
    expect(result.x).toBeCloseTo(2, 5)
    expect(result.value).toBeCloseTo(3, 7)
    expect(result.iterations.length).toBeGreaterThan(5)
    expect(result.iterations.at(-1)?.width).toBeLessThanOrEqual(1e-7)
    expect(
      result.iterations.every((step, index, all) => index === 0 || step.width < all[index - 1].width),
    ).toBe(true)
  })

  it('finds a maximum and reports an iteration limit honestly', () => {
    const result = optimizeBounded('-(x + 1)^2 + 4', -6, 4, { direction: 'maximize', maxIterations: 2 })
    expect(result.x).toBeCloseTo(-1, 0)
    expect(result.value).toBeGreaterThan(0)
    expect(result.converged).toBe(false)
    expect(result.reason).toBe('iteration-limit')
    expect(result.iterations).toHaveLength(2)
  })

  it('rejects invalid bounds, controls, and undefined objective samples', () => {
    expect(() => optimizeBounded('x^2', 2, 2)).toThrow(/finite bounds/)
    expect(() => optimizeBounded('x^2', -1, 1, { tolerance: 0 })).toThrow(/positive tolerance/)
    expect(() => optimizeBounded('x^2', -1, 1, { maxIterations: 1.5 })).toThrow(/integer/)
    expect(() => optimizeBounded('sqrt(x)', -1, 0)).toThrow(/undefined near/)
  })

  it('intersects inequalities with the search interval and reports checked feasibility', () => {
    const result = optimizeBounded('(x - 4)^2', -5, 8, {
      constraints: ['x >= -1', 'x <= 3'],
      tolerance: 1e-7,
    })
    expect(result.x).toBeCloseTo(3, 5)
    expect(result.feasibleInterval).toEqual([-1, 3])
    expect(result.constraints).toHaveLength(2)
    expect(result.constraints.every((check) => check.satisfied)).toBe(true)
    expect(result.converged).toBe(true)
  })

  it('supports reversed relations and a single feasible equality point', () => {
    const bounded = optimizeBounded('(x - 1)^2', -3, 5, { constraints: ['-2 <= x', '4 >= x'] })
    expect(bounded.feasibleInterval).toEqual([-2, 4])
    const point = optimizeBounded('x^2 + 2', -5, 5, { constraints: ['2 = x'] })
    expect(point).toMatchObject({ x: 2, value: 6, converged: true, reason: 'feasible-point', iterations: [] })
    expect(point.constraints[0].satisfied).toBe(true)
  })

  it('rejects infeasible and unsupported constraints explicitly', () => {
    expect(() => optimizeBounded('x^2', -2, 2, { constraints: ['x <= -1', 'x >= 1'] })).toThrow(
      /no feasible point/,
    )
    expect(() => optimizeBounded('x^2', -2, 2, { constraints: ['x^2 <= 1'] })).toThrow(
      /compare x with a finite constant/,
    )
    expect(() => optimizeBounded('x^2', -2, 2, { constraints: ['x <= y'] })).toThrow(/finite constant/)
  })

  it('records a nonconverged diagnostic when the feasible interval misses tolerance', () => {
    const result = optimizeBounded('x^2', -2, 2, {
      constraints: ['x >= 0'],
      tolerance: 1e-12,
      maxIterations: 1,
    })
    expect(result.converged).toBe(false)
    expect(result.reason).toBe('iteration-limit')
    expect(result.finalWidth).toBeGreaterThan(1e-12)
    expect(result.constraints.every((check) => check.satisfied)).toBe(true)
  })
})
