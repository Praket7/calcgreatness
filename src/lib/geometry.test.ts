import { describe, expect, it } from 'vitest'
import { viewWindowLabel } from './geometry'

describe('viewWindowLabel', () => {
  it('summarizes finite graph ranges with readable negative values', () => {
    expect(viewWindowLabel({ xMin: -10, xMax: 10, yMin: -6, yMax: 6 })).toBe('x −10 to 10 · y −6 to 6')
  })

  it('keeps small and large finite ranges compact without losing magnitude', () => {
    expect(viewWindowLabel({ xMin: -1e-7, xMax: 1e-7, yMin: -1e8, yMax: 1e8 })).toBe(
      'x −1.0e-7 to 1.0e-7 · y −1.0e8 to 1.0e8',
    )
  })

  it.each([
    { xMin: 2, xMax: 2, yMin: -1, yMax: 1 },
    { xMin: Number.NaN, xMax: 2, yMin: -1, yMax: 1 },
    { xMin: -1e13, xMax: 1e13, yMin: -1, yMax: 1 },
  ])('does not display invalid or unsupported bounds as a valid view: %o', (bounds) => {
    expect(viewWindowLabel(bounds)).toBe('View unavailable')
  })
})
