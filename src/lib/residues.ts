import { all, create, type MathNode } from 'mathjs'

export type ComplexValue = { re: number; im: number }
type Polynomial = ComplexValue[]
const math = create(all!)
const zero = (): ComplexValue => ({ re: 0, im: 0 })
const add = (a: ComplexValue, b: ComplexValue): ComplexValue => ({ re: a.re + b.re, im: a.im + b.im })
const neg = (a: ComplexValue): ComplexValue => ({ re: -a.re, im: -a.im })
const mul = (a: ComplexValue, b: ComplexValue): ComplexValue => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
})
const div = (a: ComplexValue, b: ComplexValue): ComplexValue => {
  const d = b.re * b.re + b.im * b.im
  if (d < 1e-28) throw new Error('Division by the zero polynomial is undefined.')
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d }
}
const trim = (p: Polynomial): Polynomial => {
  while (p.length > 1 && Math.hypot(p.at(-1)!.re, p.at(-1)!.im) < 1e-14) p.pop()
  return p
}
const pAdd = (a: Polynomial, b: Polynomial): Polynomial =>
  trim(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => add(a[i] ?? zero(), b[i] ?? zero())))
const pMul = (a: Polynomial, b: Polynomial): Polynomial => {
  const out = Array.from({ length: a.length + b.length - 1 }, zero)
  a.forEach((x, i) =>
    b.forEach((y, j) => {
      out[i + j] = add(out[i + j], mul(x, y))
    }),
  )
  return trim(out)
}
const pPow = (p: Polynomial, n: number): Polynomial => {
  let out: Polynomial = [{ re: 1, im: 0 }]
  for (let i = 0; i < n; i++) out = pMul(out, p)
  return out
}
function rational(node: MathNode): [Polynomial, Polynomial] {
  if (node.type === 'ConstantNode') {
    const value = (node as unknown as { value: unknown }).value
    if (typeof value !== 'number' || !Number.isFinite(value))
      throw new Error('Use finite numeric coefficients.')
    return [[{ re: value, im: 0 }], [{ re: 1, im: 0 }]]
  }
  if (node.type === 'SymbolNode' && (node as unknown as { name: string }).name === 'z')
    return [[zero(), { re: 1, im: 0 }], [{ re: 1, im: 0 }]]
  if (node.type === 'ParenthesisNode') return rational((node as unknown as { content: MathNode }).content)
  if (node.type !== 'OperatorNode')
    throw new Error(
      'Use a rational function built from z, numbers, +, −, ×, ÷, and nonnegative integer powers.',
    )
  const op = node as unknown as { op: string; args: MathNode[] }
  if (op.op === '-' && op.args.length === 1) {
    const [n, d] = rational(op.args[0])
    return [n.map(neg), d]
  }
  if (op.args.length !== 2 || !['+', '-', '*', '/', '^'].includes(op.op))
    throw new Error('This rational expression form is not supported.')
  const [an, ad] = rational(op.args[0]),
    [bn, bd] = rational(op.args[1])
  if (op.op === '+') return [pAdd(pMul(an, bd), pMul(bn, ad)), pMul(ad, bd)]
  if (op.op === '-') return [pAdd(pMul(an, bd), pMul(bn, ad).map(neg)), pMul(ad, bd)]
  if (op.op === '*') return [pMul(an, bn), pMul(ad, bd)]
  if (op.op === '/') return [pMul(an, bd), pMul(ad, bn)]
  if (
    bn.length !== 1 ||
    bd.length !== 1 ||
    Math.abs(bd[0].re - 1) > 1e-14 ||
    Math.abs(bd[0].im) > 1e-14 ||
    bn[0].im !== 0 ||
    !Number.isInteger(bn[0].re) ||
    Math.abs(bn[0].re) > 8
  )
    throw new Error('Powers must be integers from −8 to 8.')
  const exponent = bn[0].re
  if (exponent < 0) return [pPow(ad, -exponent), pPow(an, -exponent)]
  return [pMul(pPow(an, exponent), pPow(ad, 0)), pPow(ad, exponent)]
}
const evalPoly = (p: Polynomial, z: ComplexValue): ComplexValue =>
  p.reduceRight((v, c) => add(mul(v, z), c), zero())
const magnitude = (z: ComplexValue) => Math.hypot(z.re, z.im)
function vanishingOrder(poly: Polynomial, at: ComplexValue): number {
  if (poly.every((coefficient) => magnitude(coefficient) < 1e-14)) return Number.POSITIVE_INFINITY
  let shifted: Polynomial = [zero()]
  for (let i = poly.length - 1; i >= 0; i--) {
    shifted = pMul(shifted, [at, { re: 1, im: 0 }])
    shifted[0] = add(shifted[0] ?? zero(), poly[i])
  }
  const scale = Math.max(1, ...poly.map(magnitude))
  return shifted.findIndex((coefficient) => magnitude(coefficient) > scale * 1e-7)
}

