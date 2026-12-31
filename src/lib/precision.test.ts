import { describe, expect, it } from 'vitest'
import { comparePrecision, validatePrecisionConfig, type PrecisionConfig } from './precision'

const config: PrecisionConfig = { expression: 'x + 0.1', initialValue: '0', iterations: 10, digits: 50 }

describe('floating point precision lab', () => {
  it('shows decimal accumulation error growing across repeated operations', () => {
    const result = comparePrecision({ ...config, iterations: 100 })
    expect(Number(result.floating)).not.toBe(10)
    expect(result.precise).toBe('10')
    expect(Number(result.absoluteError)).toBeGreaterThan(0)
    expect(result.checkpoints.at(-1)?.iteration).toBe(100)
  })

  it('shows cancellation that binary64 rounds away', () => {
    const result = comparePrecision({
      ...config,
      expression: '(x + 1) - 1',
      initialValue: '10000000000000000',
      iterations: 1,
    })
    expect(result.floating).toBe('10000000000000000')
    expect(result.precise).toBe('10000000000000000')

    const direct = comparePrecision({ ...config, expression: '(1e16 + 1) - 1e16', iterations: 1 })
    expect(direct.floating).toBe('0')
    expect(direct.precise).toBe('1')
  })

  it('marks relative error undefined when the higher-precision result is zero', () => {
    const result = comparePrecision({ ...config, expression: '0', iterations: 1 })
    expect(result.relativeError).toBe('undefined (reference is zero)')
  })

  it('rejects malformed and out-of-range configuration', () => {
    expect(() => validatePrecisionConfig({ ...config, iterations: 0 })).toThrow('between 1 and')
    expect(() => validatePrecisionConfig({ ...config, digits: 101 })).toThrow('between 16 and 100')
    expect(() => validatePrecisionConfig({ ...config, initialValue: 'Infinity' })).toThrow('finite number')
    expect(() => comparePrecision({ ...config, expression: 'missing(1)' })).toThrow(/undefined|parse/i)
  })

  it('does not silently treat domain errors as valid numbers', () => {
    expect(() => comparePrecision({ ...config, expression: 'sqrt(-1)', iterations: 1 })).toThrow(
      'finite real Number',
    )
  })
})
