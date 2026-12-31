import { compileExpression, numeric, type Scope } from './math'

export interface ODESample {
  t: number
  y: number
}
export interface ODEInput {
  expression: string
  t0: number
  y0: number
  tEnd: number
  steps: number
}

/** Fixed-step classical fourth-order Runge-Kutta (RK4) for y' = f(t, y). */
export function solveIVP({ expression, t0, y0, tEnd, steps }: ODEInput): ODESample[] {
  if (![t0, y0, tEnd].every(Number.isFinite))
    throw new Error('Initial values and interval must be finite numbers.')
  if (t0 === tEnd) throw new Error('The interval endpoint must differ from the initial t value.')
  if (!Number.isInteger(steps) || steps < 1 || steps > 10000)
    throw new Error('Use between 1 and 10,000 steps.')
  const derivative = compileExpression(expression)
  const evaluate = (t: number, y: number) => {
    let value: number
    try {
      value = numeric(derivative({ t, y } satisfies Scope))
    } catch {
      throw new Error('The derivative could not be evaluated. Use an expression in t and y.')
    }
    if (!Number.isFinite(value))
      throw new Error('The derivative became non-finite; try a shorter interval or smaller steps.')
    return value
  }
  const h = (tEnd - t0) / steps
  const samples: ODESample[] = [{ t: t0, y: y0 }]
  let t = t0,
    y = y0
  for (let i = 0; i < steps; i++) {
    const k1 = evaluate(t, y)
    const k2 = evaluate(t + h / 2, y + (h * k1) / 2)
    const k3 = evaluate(t + h / 2, y + (h * k2) / 2)
    const k4 = evaluate(t + h, y + h * k3)
    const nextY = y + (h * (k1 + 2 * k2 + 2 * k3 + k4)) / 6
    const nextT = i === steps - 1 ? tEnd : t0 + (i + 1) * h
    if (!Number.isFinite(nextY))
      throw new Error('The solution became non-finite; try a shorter interval or smaller steps.')
    t = nextT
    y = nextY
    samples.push({ t, y })
  }
  return samples
}
