export type SymbolicODEInput = {
  a: number
  b: number
  c: number
  t0: number
  y0: number
  v0?: number
  tEnd: number
  samples?: number
}

export type SymbolicODEResult = {
  formula: string
  order: 1 | 2
  evaluate: (t: number) => number
  firstDerivative: (t: number) => number
  secondDerivative: (t: number) => number
  maxSubstitutionResidual: number
  initialValueResidual: number
  initialSlopeResidual: number | null
}

/** Solves a*y'' + b*y' + c*y = 0 for real constant coefficients. */
export function solveConstantCoefficientODE(input: SymbolicODEInput): SymbolicODEResult {
  const { a, b, c, t0, y0, tEnd } = input
  const v0 = input.v0 ?? 0
  if (![a, b, c, t0, y0, v0, tEnd].every(Number.isFinite))
    throw new Error('Coefficients and initial values must be finite numbers.')
  if (a === 0 && b === 0)
    throw new Error('Use a nonzero y′ or y″ coefficient. Algebraic equations are not supported.')
  const order: 1 | 2 = a === 0 ? 1 : 2
  const x = (t: number) => t - t0
  let formula: string
  let evaluate: (t: number) => number
  let firstDerivative: (t: number) => number
  let secondDerivative: (t: number) => number

  if (order === 1) {
    const r = -c / b
    formula = r === 0 ? `${format(y0)}` : `${format(y0)}·e^(${format(r)}(t − ${format(t0)}))`
    evaluate = (t) => y0 * Math.exp(r * x(t))
    firstDerivative = (t) => r * evaluate(t)
    secondDerivative = (t) => r * r * evaluate(t)
  } else {
    const discriminant = b * b - 4 * a * c
    const scale = Math.max(1, b * b, Math.abs(4 * a * c))
    const tol = Number.EPSILON * 32 * scale
    if (discriminant > tol) {
      const root = Math.sqrt(discriminant)
      const r1 = (-b + root) / (2 * a),
        r2 = (-b - root) / (2 * a)
      const c1 = (v0 - r2 * y0) / (r1 - r2),
        c2 = y0 - c1
      formula = `${format(c1)}·e^(${format(r1)}(t − ${format(t0)})) + ${format(c2)}·e^(${format(r2)}(t − ${format(t0)}))`
      evaluate = (t) => c1 * Math.exp(r1 * x(t)) + c2 * Math.exp(r2 * x(t))
      firstDerivative = (t) => c1 * r1 * Math.exp(r1 * x(t)) + c2 * r2 * Math.exp(r2 * x(t))
      secondDerivative = (t) => c1 * r1 * r1 * Math.exp(r1 * x(t)) + c2 * r2 * r2 * Math.exp(r2 * x(t))
    } else if (discriminant >= -tol) {
      const r = -b / (2 * a),
        d = v0 - r * y0
      formula = `(${format(y0)} + ${format(d)}(t − ${format(t0)}))·e^(${format(r)}(t − ${format(t0)}))`
      evaluate = (t) => (y0 + d * x(t)) * Math.exp(r * x(t))
      firstDerivative = (t) => (d + r * (y0 + d * x(t))) * Math.exp(r * x(t))
      secondDerivative = (t) => (2 * r * d + r * r * (y0 + d * x(t))) * Math.exp(r * x(t))
    } else {
      const alpha = -b / (2 * a),
        beta = Math.sqrt(-discriminant) / (2 * Math.abs(a))
      const d = (v0 - alpha * y0) / beta
      formula = `e^(${format(alpha)}(t − ${format(t0)}))·(${format(y0)} cos(${format(beta)}(t − ${format(t0)})) + ${format(d)} sin(${format(beta)}(t − ${format(t0)})))`
      evaluate = (t) => Math.exp(alpha * x(t)) * (y0 * Math.cos(beta * x(t)) + d * Math.sin(beta * x(t)))
      firstDerivative = (t) =>
        Math.exp(alpha * x(t)) *
        ((alpha * y0 + beta * d) * Math.cos(beta * x(t)) + (alpha * d - beta * y0) * Math.sin(beta * x(t)))
      secondDerivative = (t) =>
        Math.exp(alpha * x(t)) *
        (((alpha * alpha - beta * beta) * y0 + 2 * alpha * beta * d) * Math.cos(beta * x(t)) +
          ((alpha * alpha - beta * beta) * d - 2 * alpha * beta * y0) * Math.sin(beta * x(t)))
    }
  }

  const count = input.samples ?? 65
  if (!Number.isInteger(count) || count < 2 || count > 2001)
    throw new Error('Use between 2 and 2,001 verification points.')
  let maxSubstitutionResidual = 0
  for (let i = 0; i < count; i++) {
    const t = t0 + ((tEnd - t0) * i) / (count - 1)
    const y = evaluate(t),
      yp = firstDerivative(t),
      ypp = secondDerivative(t)
    const residual = a * ypp + b * yp + c * y
    if (![y, yp, ypp, residual].every(Number.isFinite))
      throw new Error(
        'The solution overflowed on this interval. Shorten the interval or change the coefficients.',
      )
    maxSubstitutionResidual = Math.max(maxSubstitutionResidual, Math.abs(residual))
  }
  return {
    formula,
    order,
    evaluate,
    firstDerivative,
    secondDerivative,
    maxSubstitutionResidual,
    initialValueResidual: Math.abs(evaluate(t0) - y0),
    initialSlopeResidual: order === 2 ? Math.abs(firstDerivative(t0) - v0) : null,
  }
}

function format(value: number): string {
  if (Object.is(value, -0) || value === 0) return '0'
  return Number(value.toPrecision(6)).toString()
}
