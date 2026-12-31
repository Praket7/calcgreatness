import { describe, expect, it } from 'vitest'
import { factorRationalPolynomial } from './rationalFactorization'

describe('factorRationalPolynomial', () => {
  it('finds repeated rational roots and returns their multiplicities', () => {
    const result = factorRationalPolynomial('x^3 - 3*x + 2')
    expect(result).toEqual({
      scalar: '1',
      degree: 3,
      verified: true,
      factors: [
        { polynomial: 'x + 2', multiplicity: 1, root: '-2' },
        { polynomial: 'x − 1', multiplicity: 2, root: '1' },
      ],
    })
  })

  it('handles rational scalar and fractional roots exactly', () => {
    const result = factorRationalPolynomial('2*x^3 - 3*x^2 - 8*x + 12')
    expect(result.scalar).toBe('2')
    expect(result.factors).toEqual([
      { polynomial: 'x + 2', multiplicity: 1, root: '-2' },
      { polynomial: 'x − 3/2', multiplicity: 1, root: '3/2' },
      { polynomial: 'x − 2', multiplicity: 1, root: '2' },
    ])
    expect(factorRationalPolynomial('2*(x - 1/2)^2').factors).toEqual([
      { polynomial: 'x − 1/2', multiplicity: 2, root: '1/2' },
    ])
  })

  it('leaves irreducible quadratics and cubics over the rationals intact', () => {
    expect(factorRationalPolynomial('x^2 + 1').factors).toEqual([{ polynomial: 'x^2 + 1', multiplicity: 1 }])
    expect(factorRationalPolynomial('x^3 + x + 1').factors).toEqual([
      { polynomial: 'x^3 + x + 1', multiplicity: 1 },
    ])
  })

  it('uses conventional power precedence for unary minus', () => {
    expect(factorRationalPolynomial('-x^2 + 1')).toMatchObject({
      scalar: '-1',
      factors: [
        { polynomial: 'x + 1', multiplicity: 1, root: '-1' },
        { polynomial: 'x − 1', multiplicity: 1, root: '1' },
      ],
    })
  })

  it('matches independent hand-factored reference polynomials', () => {
    const references = [
      {
        input: '3*x^3 - 9*x + 6',
        scalar: '3',
        factors: [
          ['x + 2', 1, '-2'],
          ['x − 1', 2, '1'],
        ],
      },
      {
        input: 'x^3 + x^2/2 + x + 1/2',
        scalar: '1',
        factors: [
          ['x + 1/2', 1, '-1/2'],
          ['x^2 + 1', 1, undefined],
        ],
      },
      { input: '-2*x^3 + 9*x^2 - 13.5*x + 6.75', scalar: '-2', factors: [['x − 3/2', 3, '3/2']] },
    ]
    for (const reference of references) {
      const result = factorRationalPolynomial(reference.input)
      expect(result.verified).toBe(true)
      expect(result.scalar).toBe(reference.scalar)
      expect(
        result.factors.map(({ polynomial, multiplicity, root }) => [polynomial, multiplicity, root]),
      ).toEqual(reference.factors)
    }
  })

  it('rejects degree four, zero, nonconstant division, and invalid input with clear errors', () => {
    expect(() => factorRationalPolynomial('x^4 - 1')).toThrow(/whole numbers from 0 to 3/)
    expect(() => factorRationalPolynomial('0')).toThrow(/zero polynomial/)
    expect(() => factorRationalPolynomial('1/x')).toThrow(/nonzero rational constant/)
    expect(() => factorRationalPolynomial('sin(x)')).toThrow(/Unsupported character/)
    expect(() => factorRationalPolynomial('x^3.5')).toThrow(/whole numbers from 0 to 3/)
  })
})
