import { compileExpression, numeric } from './math'

export type RootMethod = 'bisection' | 'newton' | 'secant'
export interface RootStep {
  iteration: number
  x: number
  fx: number
  error: number
  left?: number
  right?: number
}
export interface RootInput {
  expression: string
  method: RootMethod
  tolerance: number
  maxIterations: number
  lower?: number
  upper?: number
  initial?: number
  second?: number
}
export interface RootResult {
  root: number
  residual: number
  converged: boolean
  steps: RootStep[]
}

export function findRoot({
  expression,
  method,
  tolerance,
  maxIterations,
  lower,
  upper,
  initial,
  second,
}: RootInput): RootResult {
  if (!(tolerance > 0) || !Number.isFinite(tolerance))
    throw new Error('Tolerance must be a positive finite number.')
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 100)
    throw new Error('Use between 1 and 100 iterations.')
  const compiled = compileExpression(expression, [], ['x'])
  const f = (x: number) => {
    const value = numeric(compiled({ x }))
    if (!Number.isFinite(value))
      throw new Error(`f(x) is not finite at x = ${x}. Try a different starting value or interval.`)
    return value
  }
  const steps: RootStep[] = []
  const finish = (x: number): RootResult => ({
    root: x,
    residual: Math.abs(f(x)),
    converged: Math.abs(f(x)) <= tolerance || (steps.at(-1)?.error ?? Infinity) <= tolerance,
    steps,
  })
  if (method === 'bisection') {
    if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower! >= upper!)
      throw new Error('Enter finite bounds with lower less than upper.')
    let a = lower!,
      b = upper!,
      fa = f(a),
      fb = f(b)
    if (fa === 0) {
      steps.push({ iteration: 0, x: a, fx: fa, error: 0, left: a, right: b })
      return finish(a)
    }
    if (fb === 0) {
      steps.push({ iteration: 0, x: b, fx: fb, error: 0, left: a, right: b })
      return finish(b)
    }
    if (Math.sign(fa) === Math.sign(fb))
      throw new Error('Bisection needs an interval whose endpoint values have opposite signs.')
    for (let i = 1; i <= maxIterations; i++) {
      const mid = a / 2 + b / 2,
        fm = f(mid),
        error = (b - a) / 2
      steps.push({ iteration: i, x: mid, fx: fm, error, left: a, right: b })
      if (Math.abs(fm) <= tolerance || error <= tolerance) return finish(mid)
      if (Math.sign(fm) === Math.sign(fa)) {
        a = mid
        fa = fm
      } else {
        b = mid
        fb = fm
      }
      void fb
    }
    return finish(steps.at(-1)!.x)
  }
  if (!Number.isFinite(initial)) throw new Error('Enter a finite initial guess.')
  let x = initial!,
    previous = second
  if (method === 'secant' && (!Number.isFinite(previous) || previous === x))
    throw new Error('Secant needs a distinct finite second guess.')
  let fx = f(x)
  steps.push({ iteration: 0, x, fx, error: Infinity })
  if (Math.abs(fx) <= tolerance) {
    steps[0].error = 0
    return finish(x)
  }
  for (let i = 1; i <= maxIterations; i++) {
    let next: number
    if (method === 'newton') {
      const h = Math.sqrt(Number.EPSILON) * Math.max(1, Math.abs(x))
      const slope = (f(x + h) - f(x - h)) / (2 * h)
      if (!Number.isFinite(slope) || Math.abs(slope) < 1e-14)
        throw new Error(`Derivative is too small near x = ${x}. Choose another initial guess.`)
      next = x - fx / slope
    } else {
      const old = previous!,
        oldFx = f(old),
        denominator = fx - oldFx
      if (denominator === 0)
        throw new Error('The secant step has a zero denominator. Choose different guesses.')
      next = x - (fx * (x - old)) / denominator
      previous = x
    }
    if (!Number.isFinite(next))
      throw new Error('The method produced a non-finite estimate. Choose different starting values.')
    const nextFx = f(next),
      error = Math.abs(next - x)
    steps.push({ iteration: i, x: next, fx: nextFx, error })
    x = next
    fx = nextFx
    if (Math.abs(fx) <= tolerance || error <= tolerance) return finish(x)
  }
  return finish(x)
}
