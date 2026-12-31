import { formatPastedMath } from './math'
import { describe, expect, it } from 'vitest'
import {
  angleScope,
  bisect,
  compileExpression,
  derivative,
  findRoots,
  formatValue,
  integrate,
  parseFiniteBounds,
} from './math'

describe('parseFiniteBounds', () => {
  it('rejects blank or non-finite bounds instead of converting blanks to zero', () => {
    expect(() => parseFiniteBounds('', '5')).toThrow('Enter finite lower and upper bounds.')
    expect(() => parseFiniteBounds('  ', '5')).toThrow('Enter finite lower and upper bounds.')
    expect(() => parseFiniteBounds('-2', 'Infinity')).toThrow('Enter finite lower and upper bounds.')
  })

  it('parses finite numeric bounds', () => {
    expect(parseFiniteBounds('-2.5', '0')).toEqual([-2.5, 0])
  })
})

describe('formatValue', () => {
  it('preserves small finite values used by narrow slider ranges', () => {
    const increment = 1e-8 / 120

    expect(Number(formatValue(increment))).toBeGreaterThan(0)
    expect(Number(formatValue(increment))).toBeCloseTo(increment, 20)
  })
})

describe('expression diagnostics', () => {
  it('points to invalid syntax and suggests the likely correction', () => {
    expect(() => compileExpression('x +')).toThrow(
      /Invalid syntax:.*character 4.*missing value or parenthesis/,
    )
  })

  it('identifies an undefined variable and shows how to define it', () => {
    expect(() => compileExpression('x + rate', [], ['x'])).toThrow(
      /Variable “rate” is undefined at character 5.*rate=2/,
    )
    expect(() => compileExpression('rate')()).toThrow(/Variable “rate” is undefined at character 1.*rate=2/)
  })

  it('identifies unsupported operations with a supported alternative', () => {
    expect(() => compileExpression('x == 2')).toThrow(
      /operator “==” is not supported at character 3.*use a single =, <, or >/i,
    )
  })
})

describe('integrate', () => {
  it('rejects non-finite interval bounds', () => {
    expect(() => integrate('x', Number.NaN, 1)).toThrow('Enter finite lower and upper bounds.')
    expect(() => integrate('x', 0, Number.POSITIVE_INFINITY)).toThrow('Enter finite lower and upper bounds.')
  })

  it('preserves the sign when bounds are reversed', () => {
    expect(integrate('x', 0, 2)).toBeCloseTo(2)
    expect(integrate('x', 2, 0)).toBeCloseTo(-2)
  })

  it('integrates across finite bounds whose difference overflows', () => {
    expect(integrate('x', -1e308, 1e308)).toBe(0)
    expect(integrate('1', -1e308, 1e308)).toBe(Number.POSITIVE_INFINITY)
  })

  it('returns zero for equal finite bounds without evaluating the integrand', () => {
    expect(integrate('1/x', 0, 0)).toBe(0)
  })

  it('integrates graph-defined functions supplied in scope', () => {
    const scope = { f: (x: number) => x * x }

    expect(integrate('f(x)', 0, 1, scope, ['f'])).toBeCloseTo(1 / 3, 6)
  })
})

describe('findRoots', () => {
  it('reports equations that are zero throughout the sampled interval', () => {
    expect(() => findRoots('0', -2, 2)).toThrow(
      'The equation is zero at every sample in this interval; it may have infinitely many roots or need a different interval.',
    )
    expect(() => findRoots('x=x', -2, 2)).toThrow(
      'The equation is zero at every sample in this interval; it may have infinitely many roots or need a different interval.',
    )
  })

  it('distinguishes an equation with no finite samples from an identity', () => {
    expect(() => findRoots('1/0', -2, 2)).toThrow('The equation has no finite values in this interval.')
  })

  it('finds the same root when an equation is scaled by a tiny constant', () => {
    const roots = findRoots('1e-200*(x-0.3)', 0, 1)
    expect(roots).toHaveLength(1)
    expect(roots[0]).toBeCloseTo(0.3, 6)
  })

  it('finds roots between large finite bounds without overflowing sample positions', () => {
    const root = 1.4e308
    const roots = findRoots(`x-${root}`, 1.1e308, 1.7e308)
    expect(roots).toHaveLength(1)
    expect((roots[0] - root) / root).toBeCloseTo(0, 14)
  })

  it('keeps distinct roots when the finite interval width overflows', () => {
    const roots = findRoots(
      'f(x)',
      -1.7e308,
      1.7e308,
      {
        f: (x: number) => (x / 1e308) ** 2 - 1,
      },
      ['f'],
    )

    expect(roots).toHaveLength(2)
    expect(roots[0] / -1e308).toBeCloseTo(1, 12)
    expect(roots[1] / 1e308).toBeCloseTo(1, 12)
  })
})

