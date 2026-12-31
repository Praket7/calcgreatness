import { describe, expect, it } from 'vitest'
import { compareQuadrature } from './quadrature'

describe('numerical quadrature', () => {
  it('compares two adaptive methods with useful error estimates', () => {
    const result = compareQuadrature('x^2', 0, 1)
    expect(result.adaptiveSimpson.value).toBeCloseTo(1 / 3, 10)
    expect(result.gaussKronrod.value).toBeCloseTo(1 / 3, 10)
    expect(result.adaptiveSimpson.error).toBeLessThan(1e-8)
    expect(result.gaussKronrod.error).toBeLessThan(1e-8)
    expect(result.adaptiveSimpson.converged).toBe(true)
    expect(result.gaussKronrod.converged).toBe(true)
    expect(result.warnings).toEqual([])
  })

  it('handles reversed bounds and a non-polynomial integrand', () => {
    const result = compareQuadrature('sin(x)', Math.PI, 0)
    expect(result.adaptiveSimpson.value).toBeCloseTo(-2, 7)
    expect(result.gaussKronrod.value).toBeCloseTo(-2, 10)
  })

  it('warns and withholds estimates when a sampled endpoint is singular', () => {
    const result = compareQuadrature('1/x', 0, 1)
    expect(result.warnings.join(' ')).toMatch(/endpoint.*improper/i)
    expect(result.adaptiveSimpson.converged).toBe(false)
    expect(Number.isNaN(result.gaussKronrod.value)).toBe(true)
  })

  it('warns when interval probes show a sharp interior singularity', () => {
    const result = compareQuadrature('1/(x-0.1234)', 0, 1)
    expect(result.warnings.join(' ')).toMatch(/sharp jump/i)
    expect(result.gaussKronrod.converged).toBe(false)
  })

  it('reports recursion limits and rejects invalid bounds or controls', () => {
    const limited = compareQuadrature('exp(x)', -10, 10, 1e-14, 1)
    expect(limited.warnings.join(' ')).toMatch(/recursion limit/i)
    expect(() => compareQuadrature('x', 1, 1)).toThrow(/distinct finite bounds/)
    expect(() => compareQuadrature('x', 0, 1, 0)).toThrow(/positive tolerance/)
    expect(() => compareQuadrature('x', 0, 1, 1e-8, 31)).toThrow(/depth/)
  })
})
