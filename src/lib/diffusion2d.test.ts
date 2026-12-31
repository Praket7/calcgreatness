import { describe, expect, it } from 'vitest'
import {
  compareDiffusionRefinement,
  DEFAULT_DIFFUSION_2D,
  diffusion2DExact,
  diffusion2DStability,
  solveDiffusion2D,
  type Diffusion2DConfig,
} from './diffusion2d'

describe('two-dimensional diffusion', () => {
  it('matches the analytic eigenmode at time zero and has fixed zero edges', () => {
    const result = solveDiffusion2D({ ...DEFAULT_DIFFUSION_2D, duration: 0.0001, timeStep: 0.0001 })
    expect(result.values[15][20]).toBeCloseTo(
      diffusion2DExact(DEFAULT_DIFFUSION_2D, result.x[20], result.y[15], result.time),
      4,
    )
    expect(result.values[0].every((value) => value === 0)).toBe(true)
    expect(result.values.at(-1)!.every((value) => value === 0)).toBe(true)
  })

  it('keeps a stable field finite and reports the actual analytic error', () => {
    const result = solveDiffusion2D(DEFAULT_DIFFUSION_2D)
    expect(result.stability).toBeLessThanOrEqual(result.limit)
    expect(result.rmsError).toBeGreaterThan(0)
    expect(result.maxError).toBeGreaterThanOrEqual(result.rmsError)
    expect(result.values.flat().every(Number.isFinite)).toBe(true)
  })

  it('preserves zero normal slope at insulated edges and its cosine analytic mode', () => {
    const config = { ...DEFAULT_DIFFUSION_2D, boundary: 'insulated' as const }
    const result = solveDiffusion2D(config)
    expect(result.values[15][0]).toBeCloseTo(result.values[15][1], 4)
    expect(result.values[15].at(-1)).toBeCloseTo(result.values[15].at(-2)!, 4)
    expect(diffusion2DExact(config, 0, 0, 0)).toBe(1)
  })

  it('shows lower error under spatial refinement at the same stable time step', () => {
    const config: Diffusion2DConfig = { ...DEFAULT_DIFFUSION_2D, columns: 21, rows: 17, timeStep: 0.0005 }
    const comparison = compareDiffusionRefinement(config)
    expect(comparison.fine.rmsError).toBeLessThan(comparison.coarse.rmsError)
    expect(comparison.observedOrder).toBeGreaterThan(0)
  })

  it('rejects unstable steps and malformed numerical inputs', () => {
    expect(diffusion2DStability({ ...DEFAULT_DIFFUSION_2D, timeStep: 0.01 }).stability).toBeGreaterThan(0.5)
    expect(() => solveDiffusion2D({ ...DEFAULT_DIFFUSION_2D, timeStep: 0.01 })).toThrow(/Unstable time step/)
    expect(() => solveDiffusion2D({ ...DEFAULT_DIFFUSION_2D, width: Number.NaN })).toThrow(/finite positive/)
    expect(() => solveDiffusion2D({ ...DEFAULT_DIFFUSION_2D, columns: 4 })).toThrow(/5 to 121/)
    expect(() => solveDiffusion2D({ ...DEFAULT_DIFFUSION_2D, timeStep: 0 })).toThrow(/finite positive/)
    expect(() =>
      solveDiffusion2D({ ...DEFAULT_DIFFUSION_2D, columns: 100, rows: 100, duration: 3, timeStep: 0.001 }),
    ).toThrow(/too many updates/)
  })
})
