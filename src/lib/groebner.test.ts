import { describe, expect, it } from 'vitest'
import { computeGroebner } from './groebner'

describe('rational Gröbner workspace', () => {
  it('computes a known lex basis, elimination ideal, and membership result', () => {
    const result = computeGroebner(['x-y', 'y^2-1'], 'lex', 'x', ['x^2-1', 'x-1'])
    expect(result.basis).toEqual(['x - y', 'y^2 - 1'])
    expect(result.elimination).toEqual(['y^2 - 1'])
    expect(result.reductions).toEqual([
      { polynomial: 'x^2-1', remainder: '0', member: true },
      { polynomial: 'x-1', remainder: 'y - 1', member: false },
    ])
  })

  it('keeps rational coefficients exact and handles rational input', () => {
    const result = computeGroebner(['1/2*x-y', 'y-1/3'], 'grlex', null, ['3*x-2'])
    expect(result.basis).toEqual(['x - 2/3', 'y - 1/3'])
    expect(result.reductions[0]).toEqual({ polynomial: '3*x-2', remainder: '0', member: true })
  })

  it('supports grevlex and an ideal with no nonzero elimination polynomial', () => {
    const result = computeGroebner(['x+y+z'], 'grevlex', 'z', ['x+y+z'])
    expect(result.basis).toHaveLength(1)
    expect(result.elimination).toEqual([])
    expect(result.reductions[0].member).toBe(true)
  })

  it('changes leading terms when the selected monomial order changes', () => {
    expect(computeGroebner(['x^2+y^3'], 'lex').basis[0]).toMatch(/^x\^2/)
    expect(computeGroebner(['x^2+y^3'], 'grlex').basis[0]).toMatch(/^y\^3/)
  })

  it('rejects invalid or out-of-scope inputs with usable messages', () => {
    expect(() => computeGroebner(['x^9'], 'lex')).toThrow(/Powers must be integers/)
    expect(() => computeGroebner(['x+w'], 'lex')).toThrow(/Unsupported symbol or syntax/)
    expect(() => computeGroebner(['x+y+z+w'], 'lex')).toThrow(/Unsupported symbol or syntax/)
    expect(() => computeGroebner(['x/0'], 'lex')).toThrow(/Division by zero/)
    expect(() => computeGroebner(['1000000001*x'], 'lex')).toThrow(/Integer coefficients/)
  })
})
