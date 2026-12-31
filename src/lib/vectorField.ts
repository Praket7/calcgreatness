import { compileExpression, numeric } from './math'

export interface FieldBounds {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
}
export interface VectorSeed {
  x: number
  y: number
}
export type VectorField = (x: number, y: number) => VectorSeed

export type EquilibriumKind =
  'stable node' | 'unstable node' | 'saddle' | 'stable focus' | 'unstable focus' | 'center' | 'non-hyperbolic'
export interface Equilibrium extends VectorSeed {
  kind: EquilibriumKind
  eigenvalues: [string, string]
  trace: number
  determinant: number
}

export function compileVectorField(horizontal: string, vertical: string): VectorField {
  const u = compileExpression(horizontal, [], ['x', 'y'])
  const v = compileExpression(vertical, [], ['x', 'y'])
  return (x, y) => ({ x: numeric(u({ x, y })), y: numeric(v({ x, y })) })
}

export function validFieldBounds(bounds: FieldBounds): boolean {
  return (
    Object.values(bounds).every(Number.isFinite) &&
    bounds.xMax > bounds.xMin &&
    bounds.yMax > bounds.yMin &&
    bounds.xMax - bounds.xMin <= 1_000_000 &&
    bounds.yMax - bounds.yMin <= 1_000_000
  )
}

/** Find isolated equilibria by damped Newton iteration from a bounded seed grid.
 * This is a numerical search: multiple roots, continua, and roots outside the
 * viewing window cannot be ruled out from a finite set of starting points.
 */
export function findEquilibria(field: VectorField, bounds: FieldBounds, grid = 9): Equilibrium[] {
  if (!validFieldBounds(bounds))
    throw new Error('Choose finite, increasing bounds before finding equilibria.')
  const divisions = Math.max(3, Math.min(17, Math.floor(grid)))
  const tolerance = 1e-10
  const candidates: VectorSeed[] = []
  const evaluate = (x: number, y: number) => {
    const value = field(x, y)
    if (!Number.isFinite(value.x) || !Number.isFinite(value.y)) throw new Error('non-finite')
    return value
  }
  for (let row = 0; row <= divisions; row++)
    for (let col = 0; col <= divisions; col++) {
      let x = bounds.xMin + ((bounds.xMax - bounds.xMin) * col) / divisions
      let y = bounds.yMin + ((bounds.yMax - bounds.yMin) * row) / divisions
      for (let iteration = 0; iteration < 40; iteration++) {
        let value: VectorSeed
        try {
          value = evaluate(x, y)
        } catch {
          break
        }
        const residual = Math.hypot(value.x, value.y)
        if (residual < tolerance) {
          if (!candidates.some((point) => Math.hypot(point.x - x, point.y - y) < 1e-5))
            candidates.push({ x, y })
          break
        }
        const h =
          1e-5 * Math.max(1, Math.abs(x), Math.abs(y), bounds.xMax - bounds.xMin, bounds.yMax - bounds.yMin)
        let xp: VectorSeed, xm: VectorSeed, yp: VectorSeed, ym: VectorSeed
        try {
          xp = evaluate(x + h, y)
          xm = evaluate(x - h, y)
          yp = evaluate(x, y + h)
          ym = evaluate(x, y - h)
        } catch {
          break
        }
        const a = (xp.x - xm.x) / (2 * h),
          b = (yp.x - ym.x) / (2 * h)
        const c = (xp.y - xm.y) / (2 * h),
          d = (yp.y - ym.y) / (2 * h)
        const det = a * d - b * c
        if (!Number.isFinite(det) || Math.abs(det) < 1e-14) break
        const dx = (d * value.x - b * value.y) / det
        const dy = (-c * value.x + a * value.y) / det
        let accepted = false
        for (let damping = 1; damping >= 1 / 128; damping /= 2) {
          const nx = x - damping * dx,
            ny = y - damping * dy
          if (nx < bounds.xMin || nx > bounds.xMax || ny < bounds.yMin || ny > bounds.yMax) continue
          try {
            if (Math.hypot(...Object.values(evaluate(nx, ny))) < residual) {
              x = nx
              y = ny
              accepted = true
              break
            }
          } catch {
            /* Reduce the Newton step near a singularity. */
          }
        }
        if (!accepted) break
      }
    }
  return candidates
    .map(({ x, y }) => {
      const h = 1e-5 * Math.max(1, Math.abs(x), Math.abs(y))
      const xp = evaluate(x + h, y),
        xm = evaluate(x - h, y),
        yp = evaluate(x, y + h),
        ym = evaluate(x, y - h)
      const a = (xp.x - xm.x) / (2 * h),
        b = (yp.x - ym.x) / (2 * h)
      const c = (xp.y - xm.y) / (2 * h),
        d = (yp.y - ym.y) / (2 * h)
      const trace = a + d,
        determinant = a * d - b * c
      const discriminant = trace * trace - 4 * determinant
      const scale = Math.max(1, Math.abs(trace), Math.sqrt(Math.abs(determinant)))
      const epsilon = 1e-4 * scale * scale
      let kind: EquilibriumKind
      if (
        Math.abs(determinant) < epsilon ||
        (Math.abs(discriminant) < epsilon && Math.abs(trace) < 1e-7 * scale)
      )
        kind = 'non-hyperbolic'
      else if (determinant < 0) kind = 'saddle'
      else if (discriminant < 0)
        kind = Math.abs(trace) < 1e-7 * scale ? 'center' : trace < 0 ? 'stable focus' : 'unstable focus'
      else kind = trace < 0 ? 'stable node' : 'unstable node'
      const root = Math.sqrt(Math.abs(discriminant))
      const eigenvalues: [string, string] =
        discriminant < 0
          ? [
              `${prettyNumber(trace / 2)} + ${prettyNumber(root / 2)}i`,
              `${prettyNumber(trace / 2)} − ${prettyNumber(root / 2)}i`,
            ]
          : [prettyNumber((trace + root) / 2), prettyNumber((trace - root) / 2)]
      return { x, y, kind, eigenvalues, trace, determinant }
    })
    .sort((left, right) => left.x - right.x || left.y - right.y)
}

