import { describe, expect, it } from 'vitest'
import { evaluateCalculus } from './calculus'

describe('multivariable calculus', () => {
  it('estimates a gradient and tangent plane at the chosen point', () => {
    const result = evaluateCalculus('x^2 + 3*y', { x: 2, y: 4 }, { x: 1, y: 0 })
    expect(result.value).toBeCloseTo(16)
    expect(result.gradient.x).toBeCloseTo(4, 5)
    expect(result.gradient.y).toBeCloseTo(3, 5)
    expect(result.tangent(3, 5)).toBeCloseTo(23, 5)
  })
  it('normalizes direction and independently checks the directional derivative', () => {
    const result = evaluateCalculus('x^2 + y^2', { x: 1, y: 2 }, { x: 3, y: 4 })
    expect(result.direction).toEqual({ x: 0.6, y: 0.8 })
    expect(result.directionalDerivative).toBeCloseTo(4.4, 5)
    expect(result.check).toBeCloseTo(result.directionalDerivative, 5)
  })
  it('rejects zero directions, invalid steps, and points outside the real domain', () => {
    expect(() => evaluateCalculus('x+y', { x: 0, y: 0 }, { x: 0, y: 0 })).toThrow(/cannot be zero/)
    expect(() => evaluateCalculus('x+y', { x: 0, y: 0 }, { x: 1, y: 0 }, 0)).toThrow(/positive step/)
    expect(() => evaluateCalculus('sqrt(x)', { x: 0, y: 0 }, { x: 1, y: 0 })).toThrow(
      /undefined near this point/,
    )
  })
})
