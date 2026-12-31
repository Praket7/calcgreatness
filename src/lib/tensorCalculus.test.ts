import { describe, expect, it } from 'vitest'
import { evaluateDerivativeTensor } from './tensorCalculus'

describe('tensor derivative explorer', () => {
  it('computes a rectangular Jacobian and output Hessians', () => {
    const result = evaluateDerivativeTensor(['x^2 + y', 'x*y'], ['x', 'y'], [2, 3])
    expect(result.values).toEqual([7, 6])
    expect(result.jacobian[0][0]).toBeCloseTo(4, 5)
    expect(result.jacobian[0][1]).toBeCloseTo(1, 5)
    expect(result.jacobian[1][0]).toBeCloseTo(3, 5)
    expect(result.jacobian[1][1]).toBeCloseTo(2, 5)
    expect(result.hessians[0][0][0]).toBeCloseTo(2, 4)
    expect(result.hessians[0][0][1]).toBeCloseTo(0, 4)
    expect(result.hessians[1][0][1]).toBeCloseTo(1, 4)
  })
  it('checks dimensions, names, and finite numeric inputs', () => {
    expect(() => evaluateDerivativeTensor(['x'], ['x', 'y'], [1])).toThrow(/Point dimension/)
    expect(() => evaluateDerivativeTensor(['x'], ['x', 'x'], [1, 2])).toThrow(/unique/)
    expect(() => evaluateDerivativeTensor(['pi'], ['pi'], [1])).toThrow(/built-in/)
    expect(() => evaluateDerivativeTensor(['x'], ['x'], [1], 0)).toThrow(/step/)
    expect(() => evaluateDerivativeTensor(['y'], ['x'], [1])).toThrow(/undefined/)
  })
  it('reports finite difference sensitivity for smooth functions', () => {
    const result = evaluateDerivativeTensor(['sin(x) + y^3'], ['x', 'y'], [0.4, 1.2])
    expect(result.jacobianCheck).toBeLessThan(1e-5)
    expect(result.hessianCheck).toBeLessThan(1e-3)
  })
})
