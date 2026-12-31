import { describe, expect, it } from 'vitest'
import { complexArgument, complexMagnitude, complexResult } from './complex'

describe('complex arithmetic', () => {
  it('adds, subtracts, and multiplies complex values', () => {
    const a = { re: 2, im: 3 },
      b = { re: 4, im: -1 }
    expect(complexResult(a, b, 'add')).toEqual({ re: 6, im: 2 })
    expect(complexResult(a, b, 'subtract')).toEqual({ re: -2, im: 4 })
    expect(complexResult(a, b, 'multiply')).toEqual({ re: 11, im: 10 })
  })

  it('divides complex values and rejects a zero divisor', () => {
    expect(complexResult({ re: 2, im: 3 }, { re: 4, im: -1 }, 'divide')).toEqual({ re: 5 / 17, im: 14 / 17 })
    expect(() => complexResult({ re: 1, im: 2 }, { re: 0, im: 0 }, 'divide')).toThrow(
      'Cannot divide by zero.',
    )
    expect(complexResult({ re: 1e308, im: 1e308 }, { re: 1e308, im: 1e308 }, 'divide')).toEqual({
      re: 1,
      im: 0,
    })
  })

  it('computes magnitude and principal argument, including the origin', () => {
    expect(complexMagnitude({ re: 3, im: 4 })).toBe(5)
    expect(complexArgument({ re: 0, im: 2 })).toBeCloseTo(Math.PI / 2)
    expect(complexArgument({ re: 0, im: 0 })).toBe(0)
  })
})