describe('bisect', () => {
  it('finds roots when function values are small enough to underflow during sign multiplication', () => {
    expect(bisect((x) => 1e-200 * (x - 0.3), 0, 1)).toBeCloseTo(0.3, 10)
  })

  it('bisects large finite bounds without overflowing the midpoint', () => {
    const root = 1.4e308
    const result = bisect((x) => x - root, 1.1e308, 1.7e308)
    expect(result).not.toBeNull()
    expect((result! - root) / root).toBeCloseTo(0, 14)
  })

  it('handles an opposite-sign interval whose width overflows', () => {
    const root = 1e300
    const result = bisect((x) => x - root, -1.7e308, 1.7e308)
    expect(result).not.toBeNull()
    expect((result! - root) / root).toBeCloseTo(0, 9)
  })
})

describe('degree-mode derivatives', () => {
  it('includes the degree-to-radian scale for direct trig functions', () => {
    const result = compileExpression(derivative('sin(x)', 'x', true), ['x'])({ ...angleScope(true), x: 30 })

    expect(result).toBeCloseTo((Math.PI / 180) * Math.cos(Math.PI / 6), 10)
  })

  it('preserves the chain rule for nested trig functions', () => {
    const result = compileExpression(derivative('cos(sin(x))', 'x', true))({ ...angleScope(true), x: 30 })
    const expected =
      -Math.sin((Math.sin(Math.PI / 6) * Math.PI) / 180) * Math.cos(Math.PI / 6) * (Math.PI / 180) ** 2

    expect(result).toBeCloseTo(expected, 10)
  })

  it('scales inverse trig outputs from radians to degrees', () => {
    const result = compileExpression(derivative('asin(x)', 'x', true))({ x: 0.5 })

    expect(result).toBeCloseTo(180 / Math.PI / Math.sqrt(1 - 0.5 ** 2), 10)
  })

  it('normalizes MathLive multiplication symbols before differentiating', () => {
    const expression = derivative('sin(x×2)', 'x', true)
    const result = compileExpression(expression)({ ...angleScope(true), x: 30 })

    expect(result).toBeCloseTo(((2 * Math.PI) / 180) * Math.cos(Math.PI / 3), 10)
  })

  it('normalizes pi before differentiating in radians', () => {
    const expression = derivative('sin(π*x)')
    const result = compileExpression(expression)({ x: 0.25 })

    expect(result).toBeCloseTo(Math.PI * Math.cos(Math.PI / 4), 10)
  })
})

describe('plain math formatting', () => {
  it('formats fractions and functions without evaluating them', () => {
    expect(formatPastedMath('sin(pi/4)')).toContain('\\frac{\\pi}{4}')
    expect(formatPastedMath('y=sin(pi/4)')).toContain('\\sin')
    expect(formatPastedMath('\\frac{1}{2}')).toBeNull()
    expect(formatPastedMath('(')).toBeNull()
  })
})

describe('formatted math shortcuts', () => {
  it.each([
    ['root(3)((8))', 2],
    ['a b s (-3)', 3],
    ['l n (e)', 1],
    ['l o g (1)', 0],
    ['f l o o r (2.8)', 2],
    ['c e i l (2.1)', 3],
    ['arcsin(1)', Math.PI / 2],
    ['a s i n h (0)', 0],
    ['l o g 1 0 (100)', 2],
  ])('evaluates %s', (source, expected) => {
    expect(compileExpression(source)()).toBeCloseTo(expected, 10)
  })
})
