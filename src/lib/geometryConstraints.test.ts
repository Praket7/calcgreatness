import { describe, expect, it } from 'vitest'
import { solveConstraints, type Constraint, type Entity } from './geometryConstraints'

const points: Entity[] = [
  { id: 'a', kind: 'point', x: 0, y: 0 },
  { id: 'b', kind: 'point', x: 5, y: 2 },
]

describe('geometric constraint solver', () => {
  it('moves points to satisfy a target distance and reports residuals', () => {
    const result = solveConstraints(points, [{ id: 'd', kind: 'distance', a: 'a', b: 'b', value: 4 }])
    expect(result.status).toBe('satisfied')
    expect(result.maxResidual).toBeLessThan(1e-4)
    const [a, b] = result.entities as Extract<Entity, { kind: 'point' }>[]
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(4, 3)
  })

  it('flags mutually impossible distance requirements with nonzero residuals', () => {
    const requirements: Constraint[] = [
      { id: 'short', kind: 'distance', a: 'a', b: 'b', value: 2 },
      { id: 'long', kind: 'distance', a: 'a', b: 'b', value: 5 },
    ]
    const result = solveConstraints(points, requirements)
    expect(result.status).toBe('inconsistent')
    expect(result.maxResidual).toBeGreaterThan(1)
    expect(result.residuals).toHaveLength(2)
  })

  it('solves point-on-line constraints and reports their geometric residual', () => {
    const entities: Entity[] = [
      { id: 'p', kind: 'point', x: 1, y: 4 },
      { id: 'line', kind: 'line', x1: -2, y1: 0, x2: 2, y2: 0 },
    ]
    const result = solveConstraints(entities, [
      { id: 'on-line', kind: 'pointOnLine', point: 'p', line: 'line' },
    ])
    expect(result.status).toBe('satisfied')
    expect(Math.abs(result.residuals[0].value)).toBeLessThan(1e-4)
  })

  it('rejects a constraint that references incompatible entity types', () => {
    const result = solveConstraints(points, [{ id: 'bad', kind: 'pointOnCircle', point: 'a', circle: 'b' }])
    expect(result.status).toBe('invalid')
    expect(result.message).toMatch(/wrong entity type/)
  })
})
