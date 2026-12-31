import { compileExpression } from './math'

export type ScalarBVP = {
  diffusion: string
  reaction: string
  forcing: string
  left: number
  right: number
  leftValue: number
  rightValue: number
  initialElements: number
  refinementRounds: number
}
export type BVPNode = { x: number; value: number }
export type BVPResult = {
  nodes: BVPNode[]
  indicators: number[]
  estimatedError: number
  elements: number
}
export type AdaptiveBVPResult = { meshes: BVPResult[]; estimateDecreased: boolean }

const gauss: [number, number][] = [
  [-Math.sqrt(3 / 5), 5 / 9],
  [0, 8 / 9],
  [Math.sqrt(3 / 5), 5 / 9],
]
const MAX_ELEMENTS = 1024
const finite = (value: number) => Number.isFinite(value)

function validate(config: ScalarBVP) {
  if (!finite(config.left) || !finite(config.right) || config.right <= config.left)
    throw new Error('The right endpoint must be finite and greater than the left endpoint.')
  if (!finite(config.leftValue) || !finite(config.rightValue))
    throw new Error('Boundary values must be finite numbers.')
  if (!Number.isInteger(config.initialElements) || config.initialElements < 2 || config.initialElements > 128)
    throw new Error('Choose 2 to 128 elements in the starting mesh.')
  if (
    !Number.isInteger(config.refinementRounds) ||
    config.refinementRounds < 1 ||
    config.refinementRounds > 7
  )
    throw new Error('Choose 1 to 7 adaptive refinement rounds.')
  if (config.initialElements * 2 ** config.refinementRounds > MAX_ELEMENTS)
    throw new Error(
      `This refinement can exceed the ${MAX_ELEMENTS}-element limit. Lower the starting mesh or number of rounds.`,
    )
  const p = compileExpression(config.diffusion, [], ['x'])
  const q = compileExpression(config.reaction, [], ['x'])
  const f = compileExpression(config.forcing, [], ['x'])
  const evalAt = (fn: (scope?: Record<string, unknown>) => unknown, x: number, label: string) => {
    let value: number
    try {
      value = Number(fn({ x }))
    } catch {
      throw new Error(`${label} is not defined as a real value at x = ${x.toPrecision(4)}.`)
    }
    if (!finite(value)) throw new Error(`${label} is not finite at x = ${x.toPrecision(4)}.`)
    return value
  }
  return {
    p: (x: number) => evalAt(p, x, 'Diffusion p(x)'),
    q: (x: number) => evalAt(q, x, 'Reaction q(x)'),
    f: (x: number) => evalAt(f, x, 'Forcing f(x)'),
  }
}

