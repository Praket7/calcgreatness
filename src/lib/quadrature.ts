import { compileExpression, numeric, type Evaluator } from './math'

export interface QuadratureEstimate {
  value: number
  error: number
  evaluations: number
  converged: boolean
}
export interface QuadratureComparison {
  adaptiveSimpson: QuadratureEstimate
  gaussKronrod: QuadratureEstimate
  warnings: string[]
}

const finiteBounds = (a: number, b: number, tolerance: number, maxDepth: number) => {
  if (![a, b, tolerance].every(Number.isFinite) || a === b)
    throw new Error('Enter distinct finite bounds and a positive tolerance.')
  if (tolerance <= 0) throw new Error('Enter distinct finite bounds and a positive tolerance.')
  if (!Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > 30)
    throw new Error('Maximum depth must be an integer from 1 to 30.')
}

export function compareQuadrature(
  expression: string,
  a: number,
  b: number,
  tolerance = 1e-8,
  maxDepth = 18,
): QuadratureComparison {
  finiteBounds(a, b, tolerance, maxDepth)
  const compiled: Evaluator = compileExpression(expression, [], ['x'])
  let evaluations = 0
  const at = (x: number) => {
    evaluations++
    return numeric(compiled({ x }))
  }
  const warnings = new Set<string>()
  const direction = b < a ? -1 : 1
  const left = Math.min(a, b),
    right = Math.max(a, b)
  const width = right - left
  const probeCount = 64
  const probes = Array.from({ length: probeCount + 1 }, (_, i) => at(left + (width * i) / probeCount))
  if (!Number.isFinite(probes[0]) || !Number.isFinite(probes.at(-1)))
    warnings.add('An endpoint is undefined or non-finite; the integral may be improper.')
  if (probes.some((value) => !Number.isFinite(value)))
    warnings.add('The interval contains undefined or non-finite values; estimates may be unreliable.')
  let sharpJump = false
  for (let i = 1; i < probes.length - 1; i++) {
    const previous = probes[i - 1],
      current = probes[i]
    const next = probes[i + 1]
    const neighborScale = Math.max(1e-12, Math.abs(previous), ...(next === undefined ? [] : [Math.abs(next)]))
    if (
      Number.isFinite(previous) &&
      Number.isFinite(current) &&
      (Math.abs(current) > neighborScale * 8 || Math.abs(current - previous) > neighborScale * 100)
    ) {
      warnings.add('A sharp jump was detected; check for a discontinuity or singularity inside the interval.')
      sharpJump = true
      break
    }
  }
  if (sharpJump || probes.some((value) => !Number.isFinite(value))) {
    const unavailable = { value: NaN, error: Infinity, evaluations: evaluations, converged: false }
    return { adaptiveSimpson: unavailable, gaussKronrod: unavailable, warnings: [...warnings] }
  }
  const safeAt = (x: number) => {
    const value = at(x)
    if (!Number.isFinite(value))
      throw new Error('The function is undefined inside the interval; quadrature stopped.')
    return value
  }

  const simpson = (x0: number, x1: number, f0: number, fm: number, f1: number) =>
    ((x1 - x0) * (f0 + 4 * fm + f1)) / 6
  const adaptiveSimpson = (() => {
    const startedAt = evaluations
    const f0 = safeAt(left),
      f1 = safeAt(right),
      mid = (left + right) / 2,
      fm = safeAt(mid)
    const recurse = (
      x0: number,
      x1: number,
      y0: number,
      ym: number,
      y1: number,
      whole: number,
      tol: number,
      depth: number,
    ): { value: number; error: number; converged: boolean } => {
      const center = (x0 + x1) / 2,
        lm = (x0 + center) / 2,
        rm = (center + x1) / 2
      const fl = safeAt(lm),
        fr = safeAt(rm)
      const l = simpson(x0, center, y0, fl, ym),
        r = simpson(center, x1, ym, fr, y1)
      const delta = l + r - whole,
        error = Math.abs(delta) / 15
      if (error <= tol) return { value: l + r + delta / 15, error, converged: true }
      if (depth >= maxDepth) return { value: l + r + delta / 15, error, converged: false }
      const first = recurse(x0, center, y0, fl, ym, l, tol / 2, depth + 1)
      const second = recurse(center, x1, ym, fr, y1, r, tol / 2, depth + 1)
      return {
        value: first.value + second.value,
        error: first.error + second.error,
        converged: first.converged && second.converged,
      }
    }
    const result = recurse(left, right, f0, fm, f1, simpson(left, right, f0, fm, f1), tolerance, 0)
    return { ...result, value: result.value * direction, evaluations: evaluations - startedAt }
  })()

  const nodes = [
    0.9914553711208126, 0.9491079123427585, 0.8648644233597691, 0.7415311855993945, 0.5860872354676911,
    0.4058451513773972, 0.2077849550078985, 0,
  ]
  const kronrodWeights = [
    0.02293532201052922, 0.06309209262997855, 0.1047900103222502, 0.1406532597155259, 0.1690047266392679,
    0.1903505780647854, 0.2044329400752989, 0.2094821410847278,
  ]
  const gaussWeights = [0.1294849661688697, 0.2797053914892767, 0.3818300505051189, 0.4179591836734694]
  const gaussKronrod = (() => {
    const startedAt = evaluations
    const panel = (x0: number, x1: number) => {
      const center = (x0 + x1) / 2,
        half = (x1 - x0) / 2
      let k = kronrodWeights[7] * safeAt(center),
        g = gaussWeights[3] * safeAt(center)
      for (let i = 0; i < 7; i++) {
        const offset = half * nodes[i],
          pair = safeAt(center - offset) + safeAt(center + offset)
        k += kronrodWeights[i] * pair
        if (i === 1) g += gaussWeights[0] * pair
        if (i === 3) g += gaussWeights[1] * pair
        if (i === 5) g += gaussWeights[2] * pair
      }
      return { value: k * half, error: Math.abs((k - g) * half) }
    }
    const recurse = (
      x0: number,
      x1: number,
      tol: number,
      depth: number,
    ): { value: number; error: number; converged: boolean } => {
      const estimate = panel(x0, x1)
      if (estimate.error <= tol) return { ...estimate, converged: true }
      if (depth >= maxDepth) return { ...estimate, converged: false }
      const mid = (x0 + x1) / 2,
        first = recurse(x0, mid, tol / 2, depth + 1),
        second = recurse(mid, x1, tol / 2, depth + 1)
      return {
        value: first.value + second.value,
        error: first.error + second.error,
        converged: first.converged && second.converged,
      }
    }
    const result = recurse(left, right, tolerance, 0)
    return { ...result, value: result.value * direction, evaluations: evaluations - startedAt }
  })()

  if (!adaptiveSimpson.converged || !gaussKronrod.converged)
    warnings.add('One or more methods reached the recursion limit before meeting the requested tolerance.')
  return { adaptiveSimpson, gaussKronrod, warnings: [...warnings] }
}
