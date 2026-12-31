import { compileExpression } from './math'

export type MapStep = { n: number; x: number }
export type FixedPoint = { x: number; multiplier: number; stability: 'stable' | 'unstable' | 'neutral' }
export type LyapunovEstimate = {
  exponent: number
  samples: number
  zeroDerivative: boolean
  method: 'central-difference'
}

export function createMap(expression: string) {
  const evaluate = compileExpression(expression)
  return (x: number, r: number): number => {
    const result = evaluate({ x, r, n: 0 })
    if (typeof result !== 'number' || !Number.isFinite(result))
      throw new Error('The map returned a non-finite value.')
    return result
  }
}

export function iterateMap(
  map: (x: number, r: number) => number,
  x0: number,
  r: number,
  count: number,
): MapStep[] {
  if (!Number.isFinite(x0) || !Number.isFinite(r) || !Number.isInteger(count) || count < 1 || count > 1000)
    throw new Error('Use finite values and between 1 and 1,000 iterations.')
  const result = [{ n: 0, x: x0 }]
  for (let n = 1; n <= count; n++) {
    const x = map(result[n - 1].x, r)
    result.push({ n, x })
    if (Math.abs(x) > 1e12) throw new Error('The orbit grew beyond the displayable range.')
  }
  return result
}

/** Finite-time estimate: mean log |f'(x_n)| along the orbit, using a central difference. */
export function estimateLyapunov(
  map: (x: number, r: number) => number,
  x0: number,
  r: number,
  count: number,
  transient = 0,
): LyapunovEstimate {
  if (
    !Number.isFinite(x0) ||
    !Number.isFinite(r) ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 1000 ||
    !Number.isInteger(transient) ||
    transient < 0 ||
    transient >= count
  ) {
    throw new Error(
      'Use finite values, 1–1,000 iterations, and a transient shorter than the iteration count.',
    )
  }
  let x = x0,
    total = 0,
    zeroDerivative = false,
    samples = 0
  for (let n = 0; n < count; n++) {
    const h = Math.max(1e-7, Math.abs(x) * 1e-6)
    const derivative = (map(x + h, r) - map(x - h, r)) / (2 * h)
    if (!Number.isFinite(derivative))
      throw new Error('The numerical derivative became non-finite along this orbit.')
    if (n >= transient) {
      samples++
      if (derivative === 0) zeroDerivative = true
      else total += Math.log(Math.abs(derivative))
    }
    x = map(x, r)
    if (Math.abs(x) > 1e12) throw new Error('The orbit grew beyond the displayable range.')
  }
  return {
    exponent: zeroDerivative ? Number.NEGATIVE_INFINITY : total / samples,
    samples,
    zeroDerivative,
    method: 'central-difference',
  }
}

export function findFixedPoints(
  map: (x: number, r: number) => number,
  r: number,
  min = -4,
  max = 4,
  samples = 800,
): FixedPoint[] {
  const gap = (x: number) => map(x, r) - x
  const roots: number[] = []
  let previousX = min,
    previousY: number
  try {
    previousY = gap(previousX)
  } catch {
    previousY = NaN
  }
  for (let i = 1; i <= samples; i++) {
    const x = min + ((max - min) * i) / samples
    let y: number
    try {
      y = gap(x)
    } catch {
      y = NaN
    }
    if (Number.isFinite(previousY) && Number.isFinite(y) && previousY * y <= 0) {
      let left = previousX,
        right = x,
        fLeft = previousY
      for (let j = 0; j < 48; j++) {
        const mid = (left + right) / 2
        let fMid: number
        try {
          fMid = gap(mid)
        } catch {
          break
        }
        if (!Number.isFinite(fMid)) break
        if (fLeft * fMid <= 0) right = mid
        else {
          left = mid
          fLeft = fMid
        }
      }
      const root = (left + right) / 2
      if (!roots.length || Math.abs(root - roots.at(-1)!) > ((max - min) / samples) * 2) roots.push(root)
    }
    previousX = x
    previousY = y
  }
  return roots.map((x) => {
    const h = Math.max(1e-6, Math.abs(x) * 1e-5)
    let multiplier = NaN
    try {
      multiplier = (map(x + h, r) - map(x - h, r)) / (2 * h)
    } catch {
      /* singular derivative */
    }
    const magnitude = Math.abs(multiplier)
    const stability =
      !Number.isFinite(magnitude) || Math.abs(magnitude - 1) < 1e-4
        ? 'neutral'
        : magnitude < 1
          ? 'stable'
          : 'unstable'
    return { x, multiplier, stability }
  })
}

export function sampleBifurcation(
  map: (x: number, r: number) => number,
  rMin: number,
  rMax: number,
  parameterCount = 180,
  transient = 120,
  shown = 36,
) {
  if (
    ![rMin, rMax].every(Number.isFinite) ||
    rMin >= rMax ||
    !Number.isInteger(parameterCount) ||
    parameterCount < 2 ||
    parameterCount > 600 ||
    !Number.isInteger(transient) ||
    transient < 0 ||
    transient > 2000 ||
    !Number.isInteger(shown) ||
    shown < 1 ||
    shown > 100
  )
    throw new Error(
      'Choose an increasing parameter range and integer sample counts within the supported limits.',
    )
  const points: { r: number; x: number }[] = []
  for (let i = 0; i < parameterCount; i++) {
    const r = rMin + ((rMax - rMin) * i) / (parameterCount - 1)
    let x = 0.37
    try {
      for (let n = 0; n < transient + shown; n++) {
        x = map(x, r)
        if (Math.abs(x) > 1e8) break
        if (n >= transient && Number.isFinite(x)) points.push({ r, x })
      }
    } catch {
      /* Undefined parameter values are omitted. */
    }
  }
  return points
}
