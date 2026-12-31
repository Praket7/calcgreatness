import { describe, expect, it } from 'vitest'
import { solveLinearProgram, type LPConstraint } from './linearProgramming'
const constraints: LPConstraint[] = [
  { id: 'labor', x: 2, y: 1, relation: '<=', bound: 8 },
  { id: 'material', x: 1, y: 2, relation: '<=', bound: 8 },
]
const base = {
  direction: 'maximize' as const,
  objective: { x: 3, y: 2 },
  bounds: { xMin: 0, xMax: 8, yMin: 0, yMax: 8 },
  constraints,
}
describe('two-variable linear programming', () => {
  it('finds the optimal feasible vertex and reports active constraints', () => {
    const r = solveLinearProgram(base)
    expect(r.point.x).toBeCloseTo(8 / 3)
    expect(r.point.y).toBeCloseTo(8 / 3)
    expect(r.value).toBeCloseTo(40 / 3)
    expect(r.activeConstraints).toContain('labor')
    expect(r.activeConstraints).toContain('material')
    expect(r.polygon.length).toBe(4)
  })
  it('supports minimization, reversed inequalities, and equalities', () => {
    const min = solveLinearProgram({ ...base, direction: 'minimize' })
    expect(min.value).toBe(0)
    const eq = solveLinearProgram({
      ...base,
      constraints: [{ id: 'mix', x: 1, y: 1, relation: '=', bound: 4 }],
    })
    expect(eq.value).toBe(12)
    expect(eq.point.x + eq.point.y).toBeCloseTo(4)
  })
  it('clips greater-than constraints to the bounded feasible region', () => {
    const r = solveLinearProgram({
      ...base,
      objective: { x: 1, y: 1 },
      constraints: [{ id: 'minimum output', x: 1, y: 1, relation: '>=', bound: 4 }],
    })
    expect(r.value).toBe(16)
    expect(r.point.x + r.point.y).toBeGreaterThanOrEqual(4)
    expect(r.polygon.length).toBe(5)
  })
  it('rejects infeasible regions and invalid numeric input while allowing a zero objective', () => {
    expect(() =>
      solveLinearProgram({
        ...base,
        constraints: [{ id: 'impossible', x: 1, y: 0, relation: '<=', bound: -1 }],
      }),
    ).toThrow(/No feasible point/)
    expect(solveLinearProgram({ ...base, objective: { x: 0, y: 0 } }).value).toBe(0)
    expect(() => solveLinearProgram({ ...base, objective: { x: Infinity, y: 0 } })).toThrow(/finite/)
    expect(() => solveLinearProgram({ ...base, bounds: { ...base.bounds, xMax: Infinity } })).toThrow(
      /finite/,
    )
    expect(() =>
      solveLinearProgram({ ...base, constraints: [{ id: 'zero', x: 0, y: 0, relation: '<=', bound: 1 }] }),
    ).toThrow(/nonzero/)
    expect(() =>
      solveLinearProgram({
        ...base,
        constraints: Array.from({ length: 31 }, (_, i) => ({
          id: String(i),
          x: 1,
          y: 1,
          relation: '<=',
          bound: 4,
        })),
      }),
    ).toThrow(/30 constraints/)
  })
  it('clips the feasible polygon to the selected plotting bounds', () => {
    const r = solveLinearProgram({
      ...base,
      bounds: { xMin: -1, xMax: 2, yMin: -1, yMax: 3 },
      constraints: [],
    })
    expect(r.polygon).toHaveLength(4)
    expect(r.vertices).toHaveLength(4)
  })
})
