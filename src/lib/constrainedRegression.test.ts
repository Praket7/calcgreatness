import { describe, expect, it } from 'vitest'
import { fitConstrainedPolynomial } from './constrainedRegression'

describe('equality-constrained polynomial least squares', () => {
  it('fits the remaining directions while honoring coefficient equalities', () => {
    const points: [number, number][] = [
      [-2, -3],
      [-1, -1],
      [0, 1],
      [1, 3],
      [2, 5],
    ]
    const fit = fitConstrainedPolynomial(points, 1, [{ coefficients: [1, 0], value: 1 }])
    expect(fit.coefficients[0]).toBeCloseTo(1, 12)
    expect(fit.coefficients[1]).toBeCloseTo(4, 12) // normalized basis t=x/2
    expect(fit.weightedSse).toBeCloseTo(0)
    expect(fit.constraintRank).toBe(1)
    expect(fit.designRank).toBe(1)
    expect(fit.degreesOfFreedom).toBe(4)
  })

  it('supports multiple constraints, redundant consistent rows, and weighted data', () => {
    const fit = fitConstrainedPolynomial(
      [
        [0, 2],
        [1, 4],
        [2, 6],
        [3, 8],
      ],
      1,
      [
        { coefficients: [1, 0], value: 5 },
        { coefficients: [2, 0], value: 10 },
      ],
      [1, 2, 1, 1],
    )
    expect(fit.coefficients[0]).toBeCloseTo(5)
    expect(fit.coefficients[1]).toBeCloseTo(3)
    expect(fit.constraintRank).toBe(1)
    expect(fit.residuals).toHaveLength(4)
  })

  it('allows constraints to identify every coefficient even when x values repeat', () => {
    const fit = fitConstrainedPolynomial(
      [
        [2, 4],
        [2, 5],
      ],
      1,
      [
        { coefficients: [1, 0], value: 4 },
        { coefficients: [0, 1], value: 3 },
      ],
    )
    expect(fit.designRank).toBe(0)
    expect(fit.coefficients).toEqual([4, 3])
    expect(fit.weightedSse).toBeCloseTo(1)
  })

  it('distinguishes inconsistent constraints from rank-deficient data directions', () => {
    expect(() =>
      fitConstrainedPolynomial(
        [
          [0, 1],
          [1, 2],
          [2, 3],
        ],
        1,
        [
          { coefficients: [1, 0], value: 1 },
          { coefficients: [1, 0], value: 2 },
        ],
      ),
    ).toThrow(/inconsistent/)
    expect(() =>
      fitConstrainedPolynomial(
        [
          [0, 1],
          [0, 2],
          [0, 3],
        ],
        1,
        [{ coefficients: [1, 0], value: 1 }],
      ),
    ).toThrow(/[Rr]ank deficient/)
  })

  it('rejects malformed constraints, bad weights, and too few observations', () => {
    expect(() =>
      fitConstrainedPolynomial(
        [
          [0, 1],
          [1, 2],
        ],
        1,
        [],
      ),
    ).toThrow(/at least one equality/)
    expect(() =>
      fitConstrainedPolynomial(
        [
          [0, 1],
          [1, 2],
        ],
        1,
        [{ coefficients: [1], value: 1 }],
      ),
    ).toThrow(/needs 2 finite coefficients/)
    expect(() =>
      fitConstrainedPolynomial(
        [
          [0, 1],
          [1, 2],
        ],
        1,
        [{ coefficients: [1, 0], value: 1 }],
        [1, -1],
      ),
    ).toThrow(/non-negative/)
    expect(() => fitConstrainedPolynomial([[0, 1]], 1, [{ coefficients: [1, 0], value: 1 }])).toThrow(
      /[Rr]ank deficient/,
    )
  })
})
