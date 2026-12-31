/** P1 finite elements for -u'' = 2 on [0, 1], with u(0) = u(1) = 0. */
export const MAX_FEM_ELEMENTS = 512

export interface FEMResult {
  elements: number
  nodes: { x: number; value: number; exact: number }[]
  l2Error: number
  h1SemiError: number
  maxNodalError: number
}

function exact(x: number) {
  return x * (1 - x)
}

export function solvePoissonFEM(elements: number): FEMResult {
  if (!Number.isInteger(elements) || elements < 1 || elements > MAX_FEM_ELEMENTS) {
    throw new Error(`Choose an integer mesh with 1 to ${MAX_FEM_ELEMENTS} elements.`)
  }

  const h = 1 / elements
  // Each linear element contributes (1/h) [[1,-1],[-1,1]] and
  // the exact load integral for f=2 is h at each local node.
  const count = elements - 1
  const diagonal = Array<number>(count).fill(2 / h)
  const rhs = Array<number>(count).fill(2 * h)
  const offDiagonal = -1 / h

  // Thomas algorithm for the symmetric tridiagonal interior system.
  for (let i = 1; i < count; i++) {
    const factor = offDiagonal / diagonal[i - 1]
    diagonal[i] -= factor * offDiagonal
    rhs[i] -= factor * rhs[i - 1]
  }
  const interior = Array<number>(count).fill(0)
  if (count > 0) {
    interior[count - 1] = rhs[count - 1] / diagonal[count - 1]
    for (let i = count - 2; i >= 0; i--) interior[i] = (rhs[i] - offDiagonal * interior[i + 1]) / diagonal[i]
  }
  const values = [0, ...interior, 0]
  const nodes = values.map((value, i) => {
    const x = i / elements
    return { x, value, exact: exact(x) }
  })

  // Three point Gauss-Legendre quadrature exactly integrates the quartic
  // squared interpolation error (and the quadratic derivative error).
  const gauss: [number, number][] = [
    [-Math.sqrt(3 / 5), 5 / 9],
    [0, 8 / 9],
    [Math.sqrt(3 / 5), 5 / 9],
  ]
  let l2Squared = 0
  let h1Squared = 0
  for (let e = 0; e < elements; e++) {
    const x0 = e * h,
      slope = (values[e + 1] - values[e]) / h
    for (const [xi, weight] of gauss) {
      const x = x0 + (h * (xi + 1)) / 2
      const error = values[e] + (x - x0) * slope - exact(x)
      const derivativeError = slope - (1 - 2 * x)
      l2Squared += (h / 2) * weight * error * error
      h1Squared += (h / 2) * weight * derivativeError * derivativeError
    }
  }
  return {
    elements,
    nodes,
    l2Error: Math.sqrt(l2Squared),
    h1SemiError: Math.sqrt(h1Squared),
    maxNodalError: Math.max(...nodes.map((node) => Math.abs(node.value - node.exact))),
  }
}

export function refinePoissonFEM(elements: number, levels = 4): FEMResult[] {
  if (!Number.isInteger(levels) || levels < 1 || levels > 8)
    throw new Error('Choose 1 to 8 refinement levels.')
  const results: FEMResult[] = []
  for (let level = 0; level < levels; level++) {
    const count = elements * 2 ** level
    if (!Number.isSafeInteger(count) || count > MAX_FEM_ELEMENTS) {
      throw new Error(
        `Refinement exceeds the ${MAX_FEM_ELEMENTS}-element limit. Choose a smaller starting mesh.`,
      )
    }
    results.push(solvePoissonFEM(count))
  }
  return results
}
