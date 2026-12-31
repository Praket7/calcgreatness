import { describe, expect, it } from 'vitest'
import { compileRows } from './plots'
import { fitHuberPolynomial, fitPolynomial, fitWeightedPolynomial, regressionExpression } from './regression'
import { DEFAULT_SETTINGS } from './types'

describe('polynomial regression', () => {
  it('fits linear data and emits an expression accepted by the graph compiler', () => {
    const result = fitPolynomial(
      [
        [-2, -3],
        [-1, -1],
        [0, 1],
        [1, 3],
      ],
      1,
    )
    expect(result.rSquared).toBeCloseTo(1)
    expect(result.residuals.every(([, residual]) => Math.abs(residual) < 1e-10)).toBe(true)
    const expression = regressionExpression(result)
    const program = compileRows(
      [
        {
          id: 'fit',
          kind: 'expression',
          latex: expression,
          expr: expression,
          color: '#000000',
          visible: true,
        },
      ],
      DEFAULT_SETTINGS,
    )
    expect(program.rows[0].error).toBeUndefined()
    expect(program.plots[0]?.kind).toBe('explicit')
    if (program.plots[0]?.kind === 'explicit') expect(program.plots[0].fn(2)).toBeCloseTo(5)
  })

  it('fits a quadratic and reports its residuals', () => {
    const result = fitPolynomial(
      [
        [-2, 15],
        [-1, 6],
        [0, 1],
        [1, 0],
        [2, 3],
      ],
      2,
    )
    expect(result.rSquared).toBeCloseTo(1)
    expect(result.residuals.map(([, residual]) => residual)).toEqual(
      expect.arrayContaining([expect.closeTo(0, 9)]),
    )
  })

  it('rejects too few points and rank deficient x values safely', () => {
    expect(() =>
      fitPolynomial(
        [
          [1, 2],
          [1, 3],
          [1, 4],
        ],
        1,
      ),
    ).toThrow(/distinct x values/)
    expect(() =>
      fitPolynomial(
        [
          [0, 1],
          [0, 2],
          [1, 3],
        ],
        2,
      ),
    ).toThrow(/do not support/)
    expect(() => fitPolynomial([[0, 1]], 1)).toThrow(/at least 2/)
  })

  it('ignores non-finite points and rejects non-finite fit output', () => {
    expect(
      fitPolynomial(
        [
          [0, 1],
          [1, 3],
          [2, 5],
          [NaN, 4],
        ],
        1,
      ).rSquared,
    ).toBeCloseTo(1)
    expect(
      fitPolynomial(
        [
          [0, 1],
          [1, Infinity],
          [2, 3],
        ],
        1,
      ).residuals,
    ).toHaveLength(2)
  })

  it('keeps constant response data finite and preserves small coefficients in overlays', () => {
    expect(
      fitPolynomial(
        [
          [0, 4],
          [1, 4],
          [2, 4],
        ],
        1,
      ).rSquared,
    ).toBe(1)
    const result = fitPolynomial(
      [
        [0, 0],
        [1, 1e-15],
        [2, 2e-15],
      ],
      1,
    )
    expect(regressionExpression(result)).toContain('e-15')
  })

  it('centers large same-sign x values without overflowing the midpoint', () => {
    const result = fitPolynomial(
      [
        [1e308, 0],
        [1.1e308, 1],
        [1.2e308, 2],
      ],
      1,
    )
    expect(result.center / 1.1e308).toBeCloseTo(1, 14)
    expect(result.scale / 1e307).toBeCloseTo(1, 14)
    expect(result.residuals.every(([, residual]) => Math.abs(residual) < 1e-12)).toBe(true)
  })

  it('uses non-negative relative weights and validates their count and range', () => {
    const points: [number, number][] = [
      [0, 0],
      [1, 2],
      [2, 4],
      [3, 40],
    ]
    const plain = fitPolynomial(points, 1)
    const weighted = fitWeightedPolynomial(points, 1, [1, 1, 1, 0])
    expect(weighted.coefficients[1] / weighted.scale).toBeCloseTo(2, 10)
    expect(Math.abs(weighted.coefficients[0])).toBeCloseTo(2, 10)
    expect(Math.abs(weighted.coefficients[0])).toBeLessThan(Math.abs(plain.coefficients[0]))
    expect(() => fitWeightedPolynomial(points, 1, [1, 1])).toThrow(/one weight/)
    expect(() => fitWeightedPolynomial(points, 1, [1, -1, 1, 1])).toThrow(/non-negative/)
    expect(() => fitWeightedPolynomial(points, 1, [0, 0, 1, 1])).not.toThrow()
    expect(() => fitWeightedPolynomial(points, 1, [0, 0, 0, 0])).toThrow(/positive weight/)
  })

  it('downweights a high outlier with Huber IRLS and identifies it for review', () => {
    const points: [number, number][] = [
      [-4, -7.1],
      [-3, -4.9],
      [-2, -3.2],
      [-1, -0.8],
      [0, 1.1],
      [1, 3.2],
      [2, 4.8],
      [3, 7.1],
      [4, 17.5],
      [5, 11.2],
    ]
    const ordinary = fitPolynomial(points, 1)
    const robust = fitHuberPolynomial(points, 1)
    expect(robust.converged).toBe(true)
    expect(robust.iterations).toBeGreaterThan(1)
    expect(robust.coefficients[1] / robust.scale).toBeCloseTo(2, 1)
    expect(robust.robustWeights[8]).toBeLessThan(0.4)
    expect(robust.outlierFlags[8]).toBe(true)
    expect(robust.outlierFlags.filter(Boolean).length).toBeGreaterThanOrEqual(1)
    expect(Math.abs(robust.coefficients[1] / robust.scale - 2)).toBeLessThan(
      Math.abs(ordinary.coefficients[1] / ordinary.scale - 2),
    )
  })

  it('ignores non-finite rows without shifting robust diagnostics and rejects bad tuning', () => {
    const robust = fitHuberPolynomial(
      [
        [0, 0],
        [1, 2],
        [2, 4],
        [NaN, 10],
      ],
      1,
    )
    expect(robust.robustWeights).toHaveLength(4)
    expect(robust.robustWeights[3]).toBe(0)
    expect(Number.isNaN(robust.standardizedResiduals[3])).toBe(true)
    expect(() =>
      fitHuberPolynomial(
        [
          [0, 0],
          [1, 1],
        ],
        1,
        undefined,
        Infinity,
      ),
    ).toThrow(/positive finite/)
  })
})
