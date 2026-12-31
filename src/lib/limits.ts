import { parse, type MathNode } from 'mathjs'
import { compileExpression, type Evaluator } from './math'

type Poly = number[]
type RationalFunction = { numerator: Poly; denominator: Poly; integerCoefficients: boolean }
export type LimitSide = 'left' | 'right'
export type SideLimit =
  | { kind: 'finite'; value: number; exact: boolean; display: string }
  | { kind: 'infinite'; sign: -1 | 1; exact: boolean; display: string }
  | { kind: 'inconclusive'; display: string }
export type LimitResult = {
  expression: string
  point: number
  left: SideLimit
  right: SideLimit
  classification: string
  reasoning: string[]
}

const MAX_DEGREE = 24
const elementary = new Set([
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'asinh',
  'acosh',
  'atanh',
  'sqrt',
  'cbrt',
  'abs',
  'exp',
  'log',
  'log10',
  'log2',
])
const trim = (p: Poly): Poly => {
  while (p.length > 1 && Math.abs(p[p.length - 1]) < 1e-14) p.pop()
  return p
}
const add = (a: Poly, b: Poly): Poly =>
  trim(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] ?? 0) + (b[i] ?? 0)))
const scale = (a: Poly, k: number): Poly => trim(a.map((v) => v * k))
const multiply = (a: Poly, b: Poly): Poly => {
  if (a.length + b.length - 2 > MAX_DEGREE)
    throw new Error(`Rational expressions are limited to degree ${MAX_DEGREE}.`)
  const out = Array(a.length + b.length - 1).fill(0) as number[]
  a.forEach((v, i) => b.forEach((w, j) => (out[i + j] += v * w)))
  return trim(out)
}
const power = (a: Poly, n: number): Poly => {
  let out: Poly = [1]
  for (let i = 0; i < n; i++) out = multiply(out, a)
  return out
}
const evalPoly = (p: Poly, x: number): number => p.reduceRight((v, c) => v * x + c, 0)
function divideLinear(p: Poly, point: number): { quotient: Poly; remainder: number } {
  if (p.length <= 1) return { quotient: [0], remainder: p[0] ?? 0 }
  const q = Array(p.length - 1).fill(0) as number[]
  q[q.length - 1] = p[p.length - 1]
  for (let i = q.length - 2; i >= 0; i--) q[i] = p[i + 1] + point * q[i + 1]
  return { quotient: trim(q), remainder: (p[0] ?? 0) + point * q[0] }
}
function asPoly(node: MathNode): RationalFunction | null {
  if (node.type === 'ParenthesisNode') return asPoly((node as unknown as { content: MathNode }).content)
  if (node.type === 'ConstantNode') {
    const v = (node as unknown as { value: unknown }).value
    return typeof v === 'number' && Number.isFinite(v)
      ? { numerator: [v], denominator: [1], integerCoefficients: Number.isSafeInteger(v) }
      : null
  }
  if (node.type === 'SymbolNode') {
    const name = (node as unknown as { name: string }).name
    if (name === 'x') return { numerator: [0, 1], denominator: [1], integerCoefficients: true }
    if (name === 'pi' || name === 'e')
      return { numerator: [name === 'pi' ? Math.PI : Math.E], denominator: [1], integerCoefficients: false }
    return null
  }
  if (node.type !== 'OperatorNode') return null
  const op = node as unknown as { op: string; args: MathNode[]; fn: string; isUnary: boolean }
  if (op.op === '+' || op.op === '-') {
    if (op.args.length === 1) {
      const a = asPoly(op.args[0])
      return a && (op.op === '+' ? a : { ...a, numerator: scale(a.numerator, -1) })
    }
    const a = asPoly(op.args[0]),
      b = asPoly(op.args[1])
    if (!a || !b) return null
    const numerator = add(
      multiply(a.numerator, b.denominator),
      scale(multiply(b.numerator, a.denominator), op.op === '+' ? 1 : -1),
    )
    return {
      numerator,
      denominator: multiply(a.denominator, b.denominator),
      integerCoefficients: a.integerCoefficients && b.integerCoefficients,
    }
  }
  if (op.op === '*' || op.op === '/') {
    const a = asPoly(op.args[0]),
      b = asPoly(op.args[1])
    if (!a || !b) return null
    return op.op === '*'
      ? {
          numerator: multiply(a.numerator, b.numerator),
          denominator: multiply(a.denominator, b.denominator),
          integerCoefficients: a.integerCoefficients && b.integerCoefficients,
        }
      : {
          numerator: multiply(a.numerator, b.denominator),
          denominator: multiply(a.denominator, b.numerator),
          integerCoefficients: a.integerCoefficients && b.integerCoefficients,
        }
  }
  if (op.op === '^') {
    const a = asPoly(op.args[0]),
      b = asPoly(op.args[1])
    if (
      !a ||
      !b ||
      b.denominator.length !== 1 ||
      b.denominator[0] !== 1 ||
      b.numerator.length !== 1 ||
      !Number.isInteger(b.numerator[0]) ||
      Math.abs(b.numerator[0]) > 12
    )
      return null
    const n = b.numerator[0]
    return n < 0
      ? {
          numerator: power(a.denominator, -n),
          denominator: power(a.numerator, -n),
          integerCoefficients: a.integerCoefficients,
        }
      : {
          numerator: power(a.numerator, n),
          denominator: power(a.denominator, n),
          integerCoefficients: a.integerCoefficients,
        }
  }
  return null
}
function validate(node: MathNode): void {
  if (node.type === 'FunctionNode') {
    const fn = (node as unknown as { fn: { name?: string; type: string } }).fn
    if (fn.type !== 'SymbolNode' || !fn.name || !elementary.has(fn.name))
      throw new Error(
        'Use x, numeric constants, arithmetic, powers, and supported elementary functions such as sin, cos, exp, log, and sqrt.',
      )
  }
  if (node.type === 'SymbolNode') {
    const name = (node as unknown as { name: string }).name
    if (!['x', 'pi', 'e'].includes(name) && !elementary.has(name))
      throw new Error(`Variable “${name}” is not supported. Use x, pi, or e.`)
  }
  if (
    node.type === 'OperatorNode' &&
    !['+', '-', '*', '/', '^'].includes((node as unknown as { op: string }).op)
  )
    throw new Error('Use only +, −, ×, ÷, and powers.')
  if (!['ConstantNode', 'SymbolNode', 'ParenthesisNode', 'OperatorNode', 'FunctionNode'].includes(node.type))
    throw new Error('This expression form is not supported.')
  node.forEach((child) => validate(child))
}
function rationalAt(
  expr: RationalFunction,
  point: number,
): { side: (side: LimitSide) => SideLimit; order: number } | null {
  const { numerator, denominator } = expr
  let n = numerator,
    d = denominator,
    nOrder = 0,
    dOrder = 0
  const tol = 1e-10 * Math.max(1, Math.abs(point))
  while (n.length > 1 && Math.abs(evalPoly(n, point)) <= tol && nOrder < MAX_DEGREE) {
    n = divideLinear(n, point).quotient
    nOrder++
  }
  while (d.length > 1 && Math.abs(evalPoly(d, point)) <= tol && dOrder < MAX_DEGREE) {
    d = divideLinear(d, point).quotient
    dOrder++
  }
  if (Math.abs(evalPoly(d, point)) <= tol) return null
  const order = nOrder - dOrder,
    ratio = evalPoly(n, point) / evalPoly(d, point)
  if (!Number.isFinite(ratio)) return null
  const exactData =
    expr.integerCoefficients &&
    Number.isInteger(point) &&
    Number.isSafeInteger(point) &&
    Number.isSafeInteger(evalPoly(n, point)) &&
    Number.isSafeInteger(evalPoly(d, point))
  const exact = exactData
  const a = BigInt(Math.trunc(evalPoly(n, point))),
    b = BigInt(Math.trunc(evalPoly(d, point)))
  const gcd = (x: bigint, y: bigint): bigint => (y === 0n ? (x < 0n ? -x : x) : gcd(y, x % y))
  const g = exact ? gcd(a, b) : 1n
  let rational = ''
  if (exact) {
    const rawNumerator = a / g,
      rawDenominator = b / g
    const numerator = rawDenominator < 0n ? -rawNumerator : rawNumerator
    const denominator = rawDenominator < 0n ? -rawDenominator : rawDenominator
    rational = denominator === 1n ? String(numerator) : `${numerator}/${denominator}`
  }
  const make = (side: LimitSide): SideLimit => {
    if (order > 0)
      return {
        kind: 'finite',
        value: ratio,
        exact,
        display: exact ? rational : String(Number(ratio.toPrecision(8))),
      }
    if (order === 0)
      return {
        kind: 'finite',
        value: ratio,
        exact,
        display: exact ? rational : String(Number(ratio.toPrecision(8))),
      }
    const negative = ratio < 0,
      odd = Math.abs(order) % 2 === 1
    const sign = negative !== (odd && side === 'left') ? -1 : 1
    return { kind: 'infinite', sign, exact: exactData, display: sign < 0 ? '−∞' : '+∞' }
  }
  return { side: make, order }
}
function numericSide(fn: Evaluator, point: number, side: LimitSide): SideLimit {
  const values: number[] = []
  const base = Math.max(1, Math.abs(point))
  for (let k = 2; k <= 11; k++) {
    const x = point + (side === 'left' ? -1 : 1) * base * 10 ** -k
    try {
      const y = fn({ x })
      values.push(typeof y === 'number' ? y : NaN)
    } catch {
      values.push(NaN)
    }
  }
  const finite = values.filter(Number.isFinite),
    tail = finite.slice(-4)
  if (tail.length >= 3) {
    const scaleValue = Math.max(1, ...tail.map(Math.abs))
    const stable = tail.every((v) => Math.abs(v - tail[tail.length - 1]) <= 2e-5 * scaleValue)
    if (stable && Math.abs(tail.at(-1)!) < 1e12)
      return {
        kind: 'finite',
        value: tail.at(-1)!,
        exact: false,
        display: Number(tail.at(-1)!.toPrecision(8)).toString(),
      }
    const abs = tail.map(Math.abs),
      increasing = abs[3] > abs[2] * 1.25 && abs[2] > abs[1] * 1.15 && abs[3] > 1e5
    if (increasing && tail.every((v) => Math.sign(v) === Math.sign(tail[0])))
      return {
        kind: 'infinite',
        sign: tail.at(-1)! < 0 ? -1 : 1,
        exact: false,
        display: tail.at(-1)! < 0 ? '−∞ (estimated)' : '+∞ (estimated)',
      }
  }
  return { kind: 'inconclusive', display: 'No stable estimate' }
}
export function exploreLimit(source: string, point: number): LimitResult {
  if (!Number.isFinite(point)) throw new Error('Approach point must be a finite number.')
  if (!source.trim() || source.length > 512) throw new Error('Enter an expression of at most 512 characters.')
  let node: MathNode
  try {
    node = parse(source)
  } catch {
    throw new Error('Check the expression syntax and parentheses.')
  }
  validate(node)
  const fn = compileExpression(source, [], ['x'])
  const rational = asPoly(node)
  let left: SideLimit, right: SideLimit, reasoning: string[], classification: string
  const exact = rational ? rationalAt(rational, point) : null
  if (exact) {
    left = exact.side('left')
    right = exact.side('right')
    const numeratorOrder = rational
      ? (() => {
          let p = rational.numerator,
            n = 0
          while (p.length > 1 && Math.abs(evalPoly(p, point)) < 1e-10 * Math.max(1, Math.abs(point))) {
            p = divideLinear(p, point).quotient
            n++
          }
          return n
        })()
      : 0
    reasoning = [
      `Rational form detected: polynomial numerator over polynomial denominator.`,
      ...(numeratorOrder > 0 && exact.order >= 0
        ? [
            `Both contain (x − ${point}) as a factor; cancel ${numeratorOrder} factor${numeratorOrder === 1 ? '' : 's'} and evaluate the reduced expression.`,
          ]
        : exact.order < 0
          ? [`The denominator has a zero of order ${-exact.order}; the numerator does not cancel it.`]
          : [`The reduced denominator is nonzero at x = ${point}.`]),
      'This symbolic factor analysis uses ordinary floating-point polynomial coefficients; displayed integer results are exact when coefficients and the approach point are safe integers.',
    ]
  } else {
    left = numericSide(fn, point, 'left')
    right = numericSide(fn, point, 'right')
    reasoning = [
      'Values are sampled from each side at shrinking decimal distances.',
      'A stable tail is reported as a numerical estimate; failure to stabilize is inconclusive.',
    ]
  }
  const atPoint = (() => {
    try {
      const value = fn({ x: point })
      return typeof value === 'number' && Number.isFinite(value)
    } catch {
      return false
    }
  })()
  if (
    left.kind === 'finite' &&
    right.kind === 'finite' &&
    Math.abs(left.value - right.value) < 1e-7 * Math.max(1, Math.abs(left.value), Math.abs(right.value))
  )
    classification = atPoint ? 'Continuous at the approach point' : 'Removable discontinuity'
  else if (left.kind === 'infinite' || right.kind === 'infinite')
    classification =
      exact?.order !== undefined && exact.order < 0
        ? 'Pole'
        : left.kind === 'infinite' && right.kind === 'infinite' && left.sign === right.sign
          ? 'Pole'
          : 'One-sided divergence'
  else if (left.kind === 'finite' && right.kind === 'finite') classification = 'Jump or mismatch'
  else classification = 'Not determined'
  if (!exact && classification !== 'Not determined')
    classification = `Estimated ${classification.toLowerCase()}`
  return { expression: source, point, left, right, classification, reasoning }
}
