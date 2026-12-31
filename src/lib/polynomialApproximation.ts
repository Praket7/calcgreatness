export type ReferenceFunctionId = 'runge' | 'exponential' | 'oscillatory' | 'absolute'

export interface ReferenceFunction {
  id: ReferenceFunctionId
  label: string
  expression: string
  evaluate: (x: number) => number
}

export const REFERENCE_FUNCTIONS: ReferenceFunction[] = [
  {
    id: 'runge',
    label: 'Runge function',
    expression: '1 / (1 + 25x²)',
    evaluate: (x) => 1 / (1 + 25 * x * x),
  },
  { id: 'exponential', label: 'Exponential', expression: 'eˣ', evaluate: (x) => Math.exp(x) },
  { id: 'oscillatory', label: 'Oscillatory', expression: 'cos(8x)', evaluate: (x) => Math.cos(8 * x) },
  { id: 'absolute', label: 'Absolute value', expression: '|x|', evaluate: (x) => Math.abs(x) },
]

export type NodeMethod = 'chebyshev' | 'equally-spaced'
export type ApproximationPoint = [x: number, y: number]

export function chebyshevNodes(count: number, min = -1, max = 1): number[] {
  validateInputs(count, min, max)
  const center = min / 2 + max / 2
  const halfWidth = max / 2 - min / 2
  return Array.from(
    { length: count },
    (_, index) => center + halfWidth * Math.cos(((2 * index + 1) * Math.PI) / (2 * count)),
  ).sort((a, b) => a - b)
}

export function equallySpacedNodes(count: number, min = -1, max = 1): number[] {
  validateInputs(count, min, max)
  const step = (max - min) / (count - 1)
  return Array.from({ length: count }, (_, index) => (index === count - 1 ? max : min + index * step))
}

function validateInputs(count: number, min: number, max: number): void {
  if (!Number.isInteger(count) || count < 2 || count > 32)
    throw new Error('Choose between 2 and 32 interpolation nodes.')
  if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max)
    throw new Error(
      'The interval endpoints must be finite, with the lower endpoint smaller than the upper endpoint.',
    )
  if (!Number.isFinite(max - min)) throw new Error('The interval is too wide to represent safely.')
}

export function interpolateBarycentric(points: ApproximationPoint[]): (x: number) => number {
  if (points.length < 2 || points.length > 32)
    throw new Error('Interpolation requires between 2 and 32 nodes.')
  if (points.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y)))
    throw new Error('All interpolation nodes and values must be finite.')
  const sorted = points.map((point) => [...point] as ApproximationPoint).sort((a, b) => a[0] - b[0])
  for (let i = 1; i < sorted.length; i++)
    if (sorted[i][0] === sorted[i - 1][0]) throw new Error('Interpolation nodes must have distinct x values.')
  // Normalize weights to avoid overflow for clustered or high-degree nodes.
  const rawWeights = sorted.map(([x], i) => {
    let sign = 1,
      logMagnitude = 0
    for (let j = 0; j < sorted.length; j++)
      if (j !== i) {
        const delta = x - sorted[j][0]
        sign *= Math.sign(delta)
        logMagnitude -= Math.log(Math.abs(delta))
      }
    return { sign, logMagnitude }
  })
  const largestLog = Math.max(...rawWeights.map((weight) => weight.logMagnitude))
  const weights = rawWeights.map((weight) => weight.sign * Math.exp(weight.logMagnitude - largestLog))
  return (x) => {
    if (!Number.isFinite(x)) return NaN
    let numerator = 0,
      denominator = 0
    for (let i = 0; i < sorted.length; i++) {
      const [node, value] = sorted[i]
      if (x === node) return value
      const term = weights[i] / (x - node)
      numerator += term * value
      denominator += term
    }
    const result = numerator / denominator
    return Number.isFinite(result) ? result : NaN
  }
}

export interface ApproximationComparison {
  nodes: number
  maxAbsoluteError: number
  rmsError: number
  sampledValues: ApproximationPoint[]
  errors: ApproximationPoint[]
  interpolant: (x: number) => number
}

export interface PolynomialApproximationResult {
  reference: ReferenceFunction
  min: number
  max: number
  chebyshev: ApproximationComparison
  equallySpaced: ApproximationComparison
  sampleCount: number
}

export function compareInterpolants(
  reference: ReferenceFunction,
  count: number,
  min = -1,
  max = 1,
  sampleCount = 801,
): PolynomialApproximationResult {
  validateInputs(count, min, max)
  if (!Number.isInteger(sampleCount) || sampleCount < 101 || sampleCount > 10001)
    throw new Error('The error grid must contain between 101 and 10,001 samples.')
  const make = (nodeXs: number[]): ApproximationComparison => {
    const points = nodeXs.map((x) => [x, reference.evaluate(x)] as ApproximationPoint)
    if (points.some(([, y]) => !Number.isFinite(y)))
      throw new Error(`${reference.label} returned a non-finite value at an interpolation node.`)
    const interpolant = interpolateBarycentric(points)
    let maxAbsoluteError = 0,
      sumSquaredError = 0
    const sampledValues: ApproximationPoint[] = [],
      errors: ApproximationPoint[] = []
    for (let index = 0; index < sampleCount; index++) {
      const x = index === sampleCount - 1 ? max : min + ((max - min) * index) / (sampleCount - 1)
      const actual = reference.evaluate(x),
        estimate = interpolant(x)
      if (!Number.isFinite(actual) || !Number.isFinite(estimate))
        throw new Error(`${reference.label} produced a non-finite result on the error grid.`)
      const error = Math.abs(actual - estimate)
      if (!Number.isFinite(error))
        throw new Error('The interpolation error is too large to represent safely.')
      maxAbsoluteError = Math.max(maxAbsoluteError, error)
      sumSquaredError += error * error
      if (!Number.isFinite(sumSquaredError))
        throw new Error('The interpolation error is too large to summarize safely.')
      sampledValues.push([x, estimate])
      errors.push([x, error])
    }
    return {
      nodes: nodeXs.length,
      maxAbsoluteError,
      rmsError: Math.sqrt(sumSquaredError / sampleCount),
      sampledValues,
      errors,
      interpolant,
    }
  }
  return {
    reference,
    min,
    max,
    chebyshev: make(chebyshevNodes(count, min, max)),
    equallySpaced: make(equallySpacedNodes(count, min, max)),
    sampleCount,
  }
}
