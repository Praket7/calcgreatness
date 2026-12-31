import { compileExpression, derivative, isConstantName, isFunctionName, numeric } from './math'
import { solveIVP } from './ode'

export type SensitivityParameter = { name: string; base: number; low: number; high: number }
export type SweepPoint = { parameter: number; output: number | null }
export type ParameterEffect = {
  name: string
  base: number
  lowOutput: number | null
  highOutput: number | null
  lowDelta: number | null
  highDelta: number | null
  magnitude: number
}
export type SensitivityResult = { baseline: number; sweep: SweepPoint[]; effects: ParameterEffect[] }

export type ODESensitivityInput = {
  expression: string
  parameter: string
  parameterValue: number
  uncertainty: number
  t0: number
  y0: number
  tEnd: number
  steps: number
}
export type ODESensitivityPoint = { t: number; y: number; value: number; lower: number; upper: number }
export type ODESensitivityResult = {
  points: ODESensitivityPoint[]
  finalValue: number
  derivative: number
  finiteDifference: number
  absoluteDifference: number
  relativeDifference: number
  parameterLower: number
  parameterUpper: number
}

/** Integrates y' = f(t,y,p) and its variational equation S' = f_y S + f_p with RK4.
 * The uncertainty band is the pointwise envelope of two additional RK4 solves at p ± uncertainty.
 */
export function analyzeODESensitivity(input: ODESensitivityInput): ODESensitivityResult {
  const { expression, parameter, parameterValue, uncertainty, t0, y0, tEnd, steps } = input
  if (
    !/^[A-Za-z][A-Za-z0-9_]*$/.test(parameter) ||
    ['t', 'y'].includes(parameter) ||
    isConstantName(parameter) ||
    isFunctionName(parameter)
  )
    throw new Error('Use a parameter name distinct from t and y.')
  if (![parameterValue, uncertainty, t0, y0, tEnd].every(Number.isFinite))
    throw new Error('Enter finite values for the parameter, uncertainty, and initial value problem.')
  if (uncertainty < 0) throw new Error('Parameter uncertainty must be zero or greater.')
  if (!Number.isInteger(steps) || steps < 1 || steps > 2000)
    throw new Error('Use between 1 and 2,000 steps for sensitivity analysis.')
  const fy = compileExpression(derivative(expression, 'y'), [], ['t', 'y', parameter])
  const fp = compileExpression(derivative(expression, parameter), [], ['t', 'y', parameter])
  const fEval = compileExpression(expression, [], ['t', 'y', parameter])
  const evaluate = (fn: ReturnType<typeof compileExpression>, t: number, y: number, p: number) => {
    const value = numeric(fn({ t, y, [parameter]: p }))
    if (!Number.isFinite(value))
      throw new Error('A derivative became non-finite; check the equation and parameter range.')
    return value
  }
  const h = (tEnd - t0) / steps
  const points: ODESensitivityPoint[] = []
  let t = t0,
    y = y0,
    s = 0
  const rhs = (time: number, state: number, sensitivity: number) =>
    [
      evaluate(fEval, time, state, parameterValue),
      evaluate(fy, time, state, parameterValue) * sensitivity + evaluate(fp, time, state, parameterValue),
    ] as const
  points.push({ t, y, value: s, lower: 0, upper: 0 })
  for (let i = 0; i < steps; i++) {
    const [k1, l1] = rhs(t, y, s),
      [k2, l2] = rhs(t + h / 2, y + (h * k1) / 2, s + (h * l1) / 2)
    const [k3, l3] = rhs(t + h / 2, y + (h * k2) / 2, s + (h * l2) / 2),
      [k4, l4] = rhs(t + h, y + h * k3, s + h * l3)
    y += (h * (k1 + 2 * k2 + 2 * k3 + k4)) / 6
    s += (h * (l1 + 2 * l2 + 2 * l3 + l4)) / 6
    t = i === steps - 1 ? tEnd : t0 + (i + 1) * h
    if (!Number.isFinite(y) || !Number.isFinite(s))
      throw new Error(
        'The solution or parameter derivative became non-finite; try a shorter interval or smaller steps.',
      )
    points.push({ t, y, value: s, lower: 0, upper: 0 })
  }
  const parameterLower = parameterValue - uncertainty,
    parameterUpper = parameterValue + uncertainty
  // solveIVP's expression scope is intentionally t,y only; substitute the parameter as a numeric literal safely.
  const withParameter = (p: number) => expression.replace(new RegExp(`\\b${parameter}\\b`, 'g'), `(${p})`)
  const solveAt = (p: number) =>
    solveIVP({ expression: withParameter(p), t0, y0, tEnd, steps }).map((sample) => sample.y)
  const lowValues = solveIVP({ expression: withParameter(parameterLower), t0, y0, tEnd, steps }).map(
    (sample) => sample.y,
  )
  const highValues = solveIVP({ expression: withParameter(parameterUpper), t0, y0, tEnd, steps }).map(
    (sample) => sample.y,
  )
  const baseValues = solveAt(parameterValue)
  for (let i = 0; i < points.length; i++) {
    points[i].lower = Math.min(lowValues[i], highValues[i], baseValues[i])
    points[i].upper = Math.max(lowValues[i], highValues[i], baseValues[i])
  }
  const delta = Math.max(Math.abs(parameterValue) * 1e-5, 1e-6)
  const plus = solveIVP({ expression: withParameter(parameterValue + delta), t0, y0, tEnd, steps }).at(-1)!.y
  const minus = solveIVP({ expression: withParameter(parameterValue - delta), t0, y0, tEnd, steps }).at(-1)!.y
  const finiteDifference = (plus - minus) / (2 * delta),
    derivativeValue = points.at(-1)!.value
  const absoluteDifference = Math.abs(derivativeValue - finiteDifference)
  return {
    points,
    finalValue: points.at(-1)!.y,
    derivative: derivativeValue,
    finiteDifference,
    absoluteDifference,
    relativeDifference:
      absoluteDifference / Math.max(Math.abs(derivativeValue), Math.abs(finiteDifference), 1e-12),
    parameterLower,
    parameterUpper,
  }
}

