import { describe, expect, it } from 'vitest'
import { calculateWithUnits } from './units'

describe('unit-aware calculations', () => {
  it('adds compatible quantities and reports the resulting dimension', () => {
    expect(calculateWithUnits('5 cm + 2 m')).toMatchObject({
      unit: 'cm',
      dimension: 'Length',
      formatted: '205 cm',
    })
  })
  it('converts a quantity into a requested compatible unit', () => {
    expect(calculateWithUnits('5 cm', 'inch').formatted).toBe('1.96850393701 inch')
  })
  it('converts derived units and identifies their physical dimension', () => {
    expect(calculateWithUnits('12 km / 30 min', 'km/h')).toMatchObject({
      dimension: 'Velocity',
      formatted: '24 km / h',
    })
  })
  it('keeps ordinary calculations dimensionless', () => {
    expect(calculateWithUnits('2 + 3')).toMatchObject({ value: 5, unit: null, dimension: 'Dimensionless' })
  })
  it('rejects incompatible addition with a clear message', () => {
    expect(() => calculateWithUnits('2 m + 3 s')).toThrow('These units are incompatible for this operation.')
  })
  it('rejects incompatible conversion targets', () => {
    expect(() => calculateWithUnits('2 m', 's')).toThrow(
      'The target unit is incompatible with the expression.',
    )
  })
  it('rejects unknown symbols instead of evaluating arbitrary names', () => {
    expect(() => calculateWithUnits('process.exit()')).toThrow()
  })
})
