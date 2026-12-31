import { describe, expect, it } from 'vitest'
import {
  continuedFraction,
  formatRational,
  operateRationals,
  parseRational,
  toFloatingPoint,
} from './rational'

describe('exact rational arithmetic', () => {
  it('parses and reduces fractions, signed denominators, decimals, and exponents exactly', () => {
    expect(formatRational(parseRational('12/-18'))).toBe('-2/3')
    expect(formatRational(parseRational('2.125'))).toBe('17/8')
    expect(formatRational(parseRational('.0005'))).toBe('1/2000')
    expect(formatRational(parseRational('-1.25e2'))).toBe('-125')
  })

  it('calculates all four operations and keeps the denominator positive', () => {
    const left = parseRational('5/6'),
      right = parseRational('7/10')
    expect(formatRational(operateRationals(left, right, 'add'))).toBe('23/15')
    expect(formatRational(operateRationals(left, right, 'subtract'))).toBe('2/15')
    expect(formatRational(operateRationals(left, right, 'multiply'))).toBe('7/12')
    expect(formatRational(operateRationals(left, right, 'divide'))).toBe('25/21')
  })

  it('rejects malformed, zero-denominator, and oversized values', () => {
    expect(() => parseRational('1/0')).toThrow('Denominator cannot be zero')
    expect(() => parseRational('1/2/3')).toThrow('Use an integer, decimal, or fraction')
    expect(() => parseRational('1e257')).toThrow('exponent')
    expect(() => parseRational('9'.repeat(257))).toThrow('at most 256 digits')
    expect(() => operateRationals(parseRational('1'), parseRational('0'), 'divide')).toThrow('divide by zero')
  })

  it('produces canonical continued fractions and convergents for positive and negative values', () => {
    const positive = continuedFraction(parseRational('415/93'))
    expect(positive.coefficients.map(String)).toEqual(['4', '2', '6', '7'])
    expect(
      positive.convergents.map((item) =>
        formatRational({ numerator: item.numerator, denominator: item.denominator }),
      ),
    ).toEqual(['4', '9/2', '58/13', '415/93'])
    expect(continuedFraction(parseRational('-3/2')).coefficients.map(String)).toEqual(['-2', '2'])
    expect(continuedFraction(parseRational('-3/2')).truncated).toBe(false)
  })

  it('keeps conversion explicit and reports when the decimal cannot round-trip exactly', () => {
    expect(toFloatingPoint(parseRational('1')).exactRoundTrip).toBe(true)
    expect(toFloatingPoint({ numerator: 2n, denominator: 2n }).exactRoundTrip).toBe(true)
    expect(toFloatingPoint(parseRational('0.5')).exactRoundTrip).toBe(true)
    expect(toFloatingPoint(parseRational('0.1')).exactRoundTrip).toBe(false)
    const third = toFloatingPoint(parseRational('1/3'))
    expect(third.value).toBe(1 / 3)
    expect(third.exactRoundTrip).toBe(false)
    expect(toFloatingPoint(parseRational('1e256')).value).toBe(1e256)
    expect(toFloatingPoint(parseRational('1e-256')).value).toBe(1e-256)
    const largeFinite = operateRationals(parseRational('1e256'), parseRational('1e44'), 'multiply')
    expect(toFloatingPoint(largeFinite).exactRoundTrip).toBe(false)
  })

  it('rounds binary64 conversions to nearest with ties to even at subnormal and overflow limits', () => {
    const halfSubnormal = { numerator: 1n, denominator: 1n << 1075n }
    const oneAndHalfSubnormal = { numerator: 3n, denominator: 1n << 1075n }
    expect(toFloatingPoint(halfSubnormal).value).toBe(0)
    expect(toFloatingPoint(oneAndHalfSubnormal).value).toBe(2 * Number.MIN_VALUE)
    expect(toFloatingPoint({ numerator: 1n, denominator: 10n ** 400n }).value).toBe(0)
    expect(toFloatingPoint({ numerator: 10n ** 309n, denominator: 1n }).value).toBe(Infinity)
    expect(toFloatingPoint(parseRational('0.1')).value).toBe(0.1)
  })
})
