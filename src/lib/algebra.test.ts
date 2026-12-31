import { describe, expect, it } from 'vitest'
import { solvePolynomialEquation } from './math'

describe('solvePolynomialEquation', () => {
  it('shows collected terms and exact rational linear solutions', () => {
    const result = solvePolynomialEquation('2*(x+1) = 5')
    expect(result.answer).toBe('x = 3/2')
    expect(result.steps).toContain('Move everything to one side and collect like terms: 2x − 3 = 0.')
    expect(result.steps.at(-1)).toBe('Divide both sides by 2: x = 3/2.')
  })

  it('solves quadratics exactly when the discriminant has a rational square root', () => {
    expect(solvePolynomialEquation('x^2 - 5*x + 6 = 0').answer).toBe('x = 2, x = 3')
    expect(solvePolynomialEquation('2*x^2 - 8 = 0').answer).toBe('x = -2, x = 2')
    expect(solvePolynomialEquation('(x-1)^2 = 0').answer).toBe('x = 1')
  })

  it('reports approximate real roots for irrational roots and no real roots for a negative discriminant', () => {
    expect(solvePolynomialEquation('x^2 = 2').answer).toMatch(
      /^x = \(0 ± √8\) \/ 2; x ≈ -1\.41421356237, x ≈ 1\.41421356237$/,
    )
    expect(solvePolynomialEquation('x^2 + 1 = 0').answer).toBe('No real solution')
  })

  it('distinguishes identities and contradictions', () => {
    expect(solvePolynomialEquation('x + 1 = 1 + x').answer).toBe('All real numbers')
    expect(solvePolynomialEquation('x + 1 = x + 2').answer).toBe('No solution')
  })

  it('gives clear errors outside the supported polynomial subset', () => {
    expect(() => solvePolynomialEquation('x^3 = 1')).toThrow(
      'Only polynomial equations of degree 2 or less are supported; powers must be 0, 1, or 2.',
    )
    expect(() => solvePolynomialEquation('sin(x) = 0')).toThrow(
      'Use polynomial expressions with numbers, x, and +, −, ×, ÷, or powers 0, 1, and 2.',
    )
    expect(() => solvePolynomialEquation('x/y = 2')).toThrow(
      'Use x as the only variable and rational numeric coefficients.',
    )
    expect(() => solvePolynomialEquation('x = 1')).not.toThrow()
    expect(() => solvePolynomialEquation('x + 1')).toThrow(
      'Enter one equation with an equals sign, such as x^2 = 4.',
    )
  })
})
