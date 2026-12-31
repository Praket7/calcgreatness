export type DiffusionBoundary = 'fixed' | 'insulated'

export type Diffusion2DConfig = {
  boundary: DiffusionBoundary
  width: number
  height: number
  columns: number
  rows: number
  duration: number
  timeStep: number
  diffusivity: number
}

export type Diffusion2DResult = {
  x: number[]
  y: number[]
  values: number[][]
  time: number
  stability: number
  limit: number
  rmsError: number
  maxError: number
}

export const DEFAULT_DIFFUSION_2D: Diffusion2DConfig = {
  boundary: 'fixed',
  width: 2,
  height: 1.5,
  columns: 41,
  rows: 31,
  duration: 0.2,
  timeStep: 0.0005,
  diffusivity: 0.1,
}

function validate(config: Diffusion2DConfig) {
  const { width, height, columns, rows, duration, timeStep, diffusivity } = config
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0)
    throw new Error('Width and height must be finite positive numbers.')
  if (
    !Number.isInteger(columns) ||
    columns < 5 ||
    columns > 121 ||
    !Number.isInteger(rows) ||
    rows < 5 ||
    rows > 121
  )
    throw new Error('Use 5 to 121 grid points in each direction.')
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    !Number.isFinite(timeStep) ||
    timeStep <= 0 ||
    !Number.isFinite(diffusivity) ||
    diffusivity <= 0
  )
    throw new Error('Duration, time step, and diffusivity must be finite positive numbers.')
  if (columns * rows > 10_000) throw new Error('The grid may contain at most 10,000 points.')
  const steps = Math.ceil(duration / timeStep)
  if (!Number.isSafeInteger(steps) || steps > 20_000)
    throw new Error('Choose a larger time step or shorter duration (maximum 20,000 steps).')
  if (columns * rows * steps > 25_000_000)
    throw new Error('This grid and duration require too many updates. Reduce the grid or shorten the run.')
  return steps
}

export function diffusion2DStability(config: Diffusion2DConfig) {
  const dx = config.width / (config.columns - 1)
  const dy = config.height / (config.rows - 1)
  const stability = config.diffusivity * config.timeStep * (1 / (dx * dx) + 1 / (dy * dy))
  return { stability, limit: 0.5 }
}

export function diffusion2DExact(config: Diffusion2DConfig, x: number, y: number, time: number) {
  const modeX = config.boundary === 'fixed' ? Math.sin : Math.cos
  const kx = Math.PI / config.width,
    ky = Math.PI / config.height
  return modeX(kx * x) * modeX(ky * y) * Math.exp(-config.diffusivity * (kx * kx + ky * ky) * time)
}

export function solveDiffusion2D(config: Diffusion2DConfig): Diffusion2DResult {
  const steps = validate(config)
  const { boundary, width, height, columns, rows, duration, timeStep, diffusivity } = config
  const dx = width / (columns - 1),
    dy = height / (rows - 1)
  const { stability, limit } = diffusion2DStability(config)
  if (!Number.isFinite(stability) || stability > limit + 1e-12)
    throw new Error(
      `Unstable time step: rₓ + rᵧ = ${stability.toFixed(4)} exceeds 0.5. Reduce Δt or refine the grid more carefully.`,
    )
  const rx = (diffusivity * timeStep) / (dx * dx),
    ry = (diffusivity * timeStep) / (dy * dy)
  const x = Array.from({ length: columns }, (_, i) => i * dx)
  const y = Array.from({ length: rows }, (_, j) => j * dy)
  const mode = boundary === 'fixed' ? Math.sin : Math.cos
  let values = y.map((yy) => x.map((xx) => mode((Math.PI * xx) / width) * mode((Math.PI * yy) / height)))
  for (let step = 0; step < steps; step++) {
    const dt = Math.min(timeStep, duration - step * timeStep)
    const actualRx = (diffusivity * dt) / (dx * dx),
      actualRy = (diffusivity * dt) / (dy * dy)
    const next = values.map((row) => row.slice())
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        if (boundary === 'fixed' && (i === 0 || i === columns - 1 || j === 0 || j === rows - 1)) {
          next[j][i] = 0
          continue
        }
        const center = values[j][i]
        const left = values[j][i > 0 ? i - 1 : 1]
        const right = values[j][i < columns - 1 ? i + 1 : columns - 2]
        const down = values[j > 0 ? j - 1 : 1][i]
        const up = values[j < rows - 1 ? j + 1 : rows - 2][i]
        next[j][i] = center + actualRx * (left - 2 * center + right) + actualRy * (down - 2 * center + up)
      }
    values = next
  }
  const time = duration
  let squareSum = 0,
    maxError = 0
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const error = Math.abs(values[j][i] - diffusion2DExact(config, x[i], y[j], time))
      squareSum += error * error
      maxError = Math.max(maxError, error)
    }
  return { x, y, values, time, stability, limit, rmsError: Math.sqrt(squareSum / (rows * columns)), maxError }
}

export function compareDiffusionRefinement(config: Diffusion2DConfig) {
  const coarse = solveDiffusion2D({
    ...config,
    columns: Math.max(5, Math.ceil((config.columns + 1) / 2)),
    rows: Math.max(5, Math.ceil((config.rows + 1) / 2)),
  })
  const fine = solveDiffusion2D(config)
  return {
    coarse,
    fine,
    observedOrder:
      coarse.rmsError > 0 && fine.rmsError > 0 ? Math.log2(coarse.rmsError / fine.rmsError) : null,
  }
}
