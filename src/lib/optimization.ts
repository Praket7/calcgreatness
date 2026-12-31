import { compileExpression, numeric, type Evaluator } from './math'

export type OptimizationDirection = 'minimize' | 'maximize'
export interface OptimizationIteration {
  iteration: number
  lower: number
  upper: number
  x1: number
  x2: number
  f1: number
  f2: number
  bestX: number
  bestValue: number
  width: number
}
export interface ConstraintCheck {
  source: string
  relation: '<=' | '>=' | '='
  bound: number
  satisfied: boolean
  slack: number
}
export interface OptimizationResult {
  x: number
  value: number
  converged: boolean
  reason: 'tolerance' | 'iteration-limit' | 'feasible-point'
  iterations: OptimizationIteration[]
  initialWidth: number
  finalWidth: number
  feasibleInterval: [number, number]
  constraints: ConstraintCheck[]
}
export interface OptimizationOptions {
  direction?: OptimizationDirection
  tolerance?: number
  maxIterations?: number
  constraints?: string[]
}

type Relation = '<=' | '>=' | '='
interface ParsedConstraint {
  source: string
  relation: Relation
  bound: number
}

function parseConstraint(source: string): ParsedConstraint {
  const match = source.trim().match(/^(.+?)\s*(<=|>=|=)\s*(.+)$/)
  if (!match)
    throw new Error(
      `Unsupported constraint “${source}”. Use x <= c, x >= c, or x = c with a finite constant c.`,
    )
  const [, left, relation, right] = match
  const leftIsX = left.trim() === 'x'
  const rightIsX = right.trim() === 'x'
  if (leftIsX === rightIsX) throw new Error(`Constraint “${source}” must compare x with a finite constant.`)
  const constant = (expression: string) => {
    try {
      const value = numeric(compileExpression(expression, [], [])({}))
      if (Number.isFinite(value)) return value
    } catch {
      /* reported below */
    }
    throw new Error(`Constraint “${source}” must use a finite constant beside x.`)
  }
  const normalized = leftIsX || relation === '=' ? (relation as Relation) : relation === '<=' ? '>=' : '<='
  return { source: source.trim(), relation: normalized, bound: constant(leftIsX ? right : left) }
}

function checkConstraint(x: number, constraint: ParsedConstraint, tolerance: number): ConstraintCheck {
  const slack =
    constraint.relation === '<='
      ? constraint.bound - x
      : constraint.relation === '>='
        ? x - constraint.bound
        : -Math.abs(x - constraint.bound)
  return {
    source: constraint.source,
    relation: constraint.relation,
    bound: constraint.bound,
    satisfied:
      constraint.relation === '=' ? Math.abs(x - constraint.bound) <= tolerance : slack >= -tolerance,
    slack,
  }
}

/** Golden-section search on a bounded interval intersected with constant-bound constraints. */
export function optimizeBounded(
  source: string,
  lower: number,
  upper: number,
  options: OptimizationOptions = {},
): OptimizationResult {
  const direction = options.direction ?? 'minimize'
  const tolerance = options.tolerance ?? 1e-6
  const maxIterations = options.maxIterations ?? 100
  if (![lower, upper, tolerance].every(Number.isFinite) || lower >= upper || tolerance <= 0) {
    throw new Error('Enter finite bounds with lower < upper and a positive tolerance.')
  }
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 10000) {
    throw new Error('Maximum iterations must be an integer from 1 to 10,000.')
  }
  const constraints = (options.constraints ?? []).map(parseConstraint)
  let feasibleLower = lower,
    feasibleUpper = upper
  for (const constraint of constraints) {
    if (constraint.relation === '=') {
      feasibleLower = Math.max(feasibleLower, constraint.bound)
      feasibleUpper = Math.min(feasibleUpper, constraint.bound)
    } else if (constraint.relation === '<=') feasibleUpper = Math.min(feasibleUpper, constraint.bound)
    else feasibleLower = Math.max(feasibleLower, constraint.bound)
  }
  if (feasibleLower > feasibleUpper || feasibleLower < lower || feasibleUpper > upper)
    throw new Error('Constraints have no feasible point inside the search interval.')
  const fn: Evaluator = compileExpression(source, [], ['x'])
  const evaluate = (x: number) => {
    const value = numeric(fn({ x }))
    if (!Number.isFinite(value))
      throw new Error(`The objective is undefined near x = ${Number(x.toPrecision(6))}.`)
    return value
  }
  const sign = direction === 'minimize' ? 1 : -1
  const initialWidth = feasibleUpper - feasibleLower
  if (initialWidth === 0) {
    const value = evaluate(feasibleLower)
    const checks = constraints.map((constraint) => checkConstraint(feasibleLower, constraint, tolerance))
    return {
      x: feasibleLower,
      value,
      converged: true,
      reason: 'feasible-point',
      iterations: [],
      initialWidth,
      finalWidth: 0,
      feasibleInterval: [feasibleLower, feasibleUpper],
      constraints: checks,
    }
  }
  const ratio = (Math.sqrt(5) - 1) / 2
  let left = feasibleLower,
    right = feasibleUpper
  let x1 = right - ratio * (right - left)
  let x2 = left + ratio * (right - left)
  let f1 = evaluate(x1),
    f2 = evaluate(x2)
  const iterations: OptimizationIteration[] = []
  let converged = false
  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    const best = sign * f1 <= sign * f2 ? { x: x1, value: f1 } : { x: x2, value: f2 }
    iterations.push({
      iteration,
      lower: left,
      upper: right,
      x1,
      x2,
      f1,
      f2,
      bestX: best.x,
      bestValue: best.value,
      width: right - left,
    })
    if (right - left <= tolerance) {
      converged = true
      break
    }
    if (sign * f1 <= sign * f2) {
      right = x2
      x2 = x1
      f2 = f1
      x1 = right - ratio * (right - left)
      f1 = evaluate(x1)
    } else {
      left = x1
      x1 = x2
      f1 = f2
      x2 = left + ratio * (right - left)
      f2 = evaluate(x2)
    }
  }
  const candidates = [
    { x: x1, value: f1 },
    { x: x2, value: f2 },
    { x: feasibleLower, value: evaluate(feasibleLower) },
    { x: feasibleUpper, value: evaluate(feasibleUpper) },
  ]
  const best = candidates.reduce((current, candidate) =>
    sign * candidate.value < sign * current.value ? candidate : current,
  )
  const checks = constraints.map((constraint) => checkConstraint(best.x, constraint, tolerance))
  if (checks.some((check) => !check.satisfied))
    throw new Error('The computed estimate failed an explicit feasibility check.')
  return {
    ...best,
    converged,
    reason: converged ? 'tolerance' : 'iteration-limit',
    iterations,
    initialWidth,
    finalWidth: right - left,
    feasibleInterval: [feasibleLower, feasibleUpper],
    constraints: checks,
  }
}
