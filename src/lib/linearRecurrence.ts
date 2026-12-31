export type Exact = { n: bigint; d: bigint }
export type LinearRecurrenceResult = {
  roots: { value: string; multiplicity: number }[]
  characteristic: string[]
  terms: string[]
  generatingNumerator: string[]
  generatingFunctionMatches: boolean
}

const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b))
export function exact(n: bigint, d = 1n): Exact {
  if (d === 0n) throw new Error('A denominator cannot be zero.')
  const sign = d < 0n ? -1n : 1n,
    divisor = gcd(n, d)
  return { n: (sign * n) / divisor, d: (sign * d) / divisor }
}
const add = (a: Exact, b: Exact): Exact => exact(a.n * b.d + b.n * a.d, a.d * b.d)
const neg = (a: Exact): Exact => exact(-a.n, a.d)
const mul = (a: Exact, b: Exact): Exact => exact(a.n * b.n, a.d * b.d)
const div = (a: Exact, b: Exact): Exact => exact(a.n * b.d, a.d * b.n)
const text = (a: Exact) => (a.d === 1n ? `${a.n}` : `${a.n}/${a.d}`)
const zero = () => exact(0n)
const one = () => exact(1n)

function parseRational(source: string): Exact {
  const match = source.trim().match(/^([+-]?\d+)(?:\s*\/\s*(\d+))?$/)
  if (!match) throw new Error(`Use integers or fractions such as 3, -2, or 1/4; received “${source.trim()}”.`)
  return exact(BigInt(match[1]), BigInt(match[2] ?? '1'))
}

function parseFactors(source: string) {
  const compact = source.replace(/\s+/g, '')
  if (!compact || compact.length > 240)
    throw new Error('Enter a characteristic polynomial as a product of linear factors.')
  const factors: { root: Exact; multiplicity: number }[] = []
  const pattern = /^\(x([+-])((?:\d+)(?:\/\d+)?)\)(?:\^(\d+))?$/
  let order = 0
  for (const part of compact.split('*')) {
    const match = part.match(pattern)
    if (!match)
      throw new Error('Use factors like (x - 1), (x + 2/3), and positive integer powers, joined by *.')
    const value = parseRational(match[2])
    const root = match[1] === '-' ? value : neg(value)
    const multiplicity = Number(match[3] ?? 1)
    if (!Number.isSafeInteger(multiplicity) || multiplicity < 1 || multiplicity > 8)
      throw new Error('Each factor power must be an integer from 1 to 8.')
    order += multiplicity
    if (order > 8) throw new Error('Characteristic polynomial order is limited to 8.')
    const previous = factors.find((factor) => factor.root.n === root.n && factor.root.d === root.d)
    if (previous) previous.multiplicity += multiplicity
    else factors.push({ root, multiplicity })
  }
  if (!order) throw new Error('The characteristic polynomial must have order 1–8.')
  return factors
}

const multiplyPoly = (a: Exact[], b: Exact[]) => {
  const out = Array.from({ length: a.length + b.length - 1 }, zero)
  a.forEach((left, i) =>
    b.forEach((right, j) => {
      out[i + j] = add(out[i + j], mul(left, right))
    }),
  )
  return out
}

export function solveLinearRecurrence(
  factorText: string,
  initialText: string[],
  count: number,
): LinearRecurrenceResult {
  const roots = parseFactors(factorText),
    order = roots.reduce((sum, factor) => sum + factor.multiplicity, 0)
  if (!Number.isInteger(count) || count < order || count > 100)
    throw new Error(`Term count must be an integer from ${order} to 100.`)
  if (initialText.length !== order)
    throw new Error(`Enter exactly ${order} initial values, from x₀ through x${order - 1}.`)
  const initial = initialText.map(parseRational)
  const denominator = roots.reduce(
    (poly, factor) => {
      const linear = [one(), neg(factor.root)]
      return multiplyPoly(
        poly,
        Array.from({ length: factor.multiplicity }).reduce<Exact[]>(
          (value) => multiplyPoly(value, linear),
          [one()],
        ),
      )
    },
    [one()],
  )
  const terms = [...initial]
  for (let n = order; n < count; n++) {
    let next = zero()
    for (let j = 1; j <= order; j++) next = add(next, neg(mul(denominator[j], terms[n - j])))
    terms.push(next)
  }
  const numerator = denominator.slice(0, order).map((coefficient, k) => {
    let value = zero()
    for (let j = 0; j <= k; j++) value = add(value, mul(denominator[k - j], initial[j]))
    return value
  })
  const fromGeneratingFunction: Exact[] = []
  for (let n = 0; n < count; n++) {
    let value = numerator[n] ?? zero()
    for (let j = 1; j <= Math.min(n, order); j++)
      value = add(value, neg(mul(denominator[j], fromGeneratingFunction[n - j])))
    fromGeneratingFunction.push(value)
  }
  return {
    roots: roots.map((factor) => ({ value: text(factor.root), multiplicity: factor.multiplicity })),
    characteristic: denominator.map(text),
    terms: terms.map(text),
    generatingNumerator: numerator.map(text),
    generatingFunctionMatches: terms.every(
      (term, index) => term.n * fromGeneratingFunction[index].d === fromGeneratingFunction[index].n * term.d,
    ),
  }
}
