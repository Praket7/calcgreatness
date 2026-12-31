import { describe, expect, it } from 'vitest'
import {
  estimateCondition,
  projectOntoColumnSpace,
  qrFactor,
  singularValueDecomposition,
} from './linearAlgebra'

const multiply = (a: number[][], b: number[][]) =>
  a.map((row) => b[0].map((_, col) => row.reduce((sum, value, k) => sum + value * b[k][col], 0)))

describe('QR factorization', () => {
  it('factors a rectangular matrix and returns orthogonal Q and matching reconstruction', () => {
    const a = [
      [12, -51],
      [6, 167],
      [-4, 24],
    ]
    const result = qrFactor(a)
    expect(result.q).toHaveLength(3)
    expect(result.q[0]).toHaveLength(3)
    expect(result.r).toHaveLength(3)
    expect(result.r[0]).toHaveLength(2)
    const reconstructed = multiply(result.q, result.r)
    reconstructed.flat().forEach((value, i) => expect(value).toBeCloseTo(a.flat()[i], 10))
    expect(result.orthogonalityError).toBeLessThan(1e-12)
    expect(result.reconstructionError).toBeLessThan(1e-12)
    expect(result.rank).toBe(2)
  })

  it('handles wide, rank-deficient, zero, and very small scaled matrices', () => {
    expect(
      qrFactor([
        [1, 2, 3],
        [4, 5, 6],
      ]).r[0],
    ).toHaveLength(3)
    expect(
      qrFactor([
        [1, 2],
        [2, 4],
      ]).rank,
    ).toBe(1)
    expect(
      qrFactor([
        [0, 1],
        [0, 0],
      ]).rank,
    ).toBe(1)
    expect(
      qrFactor([
        [0, 0],
        [0, 0],
      ]).rank,
    ).toBe(0)
    expect(
      qrFactor([
        [1e-200, 0],
        [0, 1e-200],
      ]).rank,
    ).toBe(2)
  })

  it('rejects invalid shapes and reports arithmetic overflow', () => {
    expect(() => qrFactor([[1, 2], [3]])).toThrow('rectangular')
    expect(() => qrFactor([[Number.NaN]])).toThrow('finite values')
    expect(() =>
      qrFactor([
        [Number.MAX_VALUE, Number.MAX_VALUE],
        [Number.MAX_VALUE, -Number.MAX_VALUE],
      ]),
    ).toThrow('overflowed')
  })
})

describe('norm condition estimates', () => {
  it('computes 1- and infinity-norm condition numbers for identity and a known matrix', () => {
    expect(
      estimateCondition([
        [1, 0],
        [0, 1],
      ]),
    ).toEqual({ norm1: 1, normInfinity: 1, condition1: 1, conditionInfinity: 1 })
    const result = estimateCondition([
      [4, 7],
      [2, 6],
    ])
    expect(result.condition1).toBeCloseTo(14.3, 12)
    expect(result.conditionInfinity).toBeCloseTo(14.3, 12)
  })

  it('rejects rectangular, singular, non-finite, and overflowed calculations', () => {
    expect(() =>
      estimateCondition([
        [1, 2, 3],
        [4, 5, 6],
      ]),
    ).toThrow('square')
    expect(() =>
      estimateCondition([
        [1, 2],
        [2, 4],
      ]),
    ).toThrow('singular')
    expect(() => estimateCondition([[Infinity]])).toThrow('finite values')
    expect(() =>
      estimateCondition([
        [1e200, 0],
        [0, 1e-200],
      ]),
    ).toThrow('singular')
  })
})

