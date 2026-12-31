import { describe, expect, it } from 'vitest'
import { solveIVP } from './ode'
import { solveConstantCoefficientODE } from './symbolicOde'

describe('solveIVP', () => {
  it('approximates exponential growth with fourth-order accuracy', () => {
    const result = solveIVP({ expression: 'y', t0: 0, y0: 1, tEnd: 1, steps: 20 })
    expect(result).toHaveLength(21)
    expect(result[0]).toEqual({ t: 0, y: 1 })
    expect(result.at(-1)?.t).toBe(1)
    expect(result.at(-1)?.y).toBeCloseTo(Math.E, 6)
  })

  it('handles backward intervals and non-autonomous derivatives', () => {
    const result = solveIVP({ expression: 't', t0: 1, y0: 0, tEnd: 0, steps: 10 })
    expect(result.at(-1)?.y).toBeCloseTo(-0.5, 12)
  })

  it('rejects invalid step counts and non-finite solutions', () => {
    const base = { expression: 'y', t0: 0, y0: 1, tEnd: 1, steps: 10 }
    expect(() => solveIVP({ ...base, steps: 0 })).toThrow(/between 1 and 10,000/)
    expect(() => solveIVP({ ...base, expression: '1/(t-0.5)' })).toThrow(/non-finite/)
  })
})

describe('solveConstantCoefficientODE', () => {
  it('solves a first-order equation and checks its initial value', () => {
    const result = solveConstantCoefficientODE({ a: 0, b: 1, c: -2, t0: 1, y0: 3, tEnd: 2 })
    expect(result.order).toBe(1)
    expect(result.evaluate(1)).toBeCloseTo(3)
    expect(result.evaluate(2)).toBeCloseTo(3 * Math.exp(2))
    expect(result.maxSubstitutionResidual).toBeLessThan(1e-10)
    expect(result.initialValueResidual).toBeLessThan(1e-12)
    expect(result.initialSlopeResidual).toBeNull()
  })

  it('solves distinct real roots with both initial conditions', () => {
    const result = solveConstantCoefficientODE({ a: 1, b: -3, c: 2, t0: 0, y0: 1, v0: 0, tEnd: 1 })
    expect(result.evaluate(0)).toBeCloseTo(1)
    expect(result.firstDerivative(0)).toBeCloseTo(0)
    expect(result.evaluate(1)).toBeCloseTo(2 * Math.E - Math.E ** 2)
    expect(result.initialValueResidual).toBeLessThan(1e-12)
    expect(result.initialSlopeResidual).toBeLessThan(1e-12)
    expect(result.maxSubstitutionResidual).toBeLessThan(1e-10)
  })

  it('handles repeated and complex roots', () => {
    const repeated = solveConstantCoefficientODE({ a: 1, b: -2, c: 1, t0: 0, y0: 1, v0: 1, tEnd: 2 })
    expect(repeated.evaluate(2)).toBeCloseTo(Math.E ** 2)
    expect(repeated.firstDerivative(0)).toBeCloseTo(1)
    expect(repeated.maxSubstitutionResidual).toBeLessThan(1e-10)

    const oscillating = solveConstantCoefficientODE({ a: 1, b: 0, c: 1, t0: 0, y0: 1, v0: 0, tEnd: Math.PI })
    expect(oscillating.evaluate(Math.PI)).toBeCloseTo(-1)
    expect(oscillating.firstDerivative(0)).toBeCloseTo(0)
    expect(oscillating.maxSubstitutionResidual).toBeLessThan(1e-10)
  })

  it('rejects algebraic equations, invalid verification counts, and overflow', () => {
    expect(() => solveConstantCoefficientODE({ a: 0, b: 0, c: 1, t0: 0, y0: 1, tEnd: 1 })).toThrow(
      /nonzero y′ or y″/,
    )
    expect(() =>
      solveConstantCoefficientODE({ a: 1, b: 0, c: 1, t0: 0, y0: 1, tEnd: 1, samples: 1 }),
    ).toThrow(/2 and 2,001/)
    expect(() =>
      solveConstantCoefficientODE({ a: 1, b: -1000, c: 0, t0: 0, y0: 1, v0: 1, tEnd: 1000 }),
    ).toThrow(/overflowed/)
  })
})
