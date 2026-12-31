import { describe, expect, it } from 'vitest'
import { refinePoissonFEM, solvePoissonFEM } from './finiteElement'

describe('P1 finite elements for the documented Poisson problem', () => {
  it('honors the zero boundary values and reproduces exact nodal values', () => {
    const result = solvePoissonFEM(8)
    expect(result.nodes[0].value).toBe(0)
    expect(result.nodes.at(-1)?.value).toBe(0)
    for (const node of result.nodes) expect(node.value).toBeCloseTo(node.exact, 12)
    expect(result.maxNodalError).toBeLessThan(1e-12)
  })

  it('reports positive integral errors with expected refinement orders', () => {
    const [coarse, fine] = refinePoissonFEM(4, 2)
    expect(coarse.l2Error).toBeGreaterThan(0)
    expect(fine.l2Error).toBeLessThan(coarse.l2Error)
    expect(Math.log(coarse.l2Error / fine.l2Error) / Math.log(2)).toBeCloseTo(2, 8)
    expect(Math.log(coarse.h1SemiError / fine.h1SemiError) / Math.log(2)).toBeCloseTo(1, 8)
  })

  it('rejects noninteger, nonfinite and oversized meshes', () => {
    for (const count of [0, -1, 1.5, Infinity, NaN, 513]) {
      expect(() => solvePoissonFEM(count)).toThrow(/integer mesh/)
    }
    expect(() => refinePoissonFEM(65)).toThrow(/512-element limit/)
    expect(() => refinePoissonFEM(4, 0)).toThrow(/1 to 8/)
  })

  it('handles the one-element mesh with only prescribed boundary nodes', () => {
    const result = solvePoissonFEM(1)
    expect(result.nodes.map((node) => node.value)).toEqual([0, 0])
    expect(Number.isFinite(result.l2Error)).toBe(true)
    expect(Number.isFinite(result.h1SemiError)).toBe(true)
  })
})
