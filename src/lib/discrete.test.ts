import { describe, expect, it } from 'vitest'
import { createMap, estimateLyapunov, findFixedPoints, iterateMap, sampleBifurcation } from './discrete'

describe('discrete map analysis', () => {
  it('estimates finite-time expansion and contraction along an orbit', () => {
    const expanding = estimateLyapunov((x) => 2 * x, 0.1, 0, 8)
    expect(expanding.exponent).toBeCloseTo(Math.log(2), 5)
    expect(expanding.samples).toBe(8)
    expect(estimateLyapunov((x) => 0.5 * x, 0.1, 0, 8).exponent).toBeCloseTo(Math.log(0.5), 5)
  })

  it('reports zero derivatives as negative infinity and validates sample counts', () => {
    const estimate = estimateLyapunov(() => 3, 0.2, 0, 4)
    expect(estimate.exponent).toBe(Number.NEGATIVE_INFINITY)
    expect(estimate.zeroDerivative).toBe(true)
    expect(() => estimateLyapunov((x) => x, 0, 0, 4, 4)).toThrow(/transient shorter/)
    expect(() => estimateLyapunov((x) => x, 0, 0, 1.5)).toThrow(/1–1,000 iterations/)
  })

  it('iterates a recurrence and rejects unbounded results', () => {
    const orbit = iterateMap(createMap('r*x*(1-x)'), 0.2, 2, 3)
    expect(orbit).toHaveLength(4)
    expect(orbit[1].x).toBeCloseTo(0.32)
    expect(() => iterateMap(createMap('2*x'), 1e12, 2, 2)).toThrow(/grew/)
  })

  it('finds fixed points and classifies their stability', () => {
    const points = findFixedPoints(createMap('r*x*(1-x)'), 2, 0, 1)
    expect(points).toHaveLength(2)
    expect(points[0].x).toBeCloseTo(0, 5)
    expect(points[0].stability).toBe('unstable')
    expect(points[1].x).toBeCloseTo(0.5, 5)
    expect(points[1].stability).toBe('stable')
  })

  it('labels unit-multiplier fixed points as neutral or inconclusive', () => {
    const points = findFixedPoints(createMap('x+(x-0.25)^2'), 2, -1, 1)
    expect(points).toHaveLength(1)
    expect(points[0].stability).toBe('neutral')
  })

  it('samples post-transient states across a parameter range', () => {
    const points = sampleBifurcation(createMap('r*x*(1-x)'), 2.5, 3.5, 11, 80, 10)
    expect(points).toHaveLength(110)
    expect(points[0].r).toBe(2.5)
    expect(points.at(-1)?.r).toBe(3.5)
    expect(() => sampleBifurcation(createMap('x'), 2, 1)).toThrow(/increasing/)
    expect(() => sampleBifurcation(createMap('x'), 0, 1, 2.5)).toThrow(/integer sample counts/)
  })
})
