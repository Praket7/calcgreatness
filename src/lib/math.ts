import { all, create, type MathNode } from 'mathjs'

// A private instance keeps user expressions away from the full mathjs namespace.
const math = create(all!, { number: 'number', predictable: false })
const functions = new Set([
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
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
  'floor',
  'ceil',
  'round',
  'sign',
  'min',
  'max',
  'mean',
  'median',
  'std',
  'variance',
  'sum',
  'prod',
  'mod',
  'pow',
  'nthRoot',
  'gcd',
  'lcm',
  'combinations',
  'permutations',
  'det',
  'inv',
  'transpose',
  'trace',
  'norm',
  're',
  'im',
  'conj',
  'arg',
  'complex',
])
const constants = new Set(['pi', 'e', 'i', 'Infinity', 'NaN', 'true', 'false'])
export function isFunctionName(name: string): boolean {
  return functions.has(name)
}
export function isConstantName(name: string): boolean {
  return constants.has(name)
}
const operators = new Set(['+', '-', '*', '/', '^', '%', '!', 'mod'])
const allowedNodes = new Set([
  'ConstantNode',
  'SymbolNode',
  'OperatorNode',
  'ParenthesisNode',
  'FunctionNode',
  'ArrayNode',
])
export type Scope = Record<string, unknown>
export type Evaluator = (scope?: Scope) => unknown
function expressionError(message: string, source: string, position: number, example: string): Error {
  const at = Math.max(0, Math.min(source.length, position))
  return new Error(`${message} at character ${at + 1}. ${example}`)
}
function sourcePosition(source: string, token: string): number {
  const index = source.indexOf(token)
  return index < 0 ? 0 : index
}
export function normalize(input: string): string {
  return input
    .trim()
    .replace(/−/g, '-')
    .replace(/×|·/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi')
    .replace(/∞/g, 'Infinity')
    .replace(/\boo\b/g, 'Infinity')
    .replace(/\*\*/g, '^')
    .replace(/\broot\(3\)\s*\(/g, 'cbrt(')
    .replace(
      /\b(a b s|l n|l o g|f l o o r|c e i l|r o u n d|s i g n)\s*\(/g,
      (_, name: string) => name.replace(/ /g, '') + '(',
    )
    .replace(/\bln\s*\(/g, 'log(')
    .replace(/\barcsin\s*\(/g, 'asin(')
    .replace(/\barccos\s*\(/g, 'acos(')
    .replace(/\barctan\s*\(/g, 'atan(')
    .replace(
      /\b(a s i n h|a c o s h|a t a n h|l o g\s*1\s*0|l o g\s*2)\s*\(/g,
      (_, name: string) => name.replace(/ /g, '') + '(',
    )
    .replace(/≠/g, '!=')
}
export function compileExpression(
  input: string,
  customNames: string[] = [],
  availableNames: string[] = [],
): Evaluator {
  const source = normalize(input)
  if (!source || source.length > 512) throw new Error('Enter an expression of at most 512 characters.')
  let node: MathNode
  try {
    node = math.parse(source)
  } catch (error) {
    const position =
      typeof error === 'object' && error !== null && 'char' in error && typeof error.char === 'number'
        ? error.char
        : 0
    throw expressionError(
      `Invalid syntax${error instanceof Error ? `: ${error.message.replace(/ \(char \d+\)$/, '')}` : ''}`,
      source,
      position,
      'Check the operator or add the missing value or parenthesis.',
    )
  }
  let count = 0
  node.traverse((part) => {
    if (++count > 180 || !allowedNodes.has(part.type))
      throw expressionError(
        'This expression form is not supported',
        source,
        0,
        'Try a number, variable, arithmetic operator, or supported function such as sin(x).',
      )
    if (part.type === 'ConstantNode' && typeof (part as unknown as { value: unknown }).value !== 'number')
      throw expressionError(
        'Only numeric constants are supported',
        source,
        0,
        'Use a number such as 2 or 3.5.',
      )
    if (part.type === 'OperatorNode' && !operators.has((part as unknown as { op: string }).op)) {
      const op = (part as unknown as { op: string }).op
      throw expressionError(
        `The operator “${op}” is not supported`,
        source,
        sourcePosition(source, op),
        'For equations, use a single =, <, or > sign; for calculations, use +, −, ×, ÷, or ^.',
      )
    }
    if (part.type === 'FunctionNode') {
      const fn = (part as unknown as { fn: { type: string; name: string } }).fn
      if (fn.type !== 'SymbolNode' || (!functions.has(fn.name) && !customNames.includes(fn.name)))
        throw expressionError(
          `The function “${fn.name}” is not supported`,
          source,
          sourcePosition(source, fn.name),
          'Try a supported function such as sin(x), sqrt(x), or log(x).',
        )
    }
    if (part.type === 'SymbolNode') {
      const name = (part as unknown as { name: string }).name
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name) || ['constructor', 'prototype', '__proto__'].includes(name))
        throw expressionError(
          `The symbol “${name}” is invalid`,
          source,
          sourcePosition(source, name),
          'Use a simple variable name such as x or rate_1.',
        )
      if (
        !constants.has(name) &&
        !functions.has(name) &&
        !customNames.includes(name) &&
        availableNames.length &&
        !availableNames.includes(name)
      )
        throw expressionError(
          `Variable “${name}” is undefined`,
          source,
          sourcePosition(source, name),
          `Define it first, for example: ${name}=2.`,
        )
    }
  })
  const compiled = node.compile()
  return (scope = {}) => {
    try {
      return compiled.evaluate({ ...scope })
    } catch (error) {
      const missing =
        error instanceof Error ? error.message.match(/Undefined symbol ([A-Za-z][A-Za-z0-9_]*)/) : null
      if (missing)
        throw expressionError(
          `Variable “${missing[1]}” is undefined`,
          source,
          sourcePosition(source, missing[1]),
          `Define it first, for example: ${missing[1]}=2.`,
        )
      throw error
    }
  }
}
export function numeric(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : NaN
}
export function parseFiniteBounds(lower: string, upper: string): [number, number] {
  if (!lower.trim() || !upper.trim()) throw new Error('Enter finite lower and upper bounds.')
  const a = Number(lower),
    b = Number(upper)
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error('Enter finite lower and upper bounds.')
  return [a, b]
}
export function formatValue(value: unknown): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return String(value)
    if (Object.is(value, -0)) return '0'
    return String(Number(value.toPrecision(12)))
  }
  return math.format(value as Parameters<typeof math.format>[0], { precision: 10 })
}
export function splitTopLevel(source: string, delimiter = ','): string[] {
  let depth = 0,
    start = 0
  const result: string[] = []
  for (let i = 0; i < source.length; i++) {
    const c = source[i]
    if ('([{'.includes(c)) depth++
    else if (')]}'.includes(c)) depth--
    if (depth === 0 && c === delimiter) {
      result.push(source.slice(start, i).trim())
      start = i + 1
    }
  }
  result.push(source.slice(start).trim())
  return result
}
export function angleScope(degrees: boolean): Scope {
  if (!degrees) return {}
  const rad = (x: number) => (x * Math.PI) / 180
  const deg = (x: number) => (x * 180) / Math.PI
  return {
    sin: (x: number) => Math.sin(rad(x)),
    cos: (x: number) => Math.cos(rad(x)),
    tan: (x: number) => Math.tan(rad(x)),
    asin: (x: number) => deg(Math.asin(x)),
    acos: (x: number) => deg(Math.acos(x)),
    atan: (x: number) => deg(Math.atan(x)),
    atan2: (y: number, x: number) => deg(Math.atan2(y, x)),
  }
}
export function derivative(source: string, variable = 'x', degrees = false): string {
  const normalized = normalize(source)
  compileExpression(normalized)
  if (!degrees) return math.derivative(normalized, variable).toString()
  const direct = new Set(['sin', 'cos', 'tan'])
  const inverse = new Set(['asin', 'acos', 'atan', 'atan2'])
  const rewriteCalls = (
    input: string,
    rewrite: (name: string, args: MathNode[]) => string | null,
  ): string => {
    const visit = (node: MathNode): MathNode => {
      const mapped = node.map((child) => visit(child)) as MathNode
      if (mapped.type !== 'FunctionNode') return mapped
      const call = mapped as unknown as { name: string; args: MathNode[] }
      const replacement = rewrite(call.name, call.args)
      return replacement === null ? mapped : math.parse(replacement)
    }
    return visit(math.parse(input)).toString()
  }
  // Differentiate in radians, then express the result using the graph's
  // degree-based trig functions so the returned expression remains reusable.
  const radians = rewriteCalls(normalized, (name, args) => {
    const argument = args.map((arg) => arg.toString()).join(', ')
    if (direct.has(name)) return `${name}((${argument}) * pi / 180)`
    if (inverse.has(name)) return `(${name}(${argument})) * 180 / pi`
    return null
  })
  const result = math.derivative(radians, variable).toString()
  return rewriteCalls(result, (name, args) => {
    if (!direct.has(name)) return null
    const argument = args.map((arg) => arg.toString()).join(', ')
    return `${name}((${argument}) * 180 / pi)`
  })
}
export function integrate(
  source: string,
  a: number,
  b: number,
  scope: Scope = {},
  names: string[] = [],
): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error('Enter finite lower and upper bounds.')
  if (a === b) return 0
  const fn = compileExpression(source, names)
  const n = 2048,
    width = b - a
  const atPosition = (i: number) => {
    const t = i / n
    const x = Number.isFinite(width) ? a + width * t : a * (1 - t) + b * t
    return numeric(fn({ ...scope, x }))
  }
  const samples = Array.from({ length: n + 1 }, (_, i) => atPosition(i))
  const scale = Math.max(...samples.map(Math.abs))
  if (scale === 0) return 0
  let sum = samples[0] / scale + samples[n] / scale
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * (samples[i] / scale)
  const mean = (sum / (3 * n)) * scale
  return Number.isFinite(width) ? mean * width : mean * 2 * (b / 2 - a / 2)
}
export function bisect(fn: (x: number) => number, left: number, right: number): number | null {
  let a = left,
    b = right,
    fa = fn(a),
    fb = fn(b)
  const midpoint = (x: number, y: number) => {
    const difference = y - x
    return Number.isFinite(difference) ? x + difference / 2 : x / 2 + y / 2
  }
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null
  const scale = Math.max(Math.abs(fa), Math.abs(fb))
  if (scale === 0) return a
  fa /= scale
  fb /= scale
  if (fa === 0) return a
  if (fb === 0) return b
  if (fa < 0 === fb < 0) return null
  for (let i = 0; i < 60; i++) {
    const m = midpoint(a, b),
      fm = fn(m) / scale
    if (!Number.isFinite(fm)) return null
    if (fm === 0) return m
    const coordinateTolerance = Number.EPSILON * Math.max(Math.abs(a), Math.abs(b), 1) * 2
    if (Math.abs(fm) < 1e-10 && b - a <= coordinateTolerance) return m
    if (fa < 0 !== fm < 0) {
      b = m
      fb = fm
    } else {
      a = m
      fa = fm
    }
  }
  const result = midpoint(a, b)
  return Math.abs(fn(result) / scale) < 1e-6 ? result : null
}
export function toLatex(source: string): string {
  try {
    return math.parse(source).toTex({ parenthesis: 'keep' })
  } catch {
    return source
  }
}

type Fraction = { n: bigint; d: bigint }
type Polynomial = [Fraction, Fraction, Fraction]
export type AlgebraSolution = { steps: string[]; answer: string }
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b))
const frac = (n: bigint, d = 1n): Fraction => {
  if (d === 0n) throw new Error('Division by zero is not supported.')
  const sign = d < 0n ? -1n : 1n,
    divisor = gcd(n, d)
  return { n: (sign * n) / divisor, d: (d < 0n ? -d : d) / divisor }
}
const addF = (a: Fraction, b: Fraction) => frac(a.n * b.d + b.n * a.d, a.d * b.d)
const negF = (a: Fraction) => frac(-a.n, a.d)
const mulF = (a: Fraction, b: Fraction) => frac(a.n * b.n, a.d * b.d)
const divF = (a: Fraction, b: Fraction) => frac(a.n * b.d, a.d * b.n)
const zeroF = () => frac(0n)
const isZero = (a: Fraction) => a.n === 0n
const compareF = (a: Fraction, b: Fraction) => (a.n * b.d < b.n * a.d ? -1 : a.n * b.d > b.n * a.d ? 1 : 0)
const powF = (a: Fraction, n: number): Fraction => (n === 0 ? frac(1n) : n === 1 ? a : mulF(a, a))
function numberFraction(value: number): Fraction {
  if (!Number.isFinite(value)) throw new Error('Use finite rational numbers only.')
  const text = String(value).toLowerCase(),
    [mantissa, exponentText] = text.split('e')
  const exponent = Number(exponentText ?? 0),
    [whole, decimal = ''] = mantissa.split('.')
  const digits = BigInt(`${whole}${decimal}`)
  const scale = decimal.length - exponent
  return scale > 0 ? frac(digits, 10n ** BigInt(scale)) : frac(digits * 10n ** BigInt(-scale))
}
function showF(value: Fraction): string {
  return value.d === 1n ? String(value.n) : `${value.n}/${value.d}`
}
function toNumber(value: Fraction): number {
  return Number(value.n) / Number(value.d)
}
function sqrtBigInt(value: bigint): bigint {
  if (value < 0n) return -1n
  if (value < 2n) return value
  let x = value,
    y = (x + 1n) >> 1n
  while (y < x) {
    x = y
    y = (x + value / x) >> 1n
  }
  return x
}
function sqrtF(value: Fraction): Fraction | null {
  if (value.n < 0n) return null
  const n = sqrtBigInt(value.n),
    d = sqrtBigInt(value.d)
  return n * n === value.n && d * d === value.d ? frac(n, d) : null
}
function polynomial(node: MathNode): Polynomial {
  const constant = (value: Fraction): Polynomial => [value, zeroF(), zeroF()]
  const x: Polynomial = [zeroF(), frac(1n), zeroF()]
  const combine = (a: Polynomial, b: Polynomial, op: '+' | '-' | '*'): Polynomial => {
    const out = [zeroF(), zeroF(), zeroF()] as Polynomial
    if (op !== '*') {
      for (let i = 0; i <= 2; i++) out[i] = op === '+' ? addF(a[i], b[i]) : addF(a[i], negF(b[i]))
      return out
    }
    for (let i = 0; i <= 2; i++)
      for (let j = 0; j <= 2; j++) {
        if (isZero(a[i]) || isZero(b[j])) continue
        if (i + j > 2) throw new Error('Only polynomial equations of degree 2 or less are supported.')
        out[i + j] = addF(out[i + j], mulF(a[i], b[j]))
      }
    return out
  }
  if (node.type === 'ConstantNode')
    return constant(numberFraction(Number((node as unknown as { value: number }).value)))
  if (node.type === 'SymbolNode') {
    const name = (node as unknown as { name: string }).name
    if (name === 'x') return x
    throw new Error('Use x as the only variable and rational numeric coefficients.')
  }
  if (node.type === 'ParenthesisNode') return polynomial((node as unknown as { content: MathNode }).content)
  if (node.type !== 'OperatorNode')
    throw new Error('Use polynomial expressions with numbers, x, and +, −, ×, ÷, or powers 0, 1, and 2.')
  const op = node as unknown as { op: string; args: MathNode[] }
  if (op.op === '+' || op.op === '-') {
    const left = polynomial(op.args[0]),
      right = polynomial(op.args[1])
    return combine(left, right, op.op)
  }
  if (op.op === 'unary+') return polynomial(op.args[0])
  if (op.op === 'unary-') return polynomial(op.args[0]).map(negF) as Polynomial
  if (op.op === '*') return combine(polynomial(op.args[0]), polynomial(op.args[1]), '*')
  if (op.op === '/') {
    const numerator = polynomial(op.args[0]),
      denominator = polynomial(op.args[1])
    if (!isZero(denominator[1]) || !isZero(denominator[2]))
      throw new Error('Division is supported only by a nonzero rational constant.')
    if (isZero(denominator[0])) throw new Error('Division by zero is not supported.')
    return numerator.map((value) => divF(value, denominator[0])) as Polynomial
  }
  if (op.op === '^') {
    const exponent = op.args[1]
    if (exponent.type !== 'ConstantNode') throw new Error('Powers must be the integers 0, 1, or 2.')
    const power = Number((exponent as unknown as { value: number }).value)
    if (![0, 1, 2].includes(power))
      throw new Error(
        'Only polynomial equations of degree 2 or less are supported; powers must be 0, 1, or 2.',
      )
    const base = polynomial(op.args[0])
    if (power === 0) return constant(frac(1n))
    return power === 1 ? base : combine(base, base, '*')
  }
  throw new Error('Use polynomial expressions with numbers, x, and +, −, ×, ÷, or powers 0, 1, and 2.')
}
function showPolynomial(p: Polynomial): string {
  const terms: string[] = []
  for (let i = 2; i >= 0; i--) {
    const c = p[i]
    if (isZero(c)) continue
    const negative = c.n < 0n,
      magnitude = frac(negative ? -c.n : c.n, c.d)
    const body =
      i === 0 ? showF(magnitude) : `${showF(magnitude) === '1' ? '' : showF(magnitude)}x${i === 2 ? '²' : ''}`
    terms.push(`${terms.length ? (negative ? ' − ' : ' + ') : negative ? '−' : ''}${body}`)
  }
  return terms.join('') || '0'
}
export function solvePolynomialEquation(source: string): AlgebraSolution {
  const sides = splitTopLevel(normalize(source), '=')
  if (sides.length !== 2 || sides.some((side) => !side))
    throw new Error('Enter one equation with an equals sign, such as x^2 = 4.')
  if (source.length > 512) throw new Error('Enter an equation of at most 512 characters.')
  let left: Polynomial, right: Polynomial
  try {
    left = polynomial(math.parse(sides[0]))
    right = polynomial(math.parse(sides[1]))
  } catch (error) {
    if (error instanceof Error) throw error
    throw new Error('This equation could not be parsed.')
  }
  const difference = left.map((value, index) => addF(value, negF(right[index]))) as Polynomial
  const [c, b, a] = difference
  const steps = [
    `Start with ${sides[0]} = ${sides[1]}.`,
    `Move everything to one side and collect like terms: ${showPolynomial(difference)} = 0.`,
  ]
  if (isZero(a) && isZero(b) && isZero(c))
    return {
      steps: [...steps, 'Both sides are identical, so every real number is a solution.'],
      answer: 'All real numbers',
    }
  if (isZero(a) && isZero(b)) return { steps: [...steps, `${showF(c)} = 0 is false.`], answer: 'No solution' }
  if (isZero(a)) {
    const root = divF(negF(c), b)
    steps.push(`${showF(b)}x = ${showF(negF(c))}.`, `Divide both sides by ${showF(b)}: x = ${showF(root)}.`)
    return { steps, answer: `x = ${showF(root)}` }
  }
  const discriminant = addF(mulF(b, b), negF(mulF(frac(4n), mulF(a, c))))
  steps.push(
    `For ${showPolynomial(difference)} = 0, use the quadratic formula: x = (−b ± √(b² − 4ac)) / (2a).`,
    `a = ${showF(a)}, b = ${showF(b)}, c = ${showF(c)}, so the discriminant is ${showF(discriminant)}.`,
  )
  if (discriminant.n < 0n)
    return {
      steps: [...steps, 'The discriminant is negative, so there are no real solutions.'],
      answer: 'No real solution',
    }
  const rootDisc = sqrtF(discriminant)
  if (rootDisc) {
    const denominator = mulF(frac(2n), a)
    const first = divF(addF(negF(b), rootDisc), denominator),
      second = divF(addF(negF(b), negF(rootDisc)), denominator)
    const roots = isZero(addF(first, negF(second))) ? [first] : [first, second].sort(compareF)
    const answer = roots.map((root) => `x = ${showF(root)}`).join(', ')
    steps.push(`√${showF(discriminant)} = ${showF(rootDisc)}, giving ${answer}.`)
    return { steps, answer }
  }
  const an = toNumber(a),
    bn = toNumber(b),
    dn = toNumber(discriminant)
  const roots = [(-bn - Math.sqrt(dn)) / (2 * an), (-bn + Math.sqrt(dn)) / (2 * an)].sort((u, v) => u - v)
  const approximate = roots.map((root) => `x ≈ ${formatValue(root)}`).join(', ')
  const exact = `x = (${showF(negF(b))} ± √${showF(discriminant)}) / ${showF(mulF(frac(2n), a))}`
  steps.push(
    `The discriminant is not a rational perfect square. The exact radical form is ${exact}; the decimal roots are ${approximate}.`,
  )
  return { steps, answer: `${exact}; ${approximate}` }
}
export function findRoots(
  source: string,
  a: number,
  b: number,
  scope: Scope = {},
  names: string[] = [],
): number[] {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a)
    throw new Error('Enter increasing, finite bounds.')
  const sides = splitTopLevel(source, '=')
  if (sides.length > 2 || sides.some((side) => !side))
    throw new Error('Enter an expression or one equation to solve.')
  const left = compileExpression(sides[0], names)
  const right = sides.length === 2 ? compileExpression(sides[1], names) : null
  const rawFn = (x: number) => {
    try {
      const values = { ...scope, x }
      return numeric(left(values)) - (right ? numeric(right(values)) : 0)
    } catch {
      return NaN
    }
  }
  const count = 1600
  const sampleX = (i: number) => {
    const t = i / count,
      difference = b - a
    return Number.isFinite(difference) ? a + difference * t : a * (1 - t) + b * t
  }
  const sampledValues = Array.from({ length: count + 1 }, (_, i) => rawFn(sampleX(i)))
  const finiteMagnitudes = sampledValues.map(Math.abs).filter(Number.isFinite)
  if (finiteMagnitudes.length === 0) throw new Error('The equation has no finite values in this interval.')
  const scale = Math.max(...finiteMagnitudes)
  if (scale === 0)
    throw new Error(
      'The equation is zero at every sample in this interval; it may have infinitely many roots or need a different interval.',
    )
  const fn = (x: number) => rawFn(x) / scale
  const roots: number[] = []
  const rootTolerance = (b / 2 - a / 2) * 2e-6
  const add = (x: number) => {
    if (
      Number.isFinite(x) &&
      Math.abs(fn(x)) < 1e-6 &&
      !roots.some((r) => Math.abs(r / 2 - x / 2) < rootTolerance)
    )
      roots.push(x)
  }
  let previousX = a,
    previous = fn(a)
  if (Math.abs(previous) < 1e-9) add(a)
  for (let i = 1; i <= count; i++) {
    const x = sampleX(i),
      current = fn(x)
    if (Math.abs(current) < 1e-9) add(x)
    if (Number.isFinite(previous) && Number.isFinite(current) && previous * current < 0) {
      const root = bisect(fn, previousX, x)
      if (root !== null) add(root)
    }
    // Newton refinement near a possible even-multiplicity root.
    if (i > 1 && Math.abs(current) < Math.abs(previous) && Math.abs(current) < 0.001) {
      let z = x
      for (let j = 0; j < 30; j++) {
        const f = fn(z),
          d = (fn(z + 1e-6) - fn(z - 1e-6)) / 2e-6
        if (!Number.isFinite(d) || Math.abs(d) < 1e-12) break
        const next = z - f / d
        if (!Number.isFinite(next) || next < a || next > b) break
        z = next
      }
      add(z)
    }
    previousX = x
    previous = current
  }
  return roots.sort((x, y) => x - y)
}

/** Format plain mathematical text for the expression editor without evaluating it. */
export function formatPastedMath(source: string): string | null {
  const input = source.trim()
  if (!input || input.length > 2000 || !/^[\w\s.,()+\-*/^%=!]+$/.test(input)) return null
  try {
    const node = math.parse(input)
    node.traverse((child) => {
      if (
        ![
          'ConstantNode',
          'SymbolNode',
          'OperatorNode',
          'FunctionNode',
          'ParenthesisNode',
          'AssignmentNode',
          'ArrayNode',
          'FunctionAssignmentNode',
        ].includes(child.type)
      ) {
        throw new Error('Unsupported expression')
      }
    })
    return node.toTex({ parenthesis: 'keep' })
  } catch {
    return null
  }
}
