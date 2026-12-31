import { compileExpression, numeric } from './math'

export type DescentMethod = 'gradient' | 'momentum' | 'adam'
export interface Point2D {
  x: number
  y: number
  value: number
  gradientNorm: number
}
export interface MultivariableOptions {
  method?: DescentMethod
  learningRate?: number
  tolerance?: number
  maxIterations?: number
  momentum?: number
}
export interface MultivariableResult {
  path: Point2D[]
  converged: boolean
  reason: 'gradient-tolerance' | 'iteration-limit' | 'diverged' | 'stationary-point'
  iterations: number
}

function objectiveFor(source: string) {
  const evaluate = compileExpression(source, [], ['x', 'y'])
  return (x: number, y: number) => numeric(evaluate({ x, y }))
}

export function evaluateObjective(source: string, x: number, y: number): number {
  const value = objectiveFor(source)(x, y)
  if (!Number.isFinite(value)) throw new Error('The objective must be finite at this point.')
  return value
}

function gradient(fn: (x: number, y: number) => number, x: number, y: number): [number, number] {
  const hx = 1e-5 * Math.max(1, Math.abs(x)),
    hy = 1e-5 * Math.max(1, Math.abs(y))
  const values = [fn(x + hx, y), fn(x - hx, y), fn(x, y + hy), fn(x, y - hy)]
  if (!values.every(Number.isFinite))
    throw new Error('The objective is undefined near the current point; descent stopped.')
  return [(values[0] - values[1]) / (2 * hx), (values[2] - values[3]) / (2 * hy)]
}

/** Numerical first-order minimization. It finds a local stationary point, not a guaranteed global minimum. */
export function minimize2D(
  source: string,
  start: { x: number; y: number },
  options: MultivariableOptions = {},
): MultivariableResult {
  const method = options.method ?? 'gradient',
    learningRate = options.learningRate ?? 0.05
  const tolerance = options.tolerance ?? 1e-5,
    maxIterations = options.maxIterations ?? 500,
    momentum = options.momentum ?? 0.9
  if (
    ![start.x, start.y, learningRate, tolerance, momentum].every(Number.isFinite) ||
    learningRate <= 0 ||
    tolerance <= 0 ||
    momentum < 0 ||
    momentum >= 1
  )
    throw new Error(
      'Enter finite starting coordinates, a positive learning rate and tolerance, and momentum from 0 to less than 1.',
    )
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 10000)
    throw new Error('Iteration limit must be an integer from 1 to 10,000.')
  const fn = objectiveFor(source)
  let x = start.x,
    y = start.y,
    vx = 0,
    vy = 0,
    mx = 0,
    my = 0,
    sx = 0,
    sy = 0
  const path: Point2D[] = []
  const initial = fn(x, y)
  if (!Number.isFinite(initial)) throw new Error('The objective must be finite at the starting point.')
  for (let iteration = 0; iteration <= maxIterations; iteration++) {
    const value = fn(x, y)
    const [gx, gy] = gradient(fn, x, y)
    const gradientNorm = Math.hypot(gx, gy)
    if (
      ![value, gx, gy, gradientNorm].every(Number.isFinite) ||
      gradientNorm > 1e12 ||
      Math.abs(value) > 1e100
    ) {
      if (Number.isFinite(value))
        path.push({ x, y, value, gradientNorm: Number.isFinite(gradientNorm) ? gradientNorm : Infinity })
      return { path, converged: false, reason: 'diverged', iterations: Math.max(0, path.length - 1) }
    }
    path.push({ x, y, value, gradientNorm })
    if (gradientNorm <= tolerance)
      return {
        path,
        converged: true,
        reason: path.length === 1 ? 'stationary-point' : 'gradient-tolerance',
        iterations: path.length - 1,
      }
    if (iteration === maxIterations) break
    let dx: number, dy: number
    if (method === 'momentum') {
      vx = momentum * vx + learningRate * gx
      vy = momentum * vy + learningRate * gy
      dx = vx
      dy = vy
    } else if (method === 'adam') {
      const beta1 = 0.9,
        beta2 = 0.999,
        step = iteration + 1
      mx = beta1 * mx + (1 - beta1) * gx
      my = beta1 * my + (1 - beta1) * gy
      sx = beta2 * sx + (1 - beta2) * gx * gx
      sy = beta2 * sy + (1 - beta2) * gy * gy
      dx = (learningRate * (mx / (1 - beta1 ** step))) / (Math.sqrt(sx / (1 - beta2 ** step)) + 1e-8)
      dy = (learningRate * (my / (1 - beta1 ** step))) / (Math.sqrt(sy / (1 - beta2 ** step)) + 1e-8)
    } else {
      dx = learningRate * gx
      dy = learningRate * gy
    }
    x -= dx
    y -= dy
  }
  return { path, converged: false, reason: 'iteration-limit', iterations: path.length - 1 }
}

/** Marching-squares contour segments on a bounded square grid. */
export function contourSegments(
  source: string,
  bounds: [number, number],
  levels = 9,
  resolution = 48,
): Array<{ level: number; points: [number, number][] }> {
  const fn = objectiveFor(source),
    [min, max] = bounds
  if (
    ![min, max].every(Number.isFinite) ||
    min >= max ||
    resolution < 8 ||
    resolution > 160 ||
    levels < 1 ||
    levels > 20
  )
    throw new Error('Invalid contour bounds or resolution.')
  const grid = Array.from({ length: resolution + 1 }, (_, j) =>
    Array.from({ length: resolution + 1 }, (_, i) =>
      fn(min + ((max - min) * i) / resolution, min + ((max - min) * j) / resolution),
    ),
  )
  const finite = grid.flat().filter(Number.isFinite)
  if (finite.length < 4) return []
  const low = Math.min(...finite),
    high = Math.max(...finite)
  if (!Number.isFinite(low) || !Number.isFinite(high) || low === high) return []
  const output: Array<{ level: number; points: [number, number][] }> = []
  const step = (max - min) / resolution
  for (let n = 1; n <= levels; n++) {
    const level = low + ((high - low) * n) / (levels + 1)
    for (let j = 0; j < resolution; j++)
      for (let i = 0; i < resolution; i++) {
        const v = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
        if (!v.every(Number.isFinite)) continue
        const p: [number, number][] = [
          [min + i * step, min + j * step],
          [min + (i + 1) * step, min + j * step],
          [min + (i + 1) * step, min + (j + 1) * step],
          [min + i * step, min + (j + 1) * step],
        ]
        const hits: [number, number][] = []
        for (let edge = 0; edge < 4; edge++) {
          const next = (edge + 1) % 4
          if (v[edge] < level !== v[next] < level) {
            const ratio = (level - v[edge]) / (v[next] - v[edge])
            hits.push([
              p[edge][0] + ratio * (p[next][0] - p[edge][0]),
              p[edge][1] + ratio * (p[next][1] - p[edge][1]),
            ])
          }
        }
        for (let k = 0; k + 1 < hits.length; k += 2) output.push({ level, points: [hits[k], hits[k + 1]] })
      }
  }
  return output
}
