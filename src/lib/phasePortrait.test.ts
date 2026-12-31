import { describe, expect, it } from 'vitest'
import { compileVectorField, findEquilibria } from './vectorField'

const bounds = { xMin: -2, xMax: 2, yMin: -2, yMax: 2 }

describe('phase portrait equilibria', () => {
  it('finds and classifies a stable node from its local Jacobian', () => {
    const points = findEquilibria(compileVectorField('-2*x', '-y'), bounds)
    expect(points).toHaveLength(1)
    expect(points[0]?.x).toBeCloseTo(0, 7)
    expect(points[0]?.y).toBeCloseTo(0, 7)
    expect(points[0]).toMatchObject({ kind: 'stable node', eigenvalues: ['-1', '-2'] })
  })

  it('distinguishes saddles, stable foci, and centers', () => {
    expect(findEquilibria(compileVectorField('x', '-y'), bounds)[0]?.kind).toBe('saddle')
    expect(findEquilibria(compileVectorField('-x-y', 'x-y'), bounds)[0]?.kind).toBe('stable focus')
    expect(findEquilibria(compileVectorField('-y', 'x'), bounds)[0]?.kind).toBe('center')
  })

  it('locates multiple roots and classifies each separately', () => {
    const points = findEquilibria(compileVectorField('x*(1-x)', '-y'), bounds)
    expect(points).toHaveLength(2)
    expect(points.map((point) => [point.x, point.kind])).toEqual([
      [expect.closeTo(0, 7), 'saddle'],
      [expect.closeTo(1, 7), 'stable node'],
    ])
  })

  it('returns no candidates for a constant nonzero field and rejects invalid bounds', () => {
    expect(findEquilibria(compileVectorField('1', '0'), bounds)).toEqual([])
    expect(() => findEquilibria(compileVectorField('x', 'y'), { ...bounds, xMax: -2 })).toThrow(
      /finite, increasing bounds/,
    )
  })

  it('keeps degenerate equilibria explicitly non-hyperbolic', () => {
    expect(findEquilibria(compileVectorField('x^2', 'y'), bounds)[0]?.kind).toBe('non-hyperbolic')
  })
})
