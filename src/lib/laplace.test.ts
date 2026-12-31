import { describe, expect, it } from 'vitest'
import { inverseLaplaceTransform, laplaceTransform } from './laplace'

describe('Laplace transforms for exponential polynomials', () => {
  it('transforms a shifted linear polynomial term by term', () => {
    const result = laplaceTransform('exp(-2*t)*(t+1)')
    expect(result.terms).toEqual([
      { coefficient: 1, power: 1, shift: -2 },
      { coefficient: 1, power: 0, shift: -2 },
    ])
    expect(result.expression).toContain('1/(s − (-2))^2')
  })
  it('handles signed sums, coefficients, and polynomial powers', () => {
    const result = laplaceTransform('3*t^2 - 2*exp(4*t)')
    expect(result.expression).toContain('6/(s − (0))^3')
    expect(result.expression).toContain('-2/(s − (4))^1')
  })
  it('rejects functions outside its stated class', () => {
    expect(() => laplaceTransform('sin(t)')).toThrow(/supported inputs/i)
    expect(() => laplaceTransform('t^21')).toThrow(/supported inputs/i)
    expect(() => laplaceTransform('')).toThrow(/enter a function/i)
  })
})

describe('inverse Laplace transforms of pole sums', () => {
  it('inverts repeated and shifted poles', () => {
    const result = inverseLaplaceTransform('1/(s+2) + 1/(s+2)^2')
    expect(result.expression).toContain('1·e^(-2t)')
    expect(result.expression).toContain('1·t^1·e^(-2t)')
  })
  it('handles coefficients and rejects unsupported rational forms', () => {
    const result = inverseLaplaceTransform('2/(s-1)^3 - 4/(s+3)')
    expect(result.expression).toContain('1·t^2·e^(1t)')
    expect(result.expression).toContain('-4·e^(-3t)')
    expect(() => inverseLaplaceTransform('s/(s^2+1)')).toThrow(/supported inverse/i)
    expect(() => inverseLaplaceTransform('1')).toThrow(/supported inverse/i)
  })
})