function prettyNumber(value: number): string {
  return Number(value.toPrecision(4)).toString()
}

export interface StreamlineOptions {
  step?: number
  maxSteps?: number
  minMagnitude?: number
}

/** Integrate a field line with RK4, stopping before singularities or leaving the window. */
export function integrateStreamline(
  field: VectorField,
  seed: VectorSeed,
  bounds: FieldBounds,
  direction: 1 | -1 = 1,
  options: StreamlineOptions = {},
): VectorSeed[] {
  if (!validFieldBounds(bounds) || !Number.isFinite(seed.x) || !Number.isFinite(seed.y)) return []
  const step = options.step ?? Math.min(bounds.xMax - bounds.xMin, bounds.yMax - bounds.yMin) / 140
  const maxSteps = Math.min(5000, Math.max(1, Math.floor(options.maxSteps ?? 1200)))
  const minMagnitude = options.minMagnitude ?? 1e-10
  if (!Number.isFinite(step) || step <= 0) return []
  const result = [{ ...seed }]
  const sample = (x: number, y: number): VectorSeed | null => {
    try {
      const value = field(x, y)
      return Number.isFinite(value.x) &&
        Number.isFinite(value.y) &&
        Math.hypot(value.x, value.y) > minMagnitude
        ? value
        : null
    } catch {
      return null
    }
  }
  let point = { ...seed }
  for (let i = 0; i < maxSteps; i++) {
    const k1 = sample(point.x, point.y)
    if (!k1) break
    const sign = direction
    const k2 = sample(point.x + (sign * step * k1.x) / 2, point.y + (sign * step * k1.y) / 2)
    if (!k2) break
    const k3 = sample(point.x + (sign * step * k2.x) / 2, point.y + (sign * step * k2.y) / 2)
    if (!k3) break
    const k4 = sample(point.x + sign * step * k3.x, point.y + sign * step * k3.y)
    if (!k4) break
    const next = {
      x: point.x + (sign * step * (k1.x + 2 * k2.x + 2 * k3.x + k4.x)) / 6,
      y: point.y + (sign * step * (k1.y + 2 * k2.y + 2 * k3.y + k4.y)) / 6,
    }
    if (
      !Number.isFinite(next.x) ||
      !Number.isFinite(next.y) ||
      next.x < bounds.xMin ||
      next.x > bounds.xMax ||
      next.y < bounds.yMin ||
      next.y > bounds.yMax
    )
      break
    if (Math.hypot(next.x - point.x, next.y - point.y) < step * 1e-5) break
    result.push(next)
    point = next
  }
  return result
}
