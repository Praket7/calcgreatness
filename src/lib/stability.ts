export type StabilityMethod = 'euler' | 'rk4' | 'backward-euler' | 'trapezoidal'
export type StabilityProblem = 'decay' | 'oscillator'

export const STABILITY_METHODS: Record<
  StabilityMethod,
  { label: string; kind: 'explicit' | 'implicit'; formula: string }
> = {
  euler: { label: 'Forward Euler', kind: 'explicit', formula: '1 + z' },
  rk4: { label: 'RK4', kind: 'explicit', formula: '1 + z + z²/2 + z³/6 + z⁴/24' },
  'backward-euler': { label: 'Backward Euler', kind: 'implicit', formula: '1 / (1 − z)' },
  trapezoidal: { label: 'Trapezoidal', kind: 'implicit', formula: '(1 + z/2) / (1 − z/2)' },
}

export function stabilityAmplification(
  method: StabilityMethod,
  z: { re: number; im: number },
): { re: number; im: number } {
  const { re: x, im: y } = z
  if (method === 'euler') return { re: 1 + x, im: y }
  if (method === 'rk4') {
    const z2 = { re: x * x - y * y, im: 2 * x * y }
    const z3 = { re: z2.re * x - z2.im * y, im: z2.re * y + z2.im * x }
    const z4 = { re: z3.re * x - z3.im * y, im: z3.re * y + z3.im * x }
    return { re: 1 + x + z2.re / 2 + z3.re / 6 + z4.re / 24, im: y + z2.im / 2 + z3.im / 6 + z4.im / 24 }
  }
  const a = method === 'backward-euler' ? { re: 1, im: 0 } : { re: 1 + x / 2, im: y / 2 }
  const b = method === 'backward-euler' ? { re: 1 - x, im: -y } : { re: 1 - x / 2, im: -y / 2 }
  const denominator = b.re * b.re + b.im * b.im
  if (denominator === 0) return { re: Infinity, im: Infinity }
  return { re: (a.re * b.re + a.im * b.im) / denominator, im: (a.im * b.re - a.re * b.im) / denominator }
}

export function amplificationMagnitude(method: StabilityMethod, z: { re: number; im: number }): number {
  const value = stabilityAmplification(method, z)
  return Math.hypot(value.re, value.im)
}

export interface StabilityRun {
  samples: { t: number; exact: number; numerical: number }[]
  z: { re: number; im: number }
  stable: boolean
  amplification: number
}

/** Exact scalar reference systems y' = λy advanced by a one-step stability function. */
export function runStabilityReference(
  method: StabilityMethod,
  problem: StabilityProblem,
  step: number,
  rate: number,
  steps: number,
  initial = 1,
): StabilityRun {
  if (![step, rate, initial].every(Number.isFinite) || step <= 0 || rate <= 0)
    throw new Error(
      'Step size and rate must be finite and greater than zero; the initial value must be finite.',
    )
  if (!Number.isInteger(steps) || steps < 1 || steps > 500)
    throw new Error('Use an integer step count from 1 to 500.')
  const z = problem === 'decay' ? { re: -step * rate, im: 0 } : { re: 0, im: step * rate }
  const factor = stabilityAmplification(method, z)
  const amplification = Math.hypot(factor.re, factor.im)
  if (!Number.isFinite(amplification))
    throw new Error('The amplification factor is singular for this step size.')
  const samples = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i * step
    const powerRe = Math.pow(amplification, i)
    const angle = Math.atan2(factor.im, factor.re) * i
    return {
      t,
      exact: problem === 'decay' ? initial * Math.exp(-rate * t) : initial * Math.cos(rate * t),
      numerical: initial * powerRe * (problem === 'decay' ? 1 : Math.cos(angle)),
    }
  })
  if (samples.some((sample) => !Number.isFinite(sample.exact) || !Number.isFinite(sample.numerical)))
    throw new Error('The reference trajectory overflowed; reduce the step size, rate, or step count.')
  return { samples, z, stable: amplification <= 1 + 1e-12, amplification }
}
