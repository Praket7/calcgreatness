type Q = { n: bigint; d: bigint }
type Token = { kind: 'number' | 'x' | 'operator' | 'end'; value: string }
export type RationalFactor = { polynomial: string; multiplicity: number; root?: string }
export type Factorization = { scalar: string; factors: RationalFactor[]; degree: number; verified: true }

const abs = (n: bigint) => (n < 0n ? -n : n)
function gcd(a: bigint, b: bigint): bigint {
  a = abs(a)
  b = abs(b)
  while (b) [a, b] = [b, a % b]
  return a || 1n
}
function q(n: bigint, d = 1n): Q {
  if (!d) throw new Error('Division by zero is not allowed.')
  if (d < 0n) {
    n = -n
    d = -d
  }
  const g = gcd(n, d)
  return { n: n / g, d: d / g }
}
const add = (a: Q, b: Q): Q => q(a.n * b.d + b.n * a.d, a.d * b.d)
const neg = (a: Q): Q => q(-a.n, a.d)
const mul = (a: Q, b: Q): Q => q(a.n * b.n, a.d * b.d)
const div = (a: Q, b: Q): Q => q(a.n * b.d, a.d * b.n)
const zero = () => q(0n)
const one = () => q(1n)
const isZero = (a: Q) => a.n === 0n
const trim = (a: Q[]) => {
  while (a.length > 1 && isZero(a.at(-1)!)) a.pop()
  return a
}
const addPoly = (a: Q[], b: Q[], sign = 1) =>
  trim(
    Array.from({ length: Math.max(a.length, b.length) }, (_, i) =>
      add(a[i] ?? zero(), sign > 0 ? (b[i] ?? zero()) : neg(b[i] ?? zero())),
    ),
  )
function mulPoly(a: Q[], b: Q[]): Q[] {
  if (a.length + b.length - 2 > 3) throw new Error('Only polynomials of degree 3 or less are supported.')
  const out = Array.from({ length: a.length + b.length - 1 }, zero)
  a.forEach((x, i) =>
    b.forEach((y, j) => {
      out[i + j] = add(out[i + j], mul(x, y))
    }),
  )
  return trim(out)
}
function tokenize(source: string): Token[] {
  if (!source.trim()) throw new Error('Enter a polynomial in x.')
  if (source.length > 256) throw new Error('Use at most 256 characters.')
  const out: Token[] = []
  let i = 0
  while (i < source.length) {
    if (/\s/.test(source[i])) {
      i++
      continue
    }
    const rest = source.slice(i),
      number = /^(?:\d+(?:\.\d{0,9})?|\.\d{1,9})/.exec(rest)
    if (number) {
      out.push({ kind: 'number', value: number[0] })
      i += number[0].length
      continue
    }
    if (source[i].toLowerCase() === 'x') {
      out.push({ kind: 'x', value: 'x' })
      i++
      continue
    }
    if ('+-*/^()'.includes(source[i])) {
      out.push({ kind: 'operator', value: source[i] })
      i++
      continue
    }
    throw new Error(
      `Unsupported character “${source[i]}”. Use rational numbers, x, +, −, *, /, powers, and parentheses.`,
    )
  }
  out.push({ kind: 'end', value: '' })
  return out
}
function parse(source: string): Q[] {
  const tokens = tokenize(source)
  let at = 0
  const peek = () => tokens[at],
    take = (value?: string) => {
      const t = tokens[at++]
      if (value && t.value !== value) throw new Error(`Expected “${value}”.`)
      return t
    }
  const atom = (): Q[] => {
    if (peek().value === '(') {
      take('(')
      const value = expression()
      take(')')
      return value
    }
    if (peek().kind === 'x') {
      take()
      return [zero(), one()]
    }
    if (peek().kind === 'number') {
      const text = take().value
      const [whole, fraction = ''] = text.split('.')
      return [q(BigInt((whole || '0') + fraction), 10n ** BigInt(fraction.length))]
    }
    throw new Error('Expected a rational number, x, or a parenthesized expression.')
  }
  const power = (): Q[] => {
    let value = atom()
    if (peek().value === '^') {
      take('^')
      const t = take()
      const exponent = Number(t.value)
      if (t.kind !== 'number' || !Number.isInteger(exponent) || exponent < 0 || exponent > 3)
        throw new Error('Powers must be whole numbers from 0 to 3.')
      let result = [one()]
      for (let i = 0; i < exponent; i++) result = mulPoly(result, value)
      value = result
    }
    return value
  }
  const unary = (): Q[] => {
    if (peek().value === '+' || peek().value === '-') {
      const sign = take().value
      const value = unary()
      return sign === '-' ? value.map(neg) : value
    }
    return power()
  }
  const product = (): Q[] => {
    let value = unary()
    while (peek().value === '*' || peek().value === '/') {
      const op = take().value,
        right = unary()
      if (op === '*') value = mulPoly(value, right)
      else {
        if (right.length !== 1) throw new Error('Divide only by a nonzero rational constant.')
        value = value.map((item) => div(item, right[0]))
      }
    }
    return value
  }
  function expression(): Q[] {
    let value = product()
    while (peek().value === '+' || peek().value === '-') {
      const op = take().value
      value = addPoly(value, product(), op === '+' ? 1 : -1)
    }
    return value
  }
  const result = expression()
  if (peek().kind !== 'end') throw new Error(`Unexpected “${peek().value}”. Use * for multiplication.`)
  if (result.some((item) => abs(item.n) > 1_000_000n || item.d > 1_000_000n))
    throw new Error('Reduced coefficients must have numerator and denominator at most 1,000,000.')
  return trim(result)
}
function formatQ(value: Q): string {
  if (value.d === 1n) return String(value.n)
  return `${value.n}/${value.d}`
}
function formatPoly(coefficients: Q[]): string {
  const terms: string[] = []
  for (let i = coefficients.length - 1; i >= 0; i--) {
    const c = coefficients[i]
    if (isZero(c)) continue
    const magnitude = q(abs(c.n), c.d),
      variable = i === 0 ? '' : i === 1 ? 'x' : `x^${i}`
    const coefficient = i > 0 && magnitude.n === magnitude.d ? '' : formatQ(magnitude)
    const body = `${coefficient}${variable}` || '1'
    terms.push(`${terms.length ? (c.n < 0n ? ' − ' : ' + ') : c.n < 0n ? '−' : ''}${body}`)
  }
  return terms.join('') || '0'
}
function divisors(n: bigint): bigint[] {
  n = abs(n)
  const out: bigint[] = []
  for (let i = 1n; i * i <= n; i++)
    if (n % i === 0n) {
      out.push(i)
      if (i * i !== n) out.push(n / i)
    }
  return out
}
function integerPrimitive(coefficients: Q[]): bigint[] {
  const lcm = coefficients.reduce((value, item) => (value / gcd(value, item.d)) * item.d, 1n)
  let values = coefficients.map((item) => item.n * (lcm / item.d)),
    common = values.reduce((value, item) => gcd(value, item), 0n)
  values = values.map((item) => item / common)
  if (values.at(-1)! < 0n) values = values.map((item) => -item)
  if (values.some((item) => abs(item) > 1_000_000_000n))
    throw new Error('Cleared integer coefficients must be at most 1,000,000,000 in magnitude.')
  return values
}
function rationalRoots(coefficients: Q[]): Q[] {
  const ints = integerPrimitive(coefficients),
    constant = abs(ints[0]),
    leading = abs(ints.at(-1)!)
  if (!constant) return [zero()]
  const candidates = new Map<string, Q>()
  for (const p of divisors(constant))
    for (const d of divisors(leading))
      for (const sign of [-1n, 1n]) {
        const root = q(sign * p, d)
        candidates.set(`${root.n}/${root.d}`, root)
      }
  return [...candidates.values()].sort((a, b) => Number(a.n * b.d - b.n * a.d) / Number(a.d * b.d))
}
function divideRoot(coefficients: Q[], root: Q): Q[] {
  const quotient = Array.from({ length: coefficients.length - 1 }, zero)
  quotient[quotient.length - 1] = coefficients.at(-1)!
  for (let i = quotient.length - 2; i >= 0; i--)
    quotient[i] = add(coefficients[i + 1], mul(root, quotient[i + 1]))
  return trim(quotient)
}
function samePoly(a: Q[], b: Q[]): boolean {
  return a.length === b.length && a.every((v, i) => v.n === b[i].n && v.d === b[i].d)
}

