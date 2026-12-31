import { describe, expect, it } from 'vitest'
import {
  checkPositiveDefinite,
  multiplyCSR,
  solveConjugateGradient,
  solveJacobi,
  toCSR,
} from './sparseMatrix'

const tridiagonal = toCSR(3, 3, [
  { row: 0, column: 0, value: 4 },
  { row: 0, column: 1, value: -1 },
  { row: 1, column: 0, value: -1 },
  { row: 1, column: 1, value: 4 },
  { row: 1, column: 2, value: -1 },
  { row: 2, column: 1, value: -1 },
  { row: 2, column: 2, value: 3 },
])

describe('compressed sparse matrix workbench', () => {
  it('canonicalizes coordinate input to sorted CSR and combines duplicate entries', () => {
    expect(
      toCSR(2, 3, [
        { row: 1, column: 2, value: 3 },
        { row: 0, column: 2, value: 2 },
        { row: 0, column: 2, value: -0.5 },
        { row: 0, column: 1, value: 0 },
      ]),
    ).toEqual({ rows: 2, columns: 3, values: [1.5, 3], columnIndices: [2, 2], rowPointers: [0, 1, 2] })
    expect(multiplyCSR(tridiagonal, [1, 2, 3])).toEqual([2, 4, 7])
  })

  it('rejects invalid dimensions, coordinates, non-finite values and vector shape', () => {
    expect(() => toCSR(0, 2, [])).toThrow('Dimensions')
    expect(() => toCSR(1, 1, [{ row: 1, column: 0, value: 2 }])).toThrow('inside the matrix')
    expect(() => toCSR(1, 1, [{ row: 0, column: 0, value: Infinity }])).toThrow('finite')
    expect(() =>
      toCSR(1, 1, [
        { row: 0, column: 0, value: Number.MAX_VALUE },
        { row: 0, column: 0, value: Number.MAX_VALUE },
      ]),
    ).toThrow('overflowed')
    expect(() => multiplyCSR(tridiagonal, [1, Number.NaN, 3])).toThrow('finite')
  })

  it('checks positive definiteness from symmetry and Cholesky pivots', () => {
    expect(checkPositiveDefinite(tridiagonal).positiveDefinite).toBe(true)
    expect(
      checkPositiveDefinite(
        toCSR(2, 2, [
          { row: 0, column: 0, value: 1 },
          { row: 0, column: 1, value: 2 },
          { row: 1, column: 1, value: 1 },
        ]),
      ).reason,
    ).toMatch(/not symmetric/)
    expect(
      checkPositiveDefinite(
        toCSR(2, 2, [
          { row: 0, column: 0, value: 1 },
          { row: 1, column: 1, value: -1 },
        ]),
      ).positiveDefinite,
    ).toBe(false)
  })

  it('solves a known SPD system with CG and retains a decreasing residual history', () => {
    const solved = solveConjugateGradient(tridiagonal, [2, 4, 7], { tolerance: 1e-10, maxIterations: 20 })
    expect(solved.converged).toBe(true)
    solved.solution.forEach((value, index) => expect(value).toBeCloseTo([1, 2, 3][index], 9))
    expect(solved.residualHistory[0]).toBe(1)
    expect(solved.residualHistory.at(-1)).toBeLessThan(1e-10)
    expect(solved.iterations).toBe(solved.residualHistory.length - 1)
  })

  it('records Jacobi convergence and reports a valid iteration-limit stop honestly', () => {
    const converged = solveJacobi(tridiagonal, [2, 4, 7], { tolerance: 1e-8, maxIterations: 200 })
    expect(converged.converged).toBe(true)
    expect(converged.solution[0]).toBeCloseTo(1, 6)
    expect(converged.residualHistory.at(-1)).toBeLessThan(converged.residualHistory[0])
    const limited = solveJacobi(tridiagonal, [2, 4, 7], { tolerance: 1e-14, maxIterations: 1 })
    expect(limited.converged).toBe(false)
    expect(limited.iterations).toBe(1)
  })

  it('rejects CG on indefinite matrices, zero Jacobi diagonals and invalid solver limits', () => {
    const indefinite = toCSR(2, 2, [
      { row: 0, column: 0, value: 1 },
      { row: 1, column: 1, value: -1 },
    ])
    expect(() => solveConjugateGradient(indefinite, [1, 1], { tolerance: 1e-6, maxIterations: 10 })).toThrow(
      'positive definite',
    )
    expect(() =>
      solveJacobi(
        toCSR(2, 2, [
          { row: 0, column: 1, value: 1 },
          { row: 1, column: 0, value: 1 },
        ]),
        [1, 1],
        { tolerance: 1e-6, maxIterations: 10 },
      ),
    ).toThrow('diagonal')
    expect(() => solveJacobi(tridiagonal, [1, 2, 3], { tolerance: 1, maxIterations: 10 })).toThrow(
      'Tolerance',
    )
    expect(() => solveJacobi(tridiagonal, [1, 2, 3], { tolerance: 1e-6, maxIterations: 0 })).toThrow(
      'Maximum iterations',
    )
    expect(() =>
      solveConjugateGradient(toCSR(2, 3, []), [1, 2], { tolerance: 1e-6, maxIterations: 10 }),
    ).toThrow('square')
  })
})
