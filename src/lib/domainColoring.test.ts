import { describe, expect, it } from 'vitest'
import { compileComplexFunction, complexLog, domainColor } from './domainColoring'

describe('complex domain coloring evaluation', () => {
  it('evaluates complex expressions and returns null at undefined points', () => {
    const reciprocal = compileComplexFunction('1/z')
    expect(reciprocal({ re: 1, im: 1 })?.re).toBeCloseTo(0.5)
    expect(reciprocal({ re: 1, im: 1 })?.im).toBeCloseTo(-0.5)
    expect(reciprocal({ re: 0, im: 0 })).toBeNull()
    expect(compileComplexFunction('z^2')({ re: 0, im: 2 })).toEqual({ re: -4, im: 0 })
  })

  it('keeps principal log argument in the atan2 range and colors by output', () => {
    expect(complexLog({ re: -1, im: 0 }).im).toBeCloseTo(Math.PI)
    expect(complexLog({ re: 0, im: 0 }).re).toBe(-Infinity)
    expect(domainColor({ re: 1, im: 0 })).not.toEqual(domainColor({ re: 0, im: 1 }))
    expect(domainColor(null)).toEqual([18, 22, 35])
  })

  it('rejects unsupported symbols, functions, and oversized input', () => {
    expect(() => compileComplexFunction('z + secret')).toThrow(/Unknown symbol/)
    expect(() => compileComplexFunction('unknown(z)')).toThrow(/supported/)
    expect(() => compileComplexFunction('z = 3')).toThrow(/arithmetic operators/)
    expect(() => compileComplexFunction('z'.repeat(181))).toThrow(/180 characters/)
  })
})
