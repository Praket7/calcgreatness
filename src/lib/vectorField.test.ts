import { describe, expect, it } from 'vitest'
import { compileVectorField, integrateStreamline, validFieldBounds } from './vectorField'

const bounds = { xMin: -2, xMax: 2, yMin: -2, yMax: 2 }

describe('vector fields', () => {
  it('evaluates both components at a point', () => {
    const field = compileVectorField('x + y', 'x - y')
    expect(field(2, 1)).toEqual({ x: 3, y: 1 })
  })

  it('integrates a constant field and stops at the window edge', () => {
    const line = integrateStreamline(() => ({ x: 1, y: 0 }), { x: 0, y: 0 }, bounds, 1, { step: 0.1 })
    expect(line.length).toBeGreaterThan(10)
    expect(line.at(-1)!.x).toBeLessThanOrEqual(2)
    expect(line.at(-1)!.x).toBeGreaterThan(1.8)
  })

  it('stops safely at singular and stationary samples', () => {
    const singular = compileVectorField('1 / x', '0')
    expect(integrateStreamline(singular, { x: 0, y: 0 }, bounds)).toEqual([{ x: 0, y: 0 }])
    const stationary = integrateStreamline(() => ({ x: 0, y: 0 }), { x: 0, y: 0 }, bounds)
    expect(stationary).toHaveLength(1)
  })

  it('rejects invalid bounds and caps the integration work', () => {
    expect(validFieldBounds({ ...bounds, xMax: Infinity })).toBe(false)
    expect(
      integrateStreamline(() => ({ x: 1, y: 0 }), { x: 0, y: 0 }, bounds, 1, { maxSteps: 6 }),
    ).toHaveLength(7)
    expect(integrateStreamline(() => ({ x: 1, y: 0 }), { x: 3, y: 0 }, bounds)).toEqual([{ x: 3, y: 0 }])
  })
})