function roots(poly: Polynomial): ComplexValue[] {
  const p = trim([...poly]),
    degree = p.length - 1
  if (degree > 8) throw new Error('Denominator degree is limited to 8.')
  if (degree < 1) return []
  const lead = p.at(-1)!
  const coefficients = p.map((c) => div(c, lead))
  const radius = 1 + Math.max(...coefficients.slice(0, -1).map(magnitude))
  let values = Array.from({ length: degree }, (_, k) => ({
    re: radius * Math.cos((2 * Math.PI * (k + 0.37)) / degree),
    im: radius * Math.sin((2 * Math.PI * (k + 0.37)) / degree),
  }))
  for (let iteration = 0; iteration < 1200; iteration++) {
    let largest = 0
    values = values.map((z, i) => {
      let denominator: ComplexValue = { re: 1, im: 0 }
      values.forEach((other, j) => {
        if (i !== j) denominator = mul(denominator, { re: z.re - other.re, im: z.im - other.im })
      })
      if (magnitude(denominator) < 1e-24) return z
      const delta = div(evalPoly(coefficients, z), denominator)
      largest = Math.max(largest, magnitude(delta))
      return { re: z.re - delta.re, im: z.im - delta.im }
    })
    if (largest < 1e-11) break
  }
  if (values.some((z) => magnitude(evalPoly(coefficients, z)) > 1e-5))
    throw new Error('Could not reliably locate every denominator zero. Try a lower-degree denominator.')
  return values
}

export interface ResiduePole {
  point: ComplexValue
  order: number
  residue: ComplexValue
}
export interface ResidueAnalysis {
  poles: ResiduePole[]
  integral: ComplexValue
  enclosed: number
  contour: { center: ComplexValue; radius: number; orientation: 'ccw' | 'cw' }
}

function contourIntegral(
  numerator: Polynomial,
  denominator: Polynomial,
  center: ComplexValue,
  radius: number,
  orientation: 'ccw' | 'cw',
  count = 4096,
): ComplexValue {
  let total = zero()
  for (let i = 0; i < count; i++) {
    const t = (((i + 0.5) * 2 * Math.PI) / count) * (orientation === 'ccw' ? 1 : -1)
    const e = { re: Math.cos(t), im: Math.sin(t) }
    const z = add(center, mul({ re: radius, im: 0 }, e))
    const den = evalPoly(denominator, z)
    if (magnitude(den) < 1e-13)
      throw new Error('The contour passes through a pole. Move or resize the contour.')
    const f = div(evalPoly(numerator, z), den)
    const direction = orientation === 'ccw' ? 1 : -1
    total = add(total, mul(f, mul({ re: 0, im: (direction * radius * 2 * Math.PI) / count }, e)))
  }
  return total
}

export function analyzeRationalResidues(
  source: string,
  center: ComplexValue,
  radius: number,
  orientation: 'ccw' | 'cw' = 'ccw',
): ResidueAnalysis {
  if (!source.trim() || source.length > 180)
    throw new Error('Enter a rational expression of at most 180 characters.')
  if (![center.re, center.im, radius].every(Number.isFinite) || radius <= 0 || radius > 100)
    throw new Error('Use a finite contour center and radius from 0 to 100.')
  let node: MathNode
  try {
    node = math.parse(source.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/\*\*/g, '^'))
  } catch {
    throw new Error('Check the expression syntax and parentheses.')
  }
  let count = 0
  node.traverse((part) => {
    if (++count > 180) throw new Error('Expression is too complex (maximum 180 syntax nodes).')
  })
  const [numerator, denominator] = rational(node)
  if (denominator.length === 1 && magnitude(denominator[0]) < 1e-14)
    throw new Error('The denominator is identically zero.')
  const allRoots = roots(denominator)
  const groups: { point: ComplexValue; order: number }[] = []
  for (const root of allRoots) {
    const existing = groups.find(
      (group) =>
        magnitude({ re: root.re - group.point.re, im: root.im - group.point.im }) <
        2e-4 * Math.max(1, magnitude(root)),
    )
    if (existing) {
      existing.point.re += (root.re - existing.point.re) / (existing.order + 1)
      existing.point.im += (root.im - existing.point.im) / (existing.order + 1)
      existing.order++
    } else groups.push({ point: { ...root }, order: 1 })
  }
  const poles = groups.flatMap((group) => {
    const order = vanishingOrder(denominator, group.point) - vanishingOrder(numerator, group.point)
    if (order <= 0) return []
    const scale = Math.max(1, magnitude(group.point))
    const localRadius = Math.min(0.01 * scale, Math.max(1e-5, radius * 0.01))
    const residue = contourIntegral(numerator, denominator, group.point, localRadius, 'ccw', 8192)
    return [
      {
        point: group.point,
        order,
        residue: { re: residue.im / (2 * Math.PI), im: -residue.re / (2 * Math.PI) },
      },
    ]
  })
  if (
    poles.some(
      (pole) =>
        Math.abs(magnitude({ re: pole.point.re - center.re, im: pole.point.im - center.im }) - radius) < 1e-7,
    )
  )
    throw new Error('The contour passes through a pole. Move or resize the contour.')
  const enclosed = poles.filter(
    (pole) =>
      Math.abs(magnitude({ re: pole.point.re - center.re, im: pole.point.im - center.im }) - radius) > 1e-7 &&
      magnitude({ re: pole.point.re - center.re, im: pole.point.im - center.im }) < radius,
  ).length
  const integral = contourIntegral(numerator, denominator, center, radius, orientation)
  return { poles, integral, enclosed, contour: { center, radius, orientation } }
}
