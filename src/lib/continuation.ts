import { compileExpression, numeric } from './math'

export interface ContinuationInput {
  expression: string
  parameter: string
  startParameter: number
  endParameter: number
  initialX: number
  tolerance: number
  initialStep: number
  maxSteps: number
}

export interface ContinuationPoint {
  step: number
  x: number
  parameter: number
  residual: number
  correctionIterations: number
  arclength: number
}

export interface ContinuationResult {
  points: ContinuationPoint[]
  reachedTarget: boolean
  attemptedSteps: number
  rejectedSteps: number
  minStep: number
  maxStep: number
}

const MAX_CORRECTIONS = 14

/** Track a scalar solution branch F(x, p)=0 with a pseudo-arclength predictor/corrector. */
export function continueRoot(input: ContinuationInput): ContinuationResult {
  const { expression, parameter, startParameter, endParameter, initialX, tolerance, initialStep, maxSteps } =
    input
  if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(parameter) || parameter === 'x')
    throw new Error('Use a parameter name such as a or lambda; x is reserved for the unknown.')
  if (![startParameter, endParameter, initialX, tolerance, initialStep].every(Number.isFinite))
    throw new Error('All values must be finite numbers.')
  if (startParameter === endParameter) throw new Error('Start and target parameter values must differ.')
  if (tolerance <= 0) throw new Error('Tolerance must be positive.')
  if (initialStep <= 0) throw new Error('Arc step must be positive.')
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 1000)
    throw new Error('Use between 1 and 1,000 continuation steps.')

  const compiled = compileExpression(expression, [], ['x', parameter])
  const evaluate = (x: number, p: number) => {
    let value: number
    try {
      value = numeric(compiled({ x, [parameter]: p }))
    } catch {
      throw new Error(`Could not evaluate F(x, ${parameter}). Check the expression and parameter name.`)
    }
    if (!Number.isFinite(value))
      throw new Error(`F(x, ${parameter}) became non-finite near x = ${x}, ${parameter} = ${p}.`)
    return value
  }
  const derivative = (x: number, p: number, axis: 'x' | 'p') => {
    const value = axis === 'x' ? x : p
    const h = Math.cbrt(Number.EPSILON) * Math.max(1, Math.abs(value))
    return axis === 'x'
      ? (evaluate(x + h, p) - evaluate(x - h, p)) / (2 * h)
      : (evaluate(x, p + h) - evaluate(x, p - h)) / (2 * h)
  }
  const correctAtParameter = (seed: number, p: number) => {
    let x = seed
    for (let i = 0; i <= MAX_CORRECTIONS; i++) {
      const fx = evaluate(x, p)
      if (Math.abs(fx) <= tolerance) return { x, residual: Math.abs(fx), iterations: i }
      if (i === MAX_CORRECTIONS) break
      const slope = derivative(x, p, 'x')
      if (!Number.isFinite(slope) || Math.abs(slope) < 1e-13)
        throw new Error(
          'The starting root is singular. Choose a better initial x or a nearby start parameter.',
        )
      const next = x - fx / slope
      if (!Number.isFinite(next)) break
      x = next
    }
    throw new Error(
      'Could not converge to a starting root at the start parameter. Adjust the initial x or tolerance.',
    )
  }

  const start = correctAtParameter(initialX, startParameter)
  let x = start.x,
    p = startParameter
  const points: ContinuationPoint[] = [
    {
      step: 0,
      x,
      parameter: p,
      residual: start.residual,
      correctionIterations: start.iterations,
      arclength: 0,
    },
  ]
  let tx = derivative(x, p, 'p'),
    tp = -derivative(x, p, 'x')
  let norm = Math.hypot(tx, tp)
  if (!Number.isFinite(norm) || norm < 1e-14)
    throw new Error('The starting point has no measurable branch direction. Choose a nearby start parameter.')
  tx /= norm
  tp /= norm
  if (Math.sign(tp) !== Math.sign(endParameter - startParameter)) {
    tx = -tx
    tp = -tp
  }
  let ds = initialStep,
    arc = 0,
    rejectedSteps = 0,
    attemptedSteps = 0
  let minStep = Infinity,
    maxStep = 0

  for (let step = 1; step <= maxSteps; step++) {
    let accepted = false
    while (!accepted) {
      attemptedSteps++
      if (attemptedSteps > maxSteps * 12)
        return { points, reachedTarget: false, attemptedSteps, rejectedSteps, minStep, maxStep }
      const guessX = x + ds * tx,
        guessP = p + ds * tp
      let cx = guessX,
        cp = guessP,
        corrections = 0,
        ok = false
      for (; corrections <= MAX_CORRECTIONS; corrections++) {
        const f = evaluate(cx, cp)
        const constraint = (cx - guessX) * tx + (cp - guessP) * tp
        if (Math.max(Math.abs(f), Math.abs(constraint)) <= tolerance) {
          ok = true
          break
        }
        const fx = derivative(cx, cp, 'x'),
          fp = derivative(cx, cp, 'p')
        const det = fx * tp - fp * tx
        if (!Number.isFinite(det) || Math.abs(det) < 1e-14) break
        const dx = (-f * tp + fp * constraint) / det
        const dp = (-fx * constraint + tx * f) / det
        cx += dx
        cp += dp
        if (!Number.isFinite(cx) || !Number.isFinite(cp)) break
      }
      if (!ok) {
        rejectedSteps++
        ds /= 2
        if (ds < initialStep / 256)
          return {
            points,
            reachedTarget: false,
            attemptedSteps,
            rejectedSteps,
            minStep: minStep === Infinity ? ds : minStep,
            maxStep,
          }
        continue
      }
      const distance = Math.hypot(cx - x, cp - p)
      minStep = Math.min(minStep, distance)
      maxStep = Math.max(maxStep, distance)
      const nextResidual = Math.abs(evaluate(cx, cp))
      if ((endParameter - p) * (endParameter - cp) <= 0) {
        const fraction = (endParameter - p) / (cp - p)
        const terminalSeed = x + fraction * (cx - x)
        try {
          const terminal = correctAtParameter(terminalSeed, endParameter)
          arc += Math.hypot(terminal.x - x, endParameter - p)
          points.push({
            step,
            x: terminal.x,
            parameter: endParameter,
            residual: terminal.residual,
            correctionIterations: terminal.iterations,
            arclength: arc,
          })
          return { points, reachedTarget: true, attemptedSteps, rejectedSteps, minStep, maxStep }
        } catch {
          /* The branch can turn before it reaches the target parameter. Keep tracking it. */
        }
      }
      arc += distance
      points.push({
        step,
        x: cx,
        parameter: cp,
        residual: nextResidual,
        correctionIterations: corrections,
        arclength: arc,
      })
      let nextTx = derivative(cx, cp, 'p'),
        nextTp = -derivative(cx, cp, 'x')
      norm = Math.hypot(nextTx, nextTp)
      if (!Number.isFinite(norm) || norm < 1e-14)
        return { points, reachedTarget: false, attemptedSteps, rejectedSteps, minStep, maxStep }
      nextTx /= norm
      nextTp /= norm
      if (nextTx * tx + nextTp * tp < 0) {
        nextTx = -nextTx
        nextTp = -nextTp
      }
      x = cx
      p = cp
      tx = nextTx
      tp = nextTp
      ds = corrections <= 3 ? Math.min(initialStep, ds * 1.35) : corrections >= 8 ? ds / 1.5 : ds
      accepted = true
    }
  }
  return { points, reachedTarget: false, attemptedSteps, rejectedSteps, minStep, maxStep }
}
