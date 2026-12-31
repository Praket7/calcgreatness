import { describe, expect, it } from 'vitest'
import { integrateRegion } from './regionIntegration'

describe('bounded region integration', () => {
  it('checks both orders for a rectangle and a curved region', () => {
    const rectangle = integrateRegion({ lower: '0', upper: '2', xMin: -1, xMax: 3 })
    expect(rectangle.area).toBeCloseTo(8, 4)
    expect(rectangle.reversedArea).toBeCloseTo(8, 3)
    const curved = integrateRegion({ lower: 'x^2', upper: '4', xMin: -2, xMax: 2 })
    expect(curved.area).toBeCloseTo(32 / 3, 2)
    expect(curved.reversedArea).toBeCloseTo(curved.area, 1)
  })
  it('rejects crossing, singular, malformed and invalid numeric bounds', () => {
    expect(() => integrateRegion({ lower: 'x', upper: '0', xMin: -1, xMax: 1 })).toThrow(/cross/)
    expect(() => integrateRegion({ lower: '1/x', upper: '2', xMin: -1, xMax: 1 })).toThrow(
      /undefined or non-finite/,
    )
    expect(() => integrateRegion({ lower: '(', upper: '2', xMin: 0, xMax: 1 })).toThrow(/expressions/)
    expect(() => integrateRegion({ lower: '0', upper: '1', xMin: 2, xMax: 2 })).toThrow(/finite x bounds/)
    expect(() => integrateRegion({ lower: '0', upper: '1', xMin: 0, xMax: 1, slices: 3 })).toThrow(
      /40 and 2,000/,
    )
  })
})
