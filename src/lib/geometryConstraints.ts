export type Entity =
  | { id: string; kind: 'point'; x: number; y: number }
  | { id: string; kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { id: string; kind: 'circle'; x: number; y: number; radius: number }

export type Constraint =
  | { id: string; kind: 'distance'; a: string; b: string; value: number }
  | { id: string; kind: 'horizontal' | 'vertical'; a: string; b: string }
  | { id: string; kind: 'pointOnLine'; point: string; line: string }
  | { id: string; kind: 'pointOnCircle'; point: string; circle: string }
  | { id: string; kind: 'equalRadius'; a: string; b: string }

export interface ConstraintResult {
  entities: Entity[]
  status: 'satisfied' | 'inconsistent' | 'invalid' | 'stalled'
  maxResidual: number
  iterations: number
  residuals: { id: string; value: number }[]
  message: string
}

const EPSILON = 1e-8
const TOLERANCE = 1e-4

function variables(entities: Entity[]) {
  const values: number[] = []
  const map = new Map<string, number[]>()
  for (const e of entities) {
    const indexes: number[] = []
    const fields =
      e.kind === 'point' ? [e.x, e.y] : e.kind === 'line' ? [e.x1, e.y1, e.x2, e.y2] : [e.x, e.y, e.radius]
    for (const field of fields) {
      indexes.push(values.length)
      values.push(field)
    }
    map.set(e.id, indexes)
  }
  return { values, map }
}

function hydrate(original: Entity[], x: number[], map: Map<string, number[]>) {
  return original.map((e) => {
    const indexes = map.get(e.id)!
    if (e.kind === 'point') return { ...e, x: x[indexes[0]], y: x[indexes[1]] }
    if (e.kind === 'line')
      return { ...e, x1: x[indexes[0]], y1: x[indexes[1]], x2: x[indexes[2]], y2: x[indexes[3]] }
    return { ...e, x: x[indexes[0]], y: x[indexes[1]], radius: x[indexes[2]] }
  })
}

function residualsFor(entities: Entity[], constraints: Constraint[]): number[] {
  const byId = new Map(entities.map((e) => [e.id, e]))
  return constraints.map((c) => {
    if (c.kind === 'distance' || c.kind === 'horizontal' || c.kind === 'vertical') {
      const a = byId.get(c.a),
        b = byId.get(c.b)
      if (!a || !b || a.kind !== 'point' || b.kind !== 'point') return Number.NaN
      if (c.kind === 'distance') return Math.hypot(a.x - b.x, a.y - b.y) - c.value
      return c.kind === 'horizontal' ? a.y - b.y : a.x - b.x
    }
    if (c.kind === 'pointOnLine') {
      const p = byId.get(c.point),
        l = byId.get(c.line)
      if (!p || p.kind !== 'point' || !l || l.kind !== 'line') return Number.NaN
      const dx = l.x2 - l.x1,
        dy = l.y2 - l.y1,
        length = Math.hypot(dx, dy)
      return length < EPSILON ? Number.NaN : ((p.x - l.x1) * dy - (p.y - l.y1) * dx) / length
    }
    if (c.kind === 'pointOnCircle') {
      const p = byId.get(c.point),
        circle = byId.get(c.circle)
      if (!p || p.kind !== 'point' || !circle || circle.kind !== 'circle') return Number.NaN
      return Math.hypot(p.x - circle.x, p.y - circle.y) - circle.radius
    }
    const a = byId.get(c.a),
      b = byId.get(c.b)
    return !a || a.kind !== 'circle' || !b || b.kind !== 'circle' ? Number.NaN : a.radius - b.radius
  })
}

function solveLinear(matrix: number[][], rhs: number[]): number[] | null {
  const a = matrix.map((row, i) => [...row, rhs[i]])
  const n = rhs.length
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    if (Math.abs(a[pivot][col]) < 1e-14) return null
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    const divisor = a[col][col]
    for (let j = col; j <= n; j++) a[col][j] /= divisor
    for (let row = 0; row < n; row++)
      if (row !== col) {
        const factor = a[row][col]
        for (let j = col; j <= n; j++) a[row][j] -= factor * a[col][j]
      }
  }
  return a.map((row) => row[n])
}

