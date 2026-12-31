import { describe, expect, it } from 'vitest'
import { fitSmoothingSpline, selectSmoothingByCrossValidation } from './smoothingSpline'

describe('natural smoothing spline fitting', () => {
  it('interpolates known polynomial samples at zero smoothing strength', () => {
    const points = [-2, -1, 0, 1, 2].map((x) => [x, x * x] as [number, number])
    const fit = fitSmoothingSpline(points, 0)
    for (const [x, y] of points) expect(fit.evaluate(x)).toBeCloseTo(y, 10)
    expect(fit.rmse).toBeCloseTo(0, 10)
    expect(fit.evaluate(-2.1)).toBeNaN()
    expect(fit.evaluate(2.1)).toBeNaN()
  })

  it('recovers a smooth sine curve from dense samples inside its bounded domain', () => {
    const points = Array.from({ length: 21 }, (_, i) => {
      const x = (i / 20) * Math.PI * 2
      return [x, Math.sin(x)] as [number, number]
    })
    const fit = fitSmoothingSpline(points, 1e-6)
    const error = Math.sqrt(
      Array.from({ length: 101 }, (_, i) => {
        const x = (i / 100) * Math.PI * 2
        return (fit.evaluate(x) - Math.sin(x)) ** 2
      }).reduce((sum, value) => sum + value, 0) / 101,
    )
    expect(error).toBeLessThan(0.002)
    expect(fit.evaluate(0)).toBeCloseTo(0, 2)
  })

  it('reduces response to noisy points as smoothing increases', () => {
    const points: [number, number][] = [
      [0, 0],
      [1, 1.8],
      [2, 1.7],
      [3, 3.2],
      [4, 3.9],
      [5, 5.4],
    ]
    const close = fitSmoothingSpline(points, 0.001)
    const smooth = fitSmoothingSpline(points, 1000)
    expect(smooth.rmse).toBeGreaterThan(close.rmse)
    expect(smooth.points).toHaveLength(points.length)
  })

  it('selects a finite candidate with leave one out cross validation', () => {
    const points: [number, number][] = [
      [0, 0.08],
      [0.5, 0.46],
      [1, 0.79],
      [1.5, 0.92],
      [2, 0.88],
      [2.5, 0.62],
      [3, 0.13],
      [3.5, -0.37],
      [4, -0.78],
      [4.5, -0.94],
      [5, -0.91],
      [5.5, -0.62],
      [6, -0.2],
    ]
    const result = selectSmoothingByCrossValidation(points)
    expect(result.lambda).toBeGreaterThanOrEqual(0)
    expect(Number.isFinite(result.score)).toBe(true)
    expect(result.candidates).toHaveLength(12)
  })

  it('rejects nonfinite data, duplicate x values, and invalid smoothing strengths', () => {
    expect(() =>
      fitSmoothingSpline(
        [
          [0, 0],
          [1, Number.NaN],
          [2, 2],
        ],
        0,
      ),
    ).toThrow(/finite/)
    expect(() =>
      fitSmoothingSpline(
        [
          [0, 0],
          [1, 1],
          [1, 2],
        ],
        0,
      ),
    ).toThrow(/distinct/)
    expect(() =>
      fitSmoothingSpline(
        [
          [0, 0],
          [1, 1],
          [2, 2],
        ],
        -1,
      ),
    ).toThrow(/between/)
    expect(() =>
      selectSmoothingByCrossValidation([
        [0, 0],
        [1, 1],
        [2, 2],
      ]),
    ).toThrow(/between 4 and 200/)
  })
})
