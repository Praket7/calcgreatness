import { describe, expect, it } from 'vitest'
import { solveNonlinearSystem } from './nonlinearSystem'

const config = (patch: Partial<Parameters<typeof solveNonlinearSystem>[0]> = {}) => ({
  variables: ['x', 'y'],
  equations: ['x^2 + y^2 = 5', 'x - y = 1'],
  initial: [1.8, 0.8],
  variableScales: [1, 1],
  residualScales: [1, 1],
  ...patch,
})

describe('solveNonlinearSystem', () => {
  it('solves coupled nonlinear equations and exposes their Jacobian', () => {
    const result = solveNonlinearSystem(config())
    expect(result.converged).toBe(true)
    expect(result.values[0]).toBeCloseTo(2, 6)
    expect(result.values[1]).toBeCloseTo(1, 6)
    expect(result.residuals.every((value) => Math.abs(value) < 1e-7)).toBe(true)
    expect(result.jacobian[0][0]).toBeCloseTo(4, 4)
    expect(result.jacobian[0][1]).toBeCloseTo(2, 4)
    expect(result.scaledJacobian[1][0]).toBeCloseTo(1, 6)
  })

  it('handles systems with more than two unknowns', () => {
    const result = solveNonlinearSystem({
      variables: ['x', 'y', 'z'],
      equations: ['x + y + z = 6', 'x - y = 0', 'y - z = 0'],
      initial: [0, 0, 0],
      variableScales: [1, 1, 1],
      residualScales: [1, 1, 1],
    })
    expect(result.converged).toBe(true)
    result.values.forEach((value) => expect(value).toBeCloseTo(2, 8))
    expect(result.jacobian).toHaveLength(3)
    expect(result.jacobian[0]).toHaveLength(3)
  })

  it('uses variable and residual scales in the solve and conditioning report', () => {
    const result = solveNonlinearSystem(
      config({
        equations: ['1000000*x + y = 2000001', 'x - y = 1'],
        initial: [1.2, 0.3],
        variableScales: [1, 1],
        residualScales: [1e6, 1],
      }),
    )
    expect(result.converged).toBe(true)
    expect(result.values[0]).toBeCloseTo(2, 5)
    expect(result.values[1]).toBeCloseTo(1, 5)
    expect(result.condition).toBeLessThan(10)
  })

  it('identifies an ill-conditioned reference system without hiding the result', () => {
    const result = solveNonlinearSystem(
      config({
        equations: ['x + y = 2', 'x + 1.00000001*y = 2.00000001'],
        initial: [0, 0],
      }),
    )
    expect(result.converged).toBe(true)
    expect(result.condition).toBeGreaterThan(1e8)
  })

  it('reports singular systems and invalid dimensions', () => {
    const result = solveNonlinearSystem(
      config({ equations: ['x + y = 2', '2*x + 2*y = 4'], initial: [0, 0] }),
    )
    expect(result.converged).toBe(false)
    expect(result.reason).toBe('singular-jacobian')
    expect(() => solveNonlinearSystem(config({ equations: ['x = 1'] }))).toThrow(/same number/)
  })

  it('rejects malformed scales and equation syntax', () => {
    expect(() => solveNonlinearSystem(config({ variableScales: [0, 1] }))).toThrow(/positive finite scale/)
    expect(() => solveNonlinearSystem(config({ equations: ['x + y', 'x - y = 1'] }))).toThrow(/equals sign/)
  })
})
