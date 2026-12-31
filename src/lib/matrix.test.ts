import { describe, expect, it } from 'vitest'
import { MAX_MATRIX_DIMENSION, operateMatrix, rowReduce, validateMatrix } from './matrix'

describe('matrix workspace operations', () => {
  it('adds, subtracts, multiplies, transposes, and calculates determinants', () => {
    expect(
      operateMatrix(
        [
          [1, 2],
          [3, 4],
        ],
        'add',
        [
          [5, 6],
          [7, 8],
        ],
      ),
    ).toEqual([
      [6, 8],
      [10, 12],
    ])
    expect(
      operateMatrix(
        [
          [1, 2],
          [3, 4],
        ],
        'subtract',
        [
          [5, 6],
          [7, 8],
        ],
      ),
    ).toEqual([
      [-4, -4],
      [-4, -4],
    ])
    expect(
      operateMatrix(
        [
          [1, 2, 3],
          [4, 5, 6],
        ],
        'multiply',
        [
          [7, 8],
          [9, 10],
          [11, 12],
        ],
      ),
    ).toEqual([
      [58, 64],
      [139, 154],
    ])
    expect(
      operateMatrix(
        [
          [1, 2, 3],
          [4, 5, 6],
        ],
        'transpose',
      ),
    ).toEqual([
      [1, 4],
      [2, 5],
      [3, 6],
    ])
    expect(
      operateMatrix(
        [
          [1, 2],
          [3, 4],
        ],
        'determinant',
      ),
    ).toBeCloseTo(-2)
  })

  it('inverts nonsingular matrices and rejects singular ones', () => {
    const inverse = operateMatrix(
      [
        [4, 7],
        [2, 6],
      ],
      'inverse',
    ) as number[][]
    expect(inverse[0][0]).toBeCloseTo(0.6)
    expect(inverse[0][1]).toBeCloseTo(-0.7)
    expect(inverse[1][0]).toBeCloseTo(-0.2)
    expect(inverse[1][1]).toBeCloseTo(0.4)
    expect(() =>
      operateMatrix(
        [
          [1, 2],
          [2, 4],
        ],
        'inverse',
      ),
    ).toThrow('singular')
  })

  it('calculates real eigenpairs and complex eigenvalues with eigenvectors', () => {
    const diagonal = operateMatrix(
      [
        [2, 0],
        [0, 3],
      ],
      'eigen',
    ) as { value: number; vector: number[] }[]
    expect(diagonal.map((pair) => pair.value)).toEqual([2, 3])
    expect(diagonal.map((pair) => pair.vector)).toEqual([
      [1, 0],
      [0, 1],
    ])
    const rotation = operateMatrix(
      [
        [0, -1],
        [1, 0],
      ],
      'eigen',
    ) as { value: { re: number; im: number }; vector: unknown[] }[]
    expect(rotation.map((pair) => pair.value.im)).toEqual([1, -1])
    expect(rotation.every((pair) => pair.vector.length === 2)).toBe(true)
  })

  it('reports a single independent eigenvector for a defective matrix and requires square input', () => {
    expect(
      operateMatrix(
        [
          [1, 1],
          [0, 1],
        ],
        'eigen',
      ),
    ).toHaveLength(1)
    expect(() =>
      operateMatrix(
        [
          [1, 2, 3],
          [4, 5, 6],
        ],
        'eigen',
      ),
    ).toThrow('square')
  })

  it('supports eigenvalue analysis through the workspace dimension limit', () => {
    const diagonal = Array.from({ length: MAX_MATRIX_DIMENSION }, (_, row) =>
      Array.from({ length: MAX_MATRIX_DIMENSION }, (_, col) => (row === col ? row + 1 : 0)),
    )
    const pairs = operateMatrix(diagonal, 'eigen') as { value: number }[]
    expect(pairs).toHaveLength(MAX_MATRIX_DIMENSION)
    expect(pairs.map((pair) => pair.value).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('returns RREF and a sequence of explanatory elementary row operations', () => {
    const steps = rowReduce([
      [0, 2, 4],
      [1, 1, 3],
    ])
    expect(steps.at(-1)?.matrix).toEqual([
      [1, 0, 1],
      [0, 1, 2],
    ])
    expect(steps.map((step) => step.explanation)).toContain('Swap row 1 with row 2.')
    expect(steps.length).toBeGreaterThan(2)
  })

  it('handles rank-deficient and all-zero rectangular matrices', () => {
    expect(
      rowReduce([
        [1, 2, 3],
        [2, 4, 6],
      ]).at(-1)?.matrix,
    ).toEqual([
      [1, 2, 3],
      [0, 0, 0],
    ])
    expect(
      rowReduce([
        [0, 0],
        [0, 0],
      ]).at(-1)?.matrix,
    ).toEqual([
      [0, 0],
      [0, 0],
    ])
  })

  it('applies size, rectangular shape, finite-value, and operation compatibility limits', () => {
    expect(MAX_MATRIX_DIMENSION).toBe(8)
    expect(() => validateMatrix(Array.from({ length: 9 }, () => [1]))).toThrow('1–8')
    expect(() => validateMatrix([[1, 2], [3]])).toThrow('rectangular')
    expect(() => validateMatrix([[Number.NaN]])).toThrow('finite values')
    expect(() => operateMatrix([[1, 2]], 'add', [[1], [2]])).toThrow('same dimensions')
    expect(() => operateMatrix([[1, 2]], 'multiply', [[1, 2]])).toThrow('columns must match')
    expect(() =>
      operateMatrix(
        [
          [1, 2, 3],
          [4, 5, 6],
        ],
        'determinant',
      ),
    ).toThrow('square')
  })

  it('uses relative pivot thresholds for very small finite entries', () => {
    expect(
      operateMatrix(
        [
          [1e-200, 0],
          [0, 1e-200],
        ],
        'determinant',
      ),
    ).toBe(0)
    expect(
      rowReduce([
        [1e-200, 0],
        [0, 1e-200],
      ]).at(-1)?.matrix,
    ).toEqual([
      [1, 0],
      [0, 1],
    ])
    expect(
      operateMatrix(
        [
          [1e20, 0],
          [0, 1],
        ],
        'determinant',
      ),
    ).toBe(1e20)
  })

  it('eliminates small but meaningful entries relative to their row scale', () => {
    expect(
      rowReduce([
        [1, 1],
        [1e-13, 2e-13],
      ]).at(-1)?.matrix,
    ).toEqual([
      [1, 0],
      [0, 1],
    ])
  })
})