describe('singular value decomposition', () => {
  it('reconstructs tall, square, and wide matrices with orthonormal thin factors', () => {
    for (const a of [
      [
        [3, 1],
        [0, 2],
        [1, -1],
      ],
      [
        [1, 2],
        [3, 4],
      ],
      [
        [1, 2, 3],
        [4, 5, 6],
      ],
    ]) {
      const { u, singularValues, vt, reconstructionError, orthogonalityError } = singularValueDecomposition(a)
      const reconstructed = u.map((row) =>
        vt[0].map((_, col) => row.reduce((sum, value, i) => sum + value * singularValues[i] * vt[i][col], 0)),
      )
      reconstructed.flat().forEach((value, i) => expect(value).toBeCloseTo(a.flat()[i], 10))
      expect(reconstructionError).toBeLessThan(1e-12)
      expect(orthogonalityError).toBeLessThan(1e-12)
    }
  })

  it('reports rank deficiency and handles zero matrices without invalid factors', () => {
    const deficient = singularValueDecomposition([
      [1, 2],
      [2, 4],
      [3, 6],
    ])
    expect(deficient.rank).toBe(1)
    expect(deficient.orthogonalityError).toBeLessThan(1e-12)
    expect(deficient.pseudoinverse.flat().every(Number.isFinite)).toBe(true)
    const zero = singularValueDecomposition([
      [0, 0],
      [0, 0],
    ])
    expect(zero.rank).toBe(0)
    expect(zero.singularValues).toEqual([0, 0])
    expect(zero.pseudoinverse).toEqual([
      [0, 0],
      [0, 0],
    ])
  })

  it('satisfies Moore–Penrose identities and projects vectors orthogonally', () => {
    const a = [
      [1, 2],
      [2, 4],
      [0, 0],
    ]
    const { pseudoinverse: p } = singularValueDecomposition(a)
    const ap = multiply(a, p),
      pa = multiply(p, a)
    multiply(ap, a)
      .flat()
      .forEach((x, i) => expect(x).toBeCloseTo(a.flat()[i], 10))
    multiply(pa, p)
      .flat()
      .forEach((x, i) => expect(x).toBeCloseTo(p.flat()[i], 10))
    expect(ap[0][1]).toBeCloseTo(ap[1][0], 10)
    expect(pa[0][1]).toBeCloseTo(pa[1][0], 10)
    const projection = projectOntoColumnSpace(a, [1, 0, 3])
    expect(projection.projection[0]).toBeCloseTo(0.2, 10)
    expect(projection.projection[1]).toBeCloseTo(0.4, 10)
    expect(projection.residual[0] + 2 * projection.residual[1]).toBeCloseTo(0, 10)
    expect(projection.residual[2]).toBeCloseTo(3, 10)
  })

  it('reconstructs rank-deficient wide matrices and returns a minimum-norm least-squares solution', () => {
    const a = [
      [1, 2, 3],
      [2, 4, 6],
    ]
    const result = singularValueDecomposition(a)
    expect(result.rank).toBe(1)
    expect(result.singularValues[1]).toBeLessThanOrEqual(result.tolerance)
    expect(result.reconstructionError).toBeLessThan(1e-12)
    expect(result.pseudoinverse[0][0]).toBeCloseTo(1 / 70, 10)
    expect(result.pseudoinverse[1][0]).toBeCloseTo(2 / 70, 10)
    expect(result.pseudoinverse[2][0]).toBeCloseTo(3 / 70, 10)
    const projection = projectOntoColumnSpace(a, [1, 0])
    expect(projection.coefficients[0]).toBeCloseTo(1 / 70, 10)
    expect(projection.coefficients[1]).toBeCloseTo(2 / 70, 10)
    expect(projection.coefficients[2]).toBeCloseTo(3 / 70, 10)
    expect(projection.projection[0]).toBeCloseTo(1 / 5, 10)
    expect(projection.projection[1]).toBeCloseTo(2 / 5, 10)
    expect(projection.residualNorm).toBeCloseTo(Math.sqrt(4 / 5), 10)
  })

  it('rejects invalid vectors and non-finite matrices', () => {
    expect(() => singularValueDecomposition([[1, Number.NaN]])).toThrow('finite values')
    expect(() => projectOntoColumnSpace([[1], [2]], [1])).toThrow('2 finite values')
  })
})
