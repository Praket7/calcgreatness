import { describe, expect, it } from 'vitest'
import { contourSegments, evaluateObjective, minimize2D } from './multivariableOptimization'

describe('two-variable gradient descent', () => {
  it('checks the known minimum of an anisotropic quadratic with each method', () => {
    const expression = '(x - 1)^2 + 2*(y + 2)^2'
    for (const method of ['gradient', 'momentum', 'adam'] as const) {
      const result = minimize2D(
        expression,
        { x: 4, y: 3 },
        { method, learningRate: method === 'gradient' ? 0.08 : 0.08, maxIterations: 2000, tolerance: 1e-4 },
      )
      expect(result.converged, method).toBe(true)
      expect(result.path.at(-1)?.x).toBeCloseTo(1, 2)
      expect(result.path.at(-1)?.y).toBeCloseTo(-2, 2)
      expect(result.path.at(-1)?.value).toBeCloseTo(0, 4)
    }
  })

  it('reaches the selected local minimum of Himmelblau from a nearby start', () => {
    const result = minimize2D(
      '(x^2 + y - 11)^2 + (x + y^2 - 7)^2',
      { x: 3, y: 2 },
      { method: 'adam', learningRate: 0.04, tolerance: 1e-5 },
    )
    expect(result.converged).toBe(true)
    expect(result.path.at(-1)?.x).toBeCloseTo(3, 2)
    expect(result.path.at(-1)?.y).toBeCloseTo(2, 2)
    expect(result.path.at(-1)?.value).toBeCloseTo(0, 5)
  })

  it('reports iteration limits and rejects invalid values and expressions', () => {
    expect(minimize2D('x^2 + y^2', { x: 8, y: -4 }, { learningRate: 0.01, maxIterations: 1 }).reason).toBe(
      'iteration-limit',
    )
    expect(() => minimize2D('x^2+y^2', { x: 0, y: 0 }, { learningRate: 0 })).toThrow(/positive learning rate/)
    expect(() => minimize2D('x^2+z^2', { x: 1, y: 1 })).toThrow(/undefined/)
    expect(evaluateObjective('x^2 + y^2', 2, 3)).toBe(13)
    expect(() => evaluateObjective('sqrt(x)+y', -1, 0)).toThrow(/finite/)
  })

  it('keeps a finite diagnostic point when descent exceeds the numerical range', () => {
    const result = minimize2D('x^2 + y^2', { x: 1e13, y: 0 })
    expect(result.reason).toBe('diverged')
    expect(result.path.at(-1)?.x).toBe(1e13)
    expect(Number.isFinite(result.path.at(-1)?.value)).toBe(true)
  })

  it('makes finite contour segments inside bounds', () => {
    const segments = contourSegments('x^2 + y^2', [-2, 2], 6, 16)
    expect(segments.length).toBeGreaterThan(20)
    expect(segments.every((segment) => segment.points.flat().every(Number.isFinite))).toBe(true)
    expect(() => contourSegments('x^2+y^2', [2, -2])).toThrow(/Invalid contour/)
  })
})