/** Exact factorization over Q for degree <= 3. Factors are monic and irreducible over Q. */
export function factorRationalPolynomial(source: string): Factorization {
  let polynomial = parse(source)
  const degree = isZero(polynomial.at(-1)!) ? -1 : polynomial.length - 1
  if (degree > 3)
    throw new Error(
      'Exact factorization currently supports degree 0 through 3. Degree 4 and higher are not supported.',
    )
  if (degree < 0) throw new Error('The zero polynomial has no unique factorization.')
  if (degree === 0) return { scalar: formatQ(polynomial[0]), factors: [], degree, verified: true }
  const scalar = polynomial.at(-1)!,
    factors: RationalFactor[] = []
  while (polynomial.length > 1) {
    const root = rationalRoots(polynomial).find((candidate) => {
      let value = zero()
      for (let i = polynomial.length - 1; i >= 0; i--) value = add(mul(value, candidate), polynomial[i])
      return isZero(value)
    })
    if (!root) break
    const linear = [neg(root), one()]
    let multiplicity = 0
    while (polynomial.length > 1) {
      let value = zero()
      for (let i = polynomial.length - 1; i >= 0; i--) value = add(mul(value, root), polynomial[i])
      if (!isZero(value)) break
      polynomial = divideRoot(polynomial, root)
      multiplicity++
    }
    factors.push({ polynomial: formatPoly(linear), multiplicity, root: formatQ(root) })
  }
  if (polynomial.length > 1)
    factors.push({
      polynomial: formatPoly(polynomial.map((value) => div(value, polynomial.at(-1)!))),
      multiplicity: 1,
    })
  const reconstructed = factors.reduce<Q[]>(
    (product, factor) => {
      let matched = factor.root
        ? [neg(q(BigInt(factor.root.split('/')[0]), BigInt(factor.root.split('/')[1] ?? '1'))), one()]
        : parse(factor.polynomial)
      for (let i = 0; i < factor.multiplicity; i++) product = mulPoly(product, matched)
      return product
    },
    [scalar],
  )
  if (!samePoly(trim(reconstructed), parse(source)))
    throw new Error(
      'Internal verification failed: multiplying the factors did not reproduce the input polynomial.',
    )
  return { scalar: formatQ(scalar), factors, degree, verified: true }
}
