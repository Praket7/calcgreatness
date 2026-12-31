import { describe, expect, it } from 'vitest'
import { compileExpression } from './math'
import { simplifyPolynomial } from './simplify'

describe('simplifyPolynomial', () => {
  it.each([
    ['x + x', '2*x'],
    ['(x + 2)*(x - 2)', 'x^2 - 4'],
    ['x^2 + 2*x + 1', 'x^2 + 2*x + 1'],
  ])('produces an equivalent polynomial for %s', (source) => {
    const simplified = simplifyPolynomial(source)
    const before = compileExpression(source),
      after = compileExpression(simplified)
    for (const x of [-7, -1.25, 0, 0.5, 3, 11]) {
      expect(Number(after({ x }))).toBeCloseTo(Number(before({ x })), 9)
    }
  })

  it('combines terms across multiple variables and orders output deterministically', () => {
    expect(simplifyPolynomial('y*x + x*y + 2*x - x')).toBe('2*x*y + x')
  })

  it('reduces cancellation to zero and constant powers correctly', () => {
    expect(simplifyPolynomial('(x + 1)^2 - x^2 - 2*x')).toBe('1')
    expect(simplifyPolynomial('9^0')).toBe('1')
  })

  it.each(['x/2', 'sqrt(x)', 'x^-1', 'x^9', 'x^(y + 1)', 'x!'])(
    'rejects unsupported domain-sensitive form %s',
    (source) => {
      expect(() => simplifyPolynomial(source)).toThrow()
    },
  )

  it('rejects oversized and empty input', () => {
    expect(() => simplifyPolynomial(' ')).toThrow(/Enter an expression/)
    expect(() => simplifyPolynomial('x+'.repeat(260))).toThrow(/512 characters/)
  })
})
