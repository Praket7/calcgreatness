import { describe, expect, it } from 'vitest'
import { cellCrossings, implicitGridResolution, MAX_IMPLICIT_CELLS_PER_FRAME } from './draw'

describe('implicit contour cell crossings', () => {
  const points: [number, number][] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]

  it('keeps a contour that lies exactly on a sampled cell edge', () => {
    expect(cellCrossings(points, [0, 1, 1, 0])).toEqual([
      [0, 0],
      [0, 1],
    ])
  })

  it('deduplicates zero-valued corners while retaining an ordinary crossing', () => {
    expect(cellCrossings(points, [0, 1, -1, -1])).toEqual([
      [0, 0],
      [1, 0.5],
    ])
  })

  it('does not invent contour lines inside a cell where the whole equation is zero', () => {
    expect(cellCrossings(points, [0, 0, 0, 0])).toEqual([])
  })
})

describe('implicit graph sampling budget', () => {
  it('keeps the default resolution for one ordinary plot', () => {
    expect(implicitGridResolution(800, 600, 1)).toEqual({ columns: 115, rows: 86 })
  })

  it('raises sample spacing as canvas area and plot count grow', () => {
    const { columns, rows } = implicitGridResolution(2400, 1600, 12)
    expect(columns).toBeLessThan(Math.ceil(2400 / 7))
    expect(columns * rows * 12).toBeLessThanOrEqual(MAX_IMPLICIT_CELLS_PER_FRAME)
  })

  it('uses the base spacing when no implicit plots need sampling', () => {
    expect(implicitGridResolution(2400, 1600, 0)).toEqual({ columns: 343, rows: 229 })
  })
})