export function solveConstraints(
  input: Entity[],
  constraints: Constraint[],
  tolerance = TOLERANCE,
): ConstraintResult {
  if (!input.length || !constraints.length)
    return {
      entities: input,
      status: 'invalid',
      maxResidual: 0,
      iterations: 0,
      residuals: [],
      message: 'Add at least one entity and one constraint.',
    }
  const ids = new Set(input.map((e) => e.id))
  if (
    ids.size !== input.length ||
    constraints.some((c) => !c.id || !Number.isFinite(c.kind === 'distance' ? c.value : 0))
  )
    return {
      entities: input,
      status: 'invalid',
      maxResidual: Infinity,
      iterations: 0,
      residuals: [],
      message: 'Entity IDs and constraint values must be valid.',
    }
  const { values: initial, map } = variables(input)
  if (initial.some((v) => !Number.isFinite(v)))
    return {
      entities: input,
      status: 'invalid',
      maxResidual: Infinity,
      iterations: 0,
      residuals: [],
      message: 'All geometry coordinates and radii must be finite.',
    }
  let x = [...initial],
    lambda = 1e-3,
    iterations = 0
  const cost = (r: number[]) => r.reduce((sum, v) => sum + v * v, 0)
  let residual = residualsFor(hydrate(input, x, map), constraints)
  if (residual.some((v) => !Number.isFinite(v)))
    return {
      entities: input,
      status: 'invalid',
      maxResidual: Infinity,
      iterations,
      residuals: [],
      message: 'A constraint references the wrong entity type or a degenerate line.',
    }
  for (; iterations < 100 && Math.max(...residual.map(Math.abs)) > tolerance; iterations++) {
    const jacobian = residual.map(() => Array(x.length).fill(0))
    for (let j = 0; j < x.length; j++) {
      const step = 1e-6 * Math.max(1, Math.abs(x[j]))
      const shifted = [...x]
      shifted[j] += step
      const next = residualsFor(hydrate(input, shifted, map), constraints)
      for (let i = 0; i < residual.length; i++) jacobian[i][j] = (next[i] - residual[i]) / step
    }
    const normal = x.map((_, i) => x.map((_, j) => jacobian.reduce((sum, row) => sum + row[i] * row[j], 0)))
    const gradient = x.map((_, j) => -jacobian.reduce((sum, row, i) => sum + row[j] * residual[i], 0))
    for (let i = 0; i < x.length; i++) normal[i][i] += lambda
    const delta = solveLinear(normal, gradient)
    if (!delta) break
    const candidate = x.map((v, i) => v + delta[i])
    for (const e of input)
      if (e.kind === 'circle') candidate[map.get(e.id)![2]] = Math.max(EPSILON, candidate[map.get(e.id)![2]])
    const candidateResidual = residualsFor(hydrate(input, candidate, map), constraints)
    if (cost(candidateResidual) < cost(residual)) {
      x = candidate
      residual = candidateResidual
      lambda = Math.max(1e-9, lambda / 3)
    } else lambda = Math.min(1e12, lambda * 10)
    if (lambda >= 1e12) break
  }
  const maxResidual = Math.max(...residual.map(Math.abs))
  const status = maxResidual <= tolerance ? 'satisfied' : iterations >= 100 ? 'stalled' : 'inconsistent'
  return {
    entities: hydrate(input, x, map),
    status,
    maxResidual,
    iterations,
    residuals: constraints.map((constraint, i) => ({ id: constraint.id, value: residual[i] })),
    message:
      status === 'satisfied'
        ? `All constraints satisfy the ${tolerance} unit tolerance.`
        : status === 'inconsistent'
          ? `Constraints cannot all be satisfied; largest residual is ${maxResidual.toPrecision(3)} units.`
          : `Solver stopped before convergence; largest residual is ${maxResidual.toPrecision(3)} units.`,
  }
}
