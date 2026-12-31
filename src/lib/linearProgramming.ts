export type LPRelation = '<=' | '>=' | '='
export interface LPConstraint {
  id: string
  x: number
  y: number
  relation: LPRelation
  bound: number
}
export interface LPPoint {
  x: number
  y: number
}
export interface LPProblem {
  direction: 'maximize' | 'minimize'
  objective: { x: number; y: number }
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number }
  constraints: LPConstraint[]
}
export interface LPResult {
  point: LPPoint
  value: number
  vertices: LPPoint[]
  polygon: LPPoint[]
  activeConstraints: string[]
}
const EPS = 1e-8
const finite = (n: number) => Number.isFinite(n) && Math.abs(n) <= 1e9
const satisfies = (p: LPPoint, c: LPConstraint) => {
  const v = c.x * p.x + c.y * p.y - c.bound
  return c.relation === '<='
    ? v <= EPS * (1 + Math.abs(c.bound))
    : c.relation === '>='
      ? v >= -EPS * (1 + Math.abs(c.bound))
      : Math.abs(v) <= EPS * (1 + Math.abs(c.bound))
}
const same = (a: LPPoint, b: LPPoint) => Math.hypot(a.x - b.x, a.y - b.y) <= EPS * (1 + Math.hypot(a.x, a.y))

/** Solve a two-variable LP over an explicit finite rectangular domain by checking all feasible boundary intersections. */
export function solveLinearProgram(problem: LPProblem): LPResult {
  const { objective, bounds, constraints, direction } = problem
  if (!['maximize', 'minimize'].includes(direction)) throw new Error('Choose maximize or minimize.')
  if (![objective.x, objective.y].every(finite))
    throw new Error('Objective coefficients must be finite numbers with magnitude at most 1,000,000,000.')
  if (
    ![bounds.xMin, bounds.xMax, bounds.yMin, bounds.yMax].every(finite) ||
    bounds.xMin >= bounds.xMax ||
    bounds.yMin >= bounds.yMax
  )
    throw new Error('Bounds must be finite, with each minimum smaller than its maximum.')
  if (constraints.length > 30) throw new Error('Use at most 30 constraints in one problem.')
  if (
    constraints.some(
      (c) =>
        !c.id ||
        ![c.x, c.y, c.bound].every(finite) ||
        !['<=', '>=', '='].includes(c.relation) ||
        (c.x === 0 && c.y === 0),
    )
  )
    throw new Error('Each constraint needs finite coefficients, a nonzero left side, and a valid relation.')
  const all: LPConstraint[] = [
    ...constraints,
    { id: 'x minimum', x: 1, y: 0, relation: '>=', bound: bounds.xMin },
    { id: 'x maximum', x: 1, y: 0, relation: '<=', bound: bounds.xMax },
    { id: 'y minimum', x: 0, y: 1, relation: '>=', bound: bounds.yMin },
    { id: 'y maximum', x: 0, y: 1, relation: '<=', bound: bounds.yMax },
  ]
  const edges = all.flatMap((c) => (c.relation === '=' ? [c, { ...c, relation: '<=' as const }] : [c]))
  const candidates: LPPoint[] = []
  for (let i = 0; i < edges.length; i++)
    for (let j = i + 1; j < edges.length; j++) {
      const a = edges[i],
        b = edges[j],
        det = a.x * b.y - b.x * a.y
      if (Math.abs(det) <= EPS * (1 + Math.abs(a.x * b.y) + Math.abs(b.x * a.y))) continue
      const p = { x: (a.bound * b.y - b.bound * a.y) / det, y: (a.x * b.bound - b.x * a.bound) / det }
      if (
        finite(p.x) &&
        finite(p.y) &&
        all.every((c) => satisfies(p, c)) &&
        !candidates.some((q) => same(p, q))
      )
        candidates.push(p)
    }
  if (!candidates.length) throw new Error('No feasible point exists inside these bounds.')
  const sign = direction === 'maximize' ? 1 : -1
  candidates.sort(
    (a, b) => sign * (objective.x * b.x + objective.y * b.y - objective.x * a.x - objective.y * a.y),
  )
  const point = candidates[0],
    value = objective.x * point.x + objective.y * point.y
  if (!finite(value)) throw new Error('The objective value exceeds the supported numeric range.')
  const polygon = clipRectangle(bounds, constraints)
  return {
    point,
    value,
    vertices: candidates,
    polygon,
    activeConstraints: all
      .filter((c) => Math.abs(c.x * point.x + c.y * point.y - c.bound) <= EPS * (1 + Math.abs(c.bound)))
      .map((c) => c.id),
  }
}

function clipRectangle(bounds: LPProblem['bounds'], constraints: LPConstraint[]): LPPoint[] {
  let polygon: LPPoint[] = [
    { x: bounds.xMin, y: bounds.yMin },
    { x: bounds.xMax, y: bounds.yMin },
    { x: bounds.xMax, y: bounds.yMax },
    { x: bounds.xMin, y: bounds.yMax },
  ]
  for (const constraint of constraints) {
    const sides = constraint.relation === '=' ? (['<=', '>='] as const) : [constraint.relation]
    for (const side of sides) {
      const inside = (p: LPPoint) =>
        side === '<='
          ? constraint.x * p.x + constraint.y * p.y <=
            constraint.bound + EPS * (1 + Math.abs(constraint.bound))
          : constraint.x * p.x + constraint.y * p.y >=
            constraint.bound - EPS * (1 + Math.abs(constraint.bound))
      const output: LPPoint[] = []
      for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i],
          b = polygon[(i + 1) % polygon.length],
          ia = inside(a),
          ib = inside(b)
        if (ia) output.push(a)
        if (ia !== ib) {
          const da = constraint.x * a.x + constraint.y * a.y - constraint.bound,
            db = constraint.x * b.x + constraint.y * b.y - constraint.bound,
            t = da / (da - db)
          output.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) })
        }
      }
      polygon = output.filter((p, i, all) => !all.slice(0, i).some((q) => same(p, q)))
    }
  }
  return polygon
}