function solveMesh(config: ScalarBVP, x: number[], coefficients: ReturnType<typeof validate>): BVPResult {
  const n = x.length - 1
  const diagonal = Array<number>(n + 1).fill(0)
  const upper = Array<number>(n).fill(0)
  const lower = Array<number>(n).fill(0)
  const rhs = Array<number>(n + 1).fill(0)
  for (let e = 0; e < n; e++) {
    const a = x[e],
      b = x[e + 1],
      h = b - a
    let stiffness = 0,
      m00 = 0,
      m01 = 0,
      m11 = 0,
      f0 = 0,
      f1 = 0
    for (const [xi, weight] of gauss) {
      const t = (xi + 1) / 2,
        z = a + h * t,
        scale = (h * weight) / 2
      const p = coefficients.p(z),
        q = coefficients.q(z),
        f = coefficients.f(z)
      if (p <= 0)
        throw new Error(
          `Diffusion p(x) must be positive at the quadrature points; got ${p} at x = ${z.toPrecision(4)}.`,
        )
      const n0 = 1 - t,
        n1 = t
      stiffness += (scale * p) / (h * h)
      m00 += scale * q * n0 * n0
      m01 += scale * q * n0 * n1
      m11 += scale * q * n1 * n1
      f0 += scale * f * n0
      f1 += scale * f * n1
    }
    diagonal[e] += stiffness + m00
    diagonal[e + 1] += stiffness + m11
    upper[e] += -stiffness + m01
    lower[e] += -stiffness + m01
    rhs[e] += f0
    rhs[e + 1] += f1
  }
  // Eliminate prescribed endpoint values before the tridiagonal solve.
  rhs[1] -= lower[0] * config.leftValue
  rhs[n - 1] -= upper[n - 1] * config.rightValue
  diagonal[0] = 1
  lower[0] = 0
  upper[0] = 0
  rhs[0] = config.leftValue
  diagonal[n] = 1
  lower[n - 1] = 0
  upper[n - 1] = 0
  rhs[n] = config.rightValue
  for (let i = 1; i < n; i++) {
    const factor = lower[i - 1] / diagonal[i - 1]
    diagonal[i] -= factor * upper[i - 1]
    rhs[i] -= factor * rhs[i - 1]
  }
  const values = Array<number>(n + 1).fill(0)
  values[0] = config.leftValue
  values[n] = config.rightValue
  if (n > 1) {
    values[n - 1] = rhs[n - 1] / diagonal[n - 1]
    for (let i = n - 2; i >= 1; i--) values[i] = (rhs[i] - upper[i] * values[i + 1]) / diagonal[i]
  }
  if (values.some((value) => !finite(value)))
    throw new Error(
      'The discrete system is singular or produced a non-finite solution. Check the coefficients and boundary values.',
    )

  const indicators: number[] = []
  const flux: number[] = []
  for (let e = 0; e < n; e++)
    flux.push((coefficients.p((x[e] + x[e + 1]) / 2) * (values[e + 1] - values[e])) / (x[e + 1] - x[e]))
  for (let e = 0; e < n; e++) {
    const a = x[e],
      b = x[e + 1],
      h = b - a,
      slope = (values[e + 1] - values[e]) / h
    let residualSquared = 0
    for (const [xi, weight] of gauss) {
      const t = (xi + 1) / 2,
        z = a + h * t,
        u = values[e] * (1 - t) + values[e + 1] * t
      const delta = Math.max(1e-7 * (config.right - config.left), 1e-10)
      const pLeft = Math.max(config.left, z - delta),
        pRight = Math.min(config.right, z + delta)
      const pPrime = (coefficients.p(pRight) - coefficients.p(pLeft)) / (pRight - pLeft)
      const residual = coefficients.f(z) - coefficients.q(z) * u + pPrime * slope
      residualSquared += ((h * weight) / 2) * residual * residual
    }
    const jumpLeft = e === 0 ? 0 : flux[e] - flux[e - 1]
    const jumpRight = e === n - 1 ? 0 : flux[e + 1] - flux[e]
    indicators.push(
      Math.sqrt(
        Math.max(0, h * h * residualSquared + (h * (jumpLeft * jumpLeft + jumpRight * jumpRight)) / 2),
      ),
    )
  }
  return {
    nodes: x.map((position, i) => ({ x: position, value: values[i] })),
    indicators,
    estimatedError: Math.hypot(...indicators),
    elements: n,
  }
}

export function solveAdaptiveBVP(config: ScalarBVP): AdaptiveBVPResult {
  const coefficients = validate(config)
  let x = Array.from(
    { length: config.initialElements + 1 },
    (_, i) => config.left + ((config.right - config.left) * i) / config.initialElements,
  )
  const meshes: BVPResult[] = []
  for (let round = 0; round <= config.refinementRounds; round++) {
    const result = solveMesh(config, x, coefficients)
    meshes.push(result)
    if (round === config.refinementRounds || result.estimatedError <= 1e-12) break
    const count = Math.max(1, Math.ceil(result.elements * 0.4))
    const selected = result.indicators
      .map((indicator, index) => ({ indicator, index }))
      .sort((a, b) => b.indicator - a.indicator)
      .slice(0, count)
    const marked = new Set(selected.map((item) => item.index))
    const refined = [x[0]]
    for (let e = 0; e < result.elements; e++) {
      if (marked.has(e)) refined.push((x[e] + x[e + 1]) / 2)
      refined.push(x[e + 1])
    }
    if (refined.length - 1 > MAX_ELEMENTS)
      throw new Error(`Adaptive refinement reached the ${MAX_ELEMENTS}-element limit.`)
    x = refined
  }
  return {
    meshes,
    estimateDecreased: meshes.length > 1 && meshes.at(-1)!.estimatedError < meshes[0].estimatedError,
  }
}
