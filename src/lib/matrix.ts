import { eigs } from 'mathjs'

export type Matrix = number[][]
export type MatrixOperation =
  'add' | 'subtract' | 'multiply' | 'transpose' | 'determinant' | 'inverse' | 'rref' | 'eigen'
export interface MatrixStep {
  explanation: string
  matrix: Matrix
}
export interface EigenPair {
  value: number | { re: number; im: number }
  vector: (number | { re: number; im: number })[]
}
export const MAX_MATRIX_DIMENSION = 8

export function validateMatrix(matrix: Matrix): Matrix {
  if (
    !Array.isArray(matrix) ||
    matrix.length < 1 ||
    matrix.length > MAX_MATRIX_DIMENSION ||
    !Array.isArray(matrix[0]) ||
    matrix[0].length < 1 ||
    matrix[0].length > MAX_MATRIX_DIMENSION ||
    matrix.some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== matrix[0].length ||
        row.some((value) => !Number.isFinite(value)),
    )
  ) {
    throw new Error(
      `Enter a rectangular matrix with 1–${MAX_MATRIX_DIMENSION} rows and columns and finite values.`,
    )
  }
  return matrix.map((row) => [...row])
}

const square = (matrix: Matrix) => {
  if (matrix.length !== matrix[0].length) throw new Error('This operation requires a square matrix.')
}
const sameSize = (a: Matrix, b: Matrix) => {
  if (a.length !== b.length || a[0].length !== b[0].length)
    throw new Error('Both matrices must have the same dimensions.')
}
const clean = (value: number) => (Math.abs(value) <= Number.EPSILON * 8 ? 0 : value)

export function rowReduce(input: Matrix): MatrixStep[] {
  const matrix = validateMatrix(input)
  const steps: MatrixStep[] = [
    { explanation: 'Start with the input matrix.', matrix: matrix.map((row) => [...row]) },
  ]
  const rows = matrix.length,
    cols = matrix[0].length
  let pivotRow = 0
  for (let col = 0; col < cols && pivotRow < rows; col++) {
    let best = pivotRow
    for (let row = pivotRow + 1; row < rows; row++)
      if (Math.abs(matrix[row][col]) > Math.abs(matrix[best][col])) best = row
    const scale = Math.max(...matrix.slice(pivotRow).map((row) => Math.abs(row[col])))
    if (scale === 0 || Math.abs(matrix[best][col]) <= Number.EPSILON * scale * Math.max(rows, cols) * 8)
      continue
    if (best !== pivotRow) {
      ;[matrix[best], matrix[pivotRow]] = [matrix[pivotRow], matrix[best]]
      steps.push({
        explanation: `Swap row ${pivotRow + 1} with row ${best + 1}.`,
        matrix: matrix.map((row) => [...row]),
      })
    }
    const pivot = matrix[pivotRow][col]
    if (Math.abs(pivot - 1) > 1e-12) {
      matrix[pivotRow] = matrix[pivotRow].map((value) => clean(value / pivot))
      steps.push({
        explanation: `Divide row ${pivotRow + 1} by ${pivot}.`,
        matrix: matrix.map((row) => [...row]),
      })
    }
    for (let row = 0; row < rows; row++) {
      const rowScale = Math.max(...matrix[row].map(Math.abs))
      if (
        row === pivotRow ||
        Math.abs(matrix[row][col]) <= Number.EPSILON * rowScale * Math.max(rows, cols) * 8
      )
        continue
      const factor = matrix[row][col]
      matrix[row] = matrix[row].map((value, index) => clean(value - factor * matrix[pivotRow][index]))
      steps.push({
        explanation: `Row ${row + 1} ← row ${row + 1} − (${factor}) × row ${pivotRow + 1}.`,
        matrix: matrix.map((line) => [...line]),
      })
    }
    pivotRow++
  }
  if (steps.length === 1)
    steps.push({
      explanation: 'No pivots were needed; the matrix is already reduced.',
      matrix: matrix.map((row) => [...row]),
    })
  return steps
}

export function operateMatrix(
  aInput: Matrix,
  operation: MatrixOperation,
  bInput?: Matrix,
): Matrix | number | MatrixStep[] | EigenPair[] {
  const a = validateMatrix(aInput)
  if (operation === 'eigen') {
    square(a)
    try {
      const result = eigs(a, { precision: 1e-12 })
      return result.eigenvectors.map(({ value, vector }) => ({
        value: value as EigenPair['value'],
        vector: vector as unknown as EigenPair['vector'],
      }))
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      throw new Error(
        message.includes('converg')
          ? 'Eigenvalue calculation did not converge. Try a smaller or better-conditioned matrix.'
          : message || 'Unable to calculate eigenvalues for this matrix.',
      )
    }
  }
  if (operation === 'transpose') return a[0].map((_, col) => a.map((row) => row[col]))
  if (operation === 'rref') return rowReduce(a)
  if (operation === 'determinant' || operation === 'inverse') {
    square(a)
    if (operation === 'determinant') {
      const work = a.map((row) => [...row])
      let det = 1
      for (let col = 0; col < work.length; col++) {
        let pivot = col
        for (let row = col + 1; row < work.length; row++)
          if (Math.abs(work[row][col]) > Math.abs(work[pivot][col])) pivot = row
        const scale = Math.max(...work.slice(col).map((row) => Math.abs(row[col])))
        if (scale === 0 || Math.abs(work[pivot][col]) <= Number.EPSILON * scale * work.length * 8) return 0
        if (pivot !== col) {
          ;[work[pivot], work[col]] = [work[col], work[pivot]]
          det = -det
        }
        const value = work[col][col]
        det *= value
        for (let row = col + 1; row < work.length; row++) {
          const factor = work[row][col] / value
          for (let j = col + 1; j < work.length; j++) work[row][j] -= factor * work[col][j]
        }
      }
      return det
    }
    const augmented = a.map((row, i) => [...row, ...row.map((_, j) => +(i === j))])
    const reduced = rowReduce(augmented).at(-1)!.matrix
    if (
      reduced.some((row, i) => row.slice(0, a.length).some((value, j) => Math.abs(value - +(i === j)) > 1e-9))
    )
      throw new Error('This matrix is singular and has no inverse.')
    return reduced.map((row) => row.slice(a.length))
  }
  if (!bInput) throw new Error('Enter a second matrix for this operation.')
  const b = validateMatrix(bInput)
  if (operation === 'add' || operation === 'subtract') {
    sameSize(a, b)
    return a.map((row, i) => row.map((value, j) => value + (operation === 'add' ? b[i][j] : -b[i][j])))
  }
  if (a[0].length !== b.length)
    throw new Error('Matrix A columns must match matrix B rows for multiplication.')
  return a.map((row) => b[0].map((_, col) => row.reduce((sum, value, i) => sum + value * b[i][col], 0)))
}