export function analyzeSensitivity(
  expression: string,
  parameters: SensitivityParameter[],
  sweepName: string,
  samples: number,
): SensitivityResult {
  if (parameters.length < 1 || parameters.length > 12) throw new Error('Add between 1 and 12 parameters.')
  if (!Number.isInteger(samples) || samples < 2 || samples > 101)
    throw new Error('Choose between 2 and 101 sweep samples.')
  const names = new Set<string>()
  for (const p of parameters) {
    if (
      !/^[A-Za-z][A-Za-z0-9_]*$/.test(p.name) ||
      ['pi', 'e', 'i', 'Infinity', 'NaN', 'true', 'false'].includes(p.name)
    )
      throw new Error(`“${p.name}” is not a valid parameter name.`)
    if (names.has(p.name)) throw new Error(`Parameter “${p.name}” is listed more than once.`)
    names.add(p.name)
    if (![p.base, p.low, p.high].every(Number.isFinite))
      throw new Error(`Enter finite values for “${p.name}”.`)
    if (p.low > p.base || p.base > p.high || p.low === p.high)
      throw new Error(`For “${p.name}”, set low ≤ base ≤ high and use a nonzero range.`)
  }
  if (!names.has(sweepName)) throw new Error('Choose a parameter to sweep.')
  const evaluate = compileExpression(expression, [], [...names])
  const scope = Object.fromEntries(parameters.map((p) => [p.name, p.base]))
  const value = (overrides: Record<string, number>) => numeric(evaluate({ ...scope, ...overrides }))
  const baseline = value({})
  if (!Number.isFinite(baseline)) throw new Error('The baseline output is not a finite real number.')
  const effects = parameters
    .map((p) => {
      const low = value({ [p.name]: p.low }),
        high = value({ [p.name]: p.high })
      const lowOutput = Number.isFinite(low) ? low : null,
        highOutput = Number.isFinite(high) ? high : null
      const lowDelta = lowOutput === null ? null : lowOutput - baseline,
        highDelta = highOutput === null ? null : highOutput - baseline
      return {
        name: p.name,
        base: p.base,
        lowOutput,
        highOutput,
        lowDelta,
        highDelta,
        magnitude: Math.max(Math.abs(lowDelta ?? 0), Math.abs(highDelta ?? 0)),
      }
    })
    .sort((a, b) => b.magnitude - a.magnitude)
  const parameter = parameters.find((p) => p.name === sweepName)!
  const sweep = Array.from({ length: samples }, (_, i) => {
    const x = parameter.low + ((parameter.high - parameter.low) * i) / (samples - 1),
      y = value({ [sweepName]: x })
    return { parameter: x, output: Number.isFinite(y) ? y : null }
  })
  return { baseline, sweep, effects }
}
