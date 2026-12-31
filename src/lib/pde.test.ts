import { describe, expect, it } from 'vitest'
import { solvePDE, stabilityInfo, type PDEConfig } from './pde'

const base: PDEConfig = {
  kind: 'heat',
  boundary: 'fixed',
  length: 1,
  points: 21,
  duration: 0.1,
  timeStep: 0.001,
  coefficient: 0.1,
}

describe('PDE finite difference explorer', () => {
  it('computes a heat evolution and keeps fixed boundaries at zero', () => {
    const result = solvePDE(base)
    expect(result.times.at(-1)).toBe(0.1)
    expect(result.values[0][10]).toBeCloseTo(1)
    expect(result.values.at(-1)![0]).toBe(0)
    expect(result.values.at(-1)![20]).toBe(0)
    expect(result.values.at(-1)![10]).toBeLessThan(1)
  })

  it('reports and rejects heat steps beyond the explicit stability limit', () => {
    const unstable = { ...base, timeStep: 0.01 }
    expect(stabilityInfo(unstable).stability).toBeCloseTo(0.4)
    expect(() => solvePDE({ ...unstable, timeStep: 0.02 })).toThrow(/Unstable time step/)
  })

  it('supports insulated heat ends without changing total heat materially', () => {
    const result = solvePDE({ ...base, boundary: 'insulated' })
    const average = (row: number[]) => row.reduce((sum, value) => sum + value, 0) / row.length
    expect(average(result.values.at(-1)!)).toBeCloseTo(average(result.values[0]), 1)
  })

  it('computes wave motion and rejects unstable wave steps', () => {
    const config = { ...base, kind: 'wave' as const, coefficient: 1, timeStep: 0.01 }
    const result = solvePDE(config)
    expect(result.values.at(-1)![10]).toBeLessThan(result.values[0][10])
    expect(() => solvePDE({ ...config, timeStep: 0.06 })).toThrow(/Unstable time step/)
  })

  it('rejects invalid sizes and excessive step counts', () => {
    expect(() => solvePDE({ ...base, points: 4 })).toThrow(/8 to 160/)
    expect(() => solvePDE({ ...base, duration: 50, timeStep: 0.001 })).toThrow(/20,000/)
  })
})
