import type { Network } from './graphTheory'

export type LaplacianKind = 'combinatorial' | 'normalized'
export type SpectralMode = { value: number; vector: number[] }
export type GraphSpectrum = { components: string[][]; modes: SpectralMode[] }

/** Jacobi diagonalization for the real symmetric Laplacian of an undirected weighted graph. */
export function analyzeGraphSpectrum(network: Network, kind: LaplacianKind = 'combinatorial'): GraphSpectrum {
  const n = network.nodes.length
  if (n === 0) throw new Error('Add at least one node to analyze the graph.')
  if (n > 80) throw new Error('Spectral analysis supports up to 80 nodes at a time.')
  const ids = network.nodes.map((node) => node.id)
  if (ids.some((id) => !id) || new Set(ids).size !== n)
    throw new Error('Every node must have a unique, non-empty id.')
  const index = new Map(ids.map((id, i) => [id, i]))
  const adjacency = Array.from({ length: n }, () => Array<number>(n).fill(0))
  const seen = new Set<string>()
  for (const edge of network.edges) {
    const a = index.get(edge.from),
      b = index.get(edge.to)
    if (a === undefined || b === undefined) throw new Error('Every connection must join nodes in this graph.')
    if (a === b) throw new Error('Self-connections are not supported by this analysis.')
    if (!Number.isFinite(edge.weight) || edge.weight < 0)
      throw new Error('Connection weights must be finite and non-negative.')
    const key = a < b ? `${a}:${b}` : `${b}:${a}`
    if (seen.has(key)) throw new Error('Parallel connections are not supported; combine their weights first.')
    seen.add(key)
    adjacency[a]![b] = edge.weight
    adjacency[b]![a] = edge.weight
  }
  const degrees = adjacency.map((row) => row.reduce((sum, weight) => sum + weight, 0))
  if (degrees.some((degree) => !Number.isFinite(degree)))
    throw new Error('Total connection weight is too large for finite-precision analysis.')
  const matrix = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      if (i === j) return kind === 'combinatorial' ? degrees[i]! : degrees[i]! > 0 ? 1 : 0
      if (kind === 'combinatorial') return -adjacency[i]![j]!
      return degrees[i]! > 0 && degrees[j]! > 0
        ? -(adjacency[i]![j]! / Math.sqrt(degrees[i]!)) / Math.sqrt(degrees[j]!)
        : 0
    }),
  )
  const vectors: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  )
  const maxIterations = Math.max(1, 80 * n * n)
  for (let iteration = 0; iteration < maxIterations; iteration++) {
    let p = 0,
      q = 0,
      largest = 0
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const candidate = Math.abs(matrix[i]![j]!)
        if (candidate > largest) {
          largest = candidate
          p = i
          q = j
        }
      }
    const scale = Math.max(...matrix.map((row, i) => Math.abs(row[i]!)))
    if (largest <= 1e-13 * scale) break
    if (iteration === maxIterations - 1) throw new Error('The eigensolver did not converge for this graph.')
    const app = matrix[p]![p]!,
      aqq = matrix[q]![q]!,
      apq = matrix[p]![q]!
    const tau = (aqq - app) / (2 * apq)
    const t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau))
    const c = 1 / Math.sqrt(1 + t * t),
      s = t * c
    matrix[p]![p] = app - t * apq
    matrix[q]![q] = aqq + t * apq
    matrix[p]![q] = 0
    matrix[q]![p] = 0
    for (let k = 0; k < n; k++)
      if (k !== p && k !== q) {
        const akp = matrix[k]![p]!,
          akq = matrix[k]![q]!
        matrix[k]![p] = c * akp - s * akq
        matrix[p]![k] = matrix[k]![p]!
        matrix[k]![q] = s * akp + c * akq
        matrix[q]![k] = matrix[k]![q]!
      }
    for (let k = 0; k < n; k++) {
      const vkp = vectors[k]![p]!,
        vkq = vectors[k]![q]!
      vectors[k]![p] = c * vkp - s * vkq
      vectors[k]![q] = s * vkp + c * vkq
    }
  }
  const modes = Array.from({ length: n }, (_, column) => {
    const vector = vectors.map((row) => row[column]!)
    const pivot = vector.reduce((best, value, i) => (Math.abs(value) > Math.abs(vector[best]!) ? i : best), 0)
    if (vector[pivot]! < 0)
      vector.forEach((value, i) => {
        vector[i] = -value
      })
    return { value: matrix[column]![column]!, vector }
  }).sort((a, b) => a.value - b.value)
  if (
    modes.some((mode) => !Number.isFinite(mode.value) || mode.vector.some((value) => !Number.isFinite(value)))
  )
    throw new Error('The spectrum exceeds finite-precision numeric range.')
  const visited = new Set<number>()
  const components: string[][] = []
  for (let start = 0; start < n; start++) {
    if (visited.has(start)) continue
    const queue = [start],
      component: string[] = []
    visited.add(start)
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head]!
      component.push(network.nodes[current]!.label)
      for (let next = 0; next < n; next++)
        if (adjacency[current]![next]! > 0 && !visited.has(next)) {
          visited.add(next)
          queue.push(next)
        }
    }
    components.push(component)
  }
  return { components, modes }
}
