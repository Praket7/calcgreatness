import { describe, expect, it } from 'vitest'
import { approximate, naturalCubicSpline, polynomialInterpolator } from './approximation'

describe('polynomial interpolation and approximation', () => {
  it('interpolates unsorted points exactly and evaluates between them', () => {
    const evaluate = polynomialInterpolator([
      [2, 5],
      [0, 1],
      [1, 2],
    ])
    expect(evaluate(0)).toBeCloseTo(1)
    expect(evaluate(1)).toBeCloseTo(2)
    expect(evaluate(2)).toBeCloseTo(5)
    expect(evaluate(1.5)).toBeCloseTo(3.25)
  })

  it('fits natural cubic spline knots and falls back to a line for two points', () => {
    const spline = naturalCubicSpline([
      [2, 1],
      [-1, 4],
      [0, 0],
      [1, 2],
    ])
    for (const [x, y] of [
      [-1, 4],
      [0, 0],
      [1, 2],
      [2, 1],
    ])
      expect(spline(x)).toBeCloseTo(y)
    expect(
      naturalCubicSpline([
        [0, 1],
        [2, 5],
      ])(1),
    ).toBeCloseTo(3)
  })

  it('returns least squares residuals and rejects duplicate x values', () => {
    const fit = approximate(
      [
        [0, 1],
        [1, 3],
        [2, 5],
        [3, 8],
      ],
      'least-squares',
      1,
    )
    expect(fit.regression?.rSquared).toBeGreaterThan(0.98)
    expect(fit.residuals).toHaveLength(4)
    expect(() =>
      polynomialInterpolator([
        [1, 1],
        [1, 2],
      ]),
    ).toThrow(/distinct x/)
    expect(() => naturalCubicSpline([[0, 0]])).toThrow(/At least 2/)
  })
})
