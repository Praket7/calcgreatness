export type Simplex = string[]
export type BoundaryMatrix = {
  dimension: number
  rows: Simplex[]
  columns: Simplex[]
  values: number[][]
  rank: number
}

export type SimplicialComplexAnalysis = {
  simplices: Simplex[][]
  boundaries: BoundaryMatrix[]
  bettiNumbers: number[]
  eulerCharacteristic: number
  vertexCount: number
  dimension: number
}

const compareSimplex = (a: Simplex, b: Simplex) =>
  a.length - b.length || a.join('\0').localeCompare(b.join('\0'))

export function rankMod2(matrix: number[][]): number {
  if (!matrix.length || !matrix[0]?.length) return 0
  const values = matrix.map((row) => row.map((value) => value & 1))
  const columns = values[0].length
  let pivotRow = 0
  for (let column = 0; column < columns && pivotRow < values.length; column += 1) {
    const pivot = values.findIndex((row, index) => index >= pivotRow && row[column] === 1)
    if (pivot < 0) continue
    ;[values[pivotRow], values[pivot]] = [values[pivot], values[pivotRow]]
    for (let row = pivotRow + 1; row < values.length; row += 1) {
      if (values[row][column]) for (let c = column; c < columns; c += 1) values[row][c] ^= values[pivotRow][c]
    }
    pivotRow += 1
  }
  return pivotRow
}

export function analyzeSimplicialComplex(input: string): SimplicialComplexAnalysis {
  const facets: Simplex[] = []
  const seenFacets = new Set<string>()
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (!lines.length) throw new Error('Enter at least one maximal simplex.')
  if (lines.length > 40) throw new Error('Use at most 40 maximal simplices.')
  for (const [index, line] of lines.entries()) {
    const tokens = line.split(/[\s,]+/).filter(Boolean)
    if (!tokens.length) throw new Error(`Line ${index + 1} needs at least one vertex label.`)
    if (tokens.some((token) => !/^[\p{L}\p{N}_-]{1,12}$/u.test(token)))
      throw new Error(
        `Line ${index + 1} has an invalid label. Use letters, numbers, underscores, or hyphens.`,
      )
    if (new Set(tokens).size !== tokens.length) throw new Error(`Line ${index + 1} repeats a vertex label.`)
    if (tokens.length > 4)
      throw new Error('This explorer supports simplices up to dimension 3 (four vertices).')
    const simplex = tokens.slice().sort((a, b) => a.localeCompare(b))
    const key = simplex.join('\0')
    if (!seenFacets.has(key)) {
      facets.push(simplex)
      seenFacets.add(key)
    }
  }
  const vertices = [...new Set(facets.flat())].sort((a, b) => a.localeCompare(b))
  if (vertices.length > 10) throw new Error('Use at most 10 distinct vertices to keep the matrices readable.')
  const byDimension = Array.from({ length: 4 }, () => new Map<string, Simplex>())
  for (const facet of facets) {
    for (let mask = 1; mask < 1 << facet.length; mask += 1) {
      const face = facet.filter((_, index) => mask & (1 << index))
      byDimension[face.length - 1].set(face.join('\0'), face)
    }
  }
  const allSimplices = byDimension.map((items) => [...items.values()].sort(compareSimplex))
  const dimension = allSimplices.reduce((highest, items, index) => (items.length ? index : highest), -1)
  const simplices = allSimplices.slice(0, dimension + 1)
  const boundaries: BoundaryMatrix[] = []
  for (let d = 1; d <= dimension; d += 1) {
    const rows = simplices[d - 1]
    const columns = simplices[d]
    const values = rows.map(() => columns.map(() => 0))
    // Every codimension-one face occurs once over F2, regardless of orientation sign.
    for (let column = 0; column < columns.length; column += 1) {
      const simplex = columns[column]
      for (let omitted = 0; omitted < simplex.length; omitted += 1) {
        const face = simplex.filter((_, index) => index !== omitted)
        const row = rows.findIndex((candidate) => candidate.join('\0') === face.join('\0'))
        if (row >= 0) values[row][column] = 1
      }
    }
    boundaries.push({ dimension: d, rows, columns, values, rank: rankMod2(values) })
  }
  const bettiNumbers = simplices.map(
    (items, d) =>
      items.length -
      (boundaries.find((boundary) => boundary.dimension === d)?.rank ?? 0) -
      (boundaries.find((boundary) => boundary.dimension === d + 1)?.rank ?? 0),
  )
  return {
    simplices,
    boundaries,
    bettiNumbers,
    eulerCharacteristic: simplices.reduce((sum, items, d) => sum + (d % 2 ? -items.length : items.length), 0),
    vertexCount: vertices.length,
    dimension,
  }
}
