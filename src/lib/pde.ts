export type PDEKind = 'heat' | 'wave'
export type BoundaryCondition = 'fixed' | 'insulated'
export type PDEConfig = {
  kind: PDEKind
  boundary: BoundaryCondition
  length: number
  points: number
  duration: number
  timeStep: number
  coefficient: number
}
export type PDEResult = { x: number[]; times: number[]; values: number[][]; stability: number; limit: number }

export function stabilityInfo(config: PDEConfig) {
  const dx = config.length / (config.points - 1)
  const stability =
    config.kind === 'heat'
      ? (config.coefficient * config.timeStep) / (dx * dx)
      : (config.coefficient * config.timeStep) / dx
  return { stability, limit: config.kind === 'heat' ? 0.5 : 1 }
}

export function solvePDE(config: PDEConfig): PDEResult {
  const { kind, boundary, length, points, duration, timeStep, coefficient } = config
  if (!Number.isFinite(length) || length <= 0 || !Number.isInteger(points) || points < 8 || points > 160)
    throw new Error('Use 8 to 160 spatial points and a positive rod length.')
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    !Number.isFinite(timeStep) ||
    timeStep <= 0 ||
    !Number.isFinite(coefficient) ||
    coefficient <= 0
  )
    throw new Error('Duration, time step, and equation coefficient must be positive.')
  const { stability, limit } = stabilityInfo(config)
  if (stability > limit + 1e-12)
    throw new Error(
      `Unstable time step: stability number ${stability.toFixed(3)} exceeds ${limit}. Reduce Δt.`,
    )
  const steps = Math.ceil(duration / timeStep)
  if (steps > 20_000) throw new Error('Choose a larger time step or shorter duration (maximum 20,000 steps).')
  const dx = length / (points - 1)
  const x = Array.from({ length: points }, (_, i) => i * dx)
  const values = [
    x.map((position) =>
      boundary === 'fixed'
        ? Math.sin((Math.PI * position) / length)
        : Math.cos((Math.PI * position) / length),
    ),
  ]
  const times = [0]
  const fixed = (row: number[]) => {
    if (boundary === 'fixed') {
      row[0] = 0
      row[points - 1] = 0
    }
  }
  const sampleEvery = Math.max(1, Math.ceil(steps / 400))
  let prior = values[0]
  let current = kind === 'wave' ? prior.map((value) => value) : prior
  const ratio = stability
  for (let step = 1; step <= steps; step++) {
    const dt = Math.min(timeStep, duration - (step - 1) * timeStep)
    const q = kind === 'heat' ? (coefficient * dt) / (dx * dx) : (coefficient * dt) / dx
    const next = current.slice()
    if (kind === 'heat') {
      for (let i = 1; i < points - 1; i++)
        next[i] = current[i] + q * (current[i - 1] - 2 * current[i] + current[i + 1])
      if (boundary === 'insulated') {
        next[0] = current[0] + 2 * q * (current[1] - current[0])
        next[points - 1] = current[points - 1] + 2 * q * (current[points - 2] - current[points - 1])
      }
    } else {
      const waveQ = q * q
      if (step === 1) {
        for (let i = 1; i < points - 1; i++)
          next[i] = current[i] + 0.5 * waveQ * (current[i - 1] - 2 * current[i] + current[i + 1])
      } else {
        for (let i = 1; i < points - 1; i++)
          next[i] = 2 * current[i] - prior[i] + waveQ * (current[i - 1] - 2 * current[i] + current[i + 1])
      }
      if (boundary === 'insulated') {
        next[0] = 2 * current[0] - prior[0] + 2 * waveQ * (current[1] - current[0])
        next[points - 1] =
          2 * current[points - 1] -
          prior[points - 1] +
          2 * waveQ * (current[points - 2] - current[points - 1])
      }
    }
    fixed(next)
    prior = current
    current = next
    const time = Math.min(duration, step * timeStep)
    if (step % sampleEvery === 0 || step === steps) {
      times.push(time)
      values.push(next)
    }
  }
  return { x, times, values, stability: ratio, limit }
}
