export type Relation = '<' | '<=' | '>' | '>=' | '='
export type Constraint = { id: string; expression: string; relation: Relation; bound: number }
export type Bounds = { xMin: number; xMax: number; yMin: number; yMax: number }
type Term = { coefficient: number; x: number; y: number }
type Token = { kind: 'number' | 'variable' | 'operator' | 'end'; value: string }

const MAX_DEGREE = 6
const MAX_TERMS = 64
const MAX_TEXT = 160
const key = (x: number, y: number) => `${x},${y}`

function tokenize(source: string): Token[] {
  if (!source.trim() || source.length > MAX_TEXT)
    throw new Error(`Enter a polynomial expression of at most ${MAX_TEXT} characters.`)
  const tokens: Token[] = []
  let i = 0
  while (i < source.length) {
    if (/\s/.test(source[i])) {
      i++
      continue
    }
    const rest = source.slice(i)
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest)
    if (number) {
      const value = Number(number[0])
      if (!Number.isFinite(value) || Math.abs(value) > 1e9)
        throw new Error('Coefficients must be finite and at most 1,000,000,000 in magnitude.')
      tokens.push({ kind: 'number', value: number[0] })
      i += number[0].length
      continue
    }
    const variable = /^[xy]/i.exec(rest)
    if (variable) {
      tokens.push({ kind: 'variable', value: variable[0].toLowerCase() })
      i++
      continue
    }
    if ('+-*^()'.includes(source[i])) {
      tokens.push({ kind: 'operator', value: source[i] })
      i++
      continue
    }
    throw new Error(`Unsupported character “${source[i]}”. Use numbers, x, y, +, −, *, ^, and parentheses.`)
  }
  tokens.push({ kind: 'end', value: '' })
  return tokens
}

function add(a: Map<string, Term>, b: Map<string, Term>, scale = 1): Map<string, Term> {
  const out = new Map(a)
  for (const [k, t] of b) {
    const old = out.get(k)
    const coefficient = (old?.coefficient ?? 0) + scale * t.coefficient
    if (Math.abs(coefficient) < 1e-14) out.delete(k)
    else out.set(k, { ...t, coefficient })
  }
  if (
    out.size > MAX_TERMS ||
    [...out.values()].some((t) => !Number.isFinite(t.coefficient) || Math.abs(t.coefficient) > 1e12)
  )
    throw new Error('This expression exceeds the supported polynomial size.')
  return out
}
function multiply(a: Map<string, Term>, b: Map<string, Term>): Map<string, Term> {
  const out = new Map<string, Term>()
  for (const u of a.values())
    for (const v of b.values()) {
      const x = u.x + v.x,
        y = u.y + v.y
      if (x + y > MAX_DEGREE) throw new Error(`Polynomial degree must be at most ${MAX_DEGREE}.`)
      const k = key(x, y),
        coefficient = (out.get(k)?.coefficient ?? 0) + u.coefficient * v.coefficient
      if (!Number.isFinite(coefficient) || Math.abs(coefficient) > 1e12)
        throw new Error('This expression exceeds the supported coefficient range.')
      if (Math.abs(coefficient) < 1e-14) out.delete(k)
      else out.set(k, { coefficient, x, y })
    }
  if (out.size > MAX_TERMS) throw new Error(`Use at most ${MAX_TERMS} polynomial terms.`)
  return out
}

export function parsePolynomial(source: string, variable: 'x' | 'y' | 'xy' = 'xy'): Term[] {
  const tokens = tokenize(source)
  let at = 0
  const peek = () => tokens[at],
    take = (v?: string) => {
      const t = tokens[at]
      if (v && t.value !== v) throw new Error(`Expected “${v}”.`)
      at++
      return t
    }
  const constant = (n: number) => new Map([[key(0, 0), { coefficient: n, x: 0, y: 0 }]])
  const atom = (): Map<string, Term> => {
    const t = peek()
    if (t.value === '+' || t.value === '-') {
      take()
      const result = atom()
      return t.value === '-'
        ? new Map([...result].map(([k, v]) => [k, { ...v, coefficient: -v.coefficient }]))
        : result
    }
    if (t.value === '(') {
      take('(')
      const result = expression()
      take(')')
      return result
    }
    if (t.kind === 'number') {
      take()
      return constant(Number(t.value))
    }
    if (t.kind === 'variable') {
      take()
      if ((variable === 'x' && t.value === 'y') || (variable === 'y' && t.value === 'x'))
        throw new Error(`Only ${variable} is allowed in this expression.`)
      return new Map([
        [
          key(t.value === 'x' ? 1 : 0, t.value === 'y' ? 1 : 0),
          { coefficient: 1, x: t.value === 'x' ? 1 : 0, y: t.value === 'y' ? 1 : 0 },
        ],
      ])
    }
    throw new Error('Expected a number, x, y, or parenthesized expression.')
  }
  const power = (): Map<string, Term> => {
    let result = atom()
    if (peek().value === '^') {
      take('^')
      const exponent = take()
      const n = Number(exponent.value)
      if (exponent.kind !== 'number' || !Number.isInteger(n) || n < 0 || n > MAX_DEGREE)
        throw new Error(`Powers must be whole numbers from 0 to ${MAX_DEGREE}.`)
      let out = constant(1)
      for (let i = 0; i < n; i++) out = multiply(out, result)
      result = out
    }
    return result
  }
  const product = (): Map<string, Term> => {
    let result = power()
    while (peek().value === '*') {
      take('*')
      result = multiply(result, power())
    }
    return result
  }
  const expression = (): Map<string, Term> => {
    let result = product()
    while (peek().value === '+' || peek().value === '-') {
      const op = take().value
      result = add(result, product(), op === '+' ? 1 : -1)
    }
    return result
  }
  const result = expression()
  if (peek().kind !== 'end')
    throw new Error(`Unexpected “${peek().value}”. Use explicit * for multiplication.`)
  return [...result.values()]
}

export function evaluatePolynomial(terms: Term[], x: number, y: number): number {
  return terms.reduce((sum, t) => sum + t.coefficient * x ** t.x * y ** t.y, 0)
}
export function parseConstraint(source: string, id = 'constraint'): Constraint {
  const match = /^(.*?)\s*(<=|>=|<|>|=)\s*(.*?)$/.exec(source)
  if (!match) throw new Error('Write a polynomial comparison, such as x^2 + y^2 <= 9.')
  const bound = Number(match[3])
  if (!match[3].trim() || !Number.isFinite(bound) || Math.abs(bound) > 1e9)
    throw new Error('The right side must be a finite number with magnitude at most 1,000,000,000.')
  parsePolynomial(match[1])
  return { id, expression: match[1].trim(), relation: match[2] as Relation, bound }
}
export function satisfiesConstraint(value: number, relation: Relation, bound: number): boolean {
  return relation === '<'
    ? value < bound
    : relation === '<='
      ? value <= bound
      : relation === '>'
        ? value > bound
        : relation === '>='
          ? value >= bound
          : value === bound
}

export type SampledRegion = { width: number; height: number; cells: Uint8Array; inside: number }
export function sampleFeasibleRegion(
  constraints: Constraint[],
  bounds: Bounds,
  width = 180,
  height = 140,
): SampledRegion {
  if (
    ![bounds.xMin, bounds.xMax, bounds.yMin, bounds.yMax].every(Number.isFinite) ||
    bounds.xMin >= bounds.xMax ||
    bounds.yMin >= bounds.yMax
  )
    throw new Error('Plot bounds must be finite and increasing.')
  if (width < 2 || height < 2 || width * height > 100_000)
    throw new Error('Sample grid must contain between 4 and 100,000 points.')
  if (constraints.length > 12) throw new Error('Use at most 12 constraints at once.')
  const compiled = constraints.map((c) => ({ c, terms: parsePolynomial(c.expression) }))
  const cells = new Uint8Array(width * height)
  let inside = 0
  for (let row = 0; row < height; row++)
    for (let col = 0; col < width; col++) {
      const x = bounds.xMin + ((bounds.xMax - bounds.xMin) * col) / (width - 1),
        y = bounds.yMax - ((bounds.yMax - bounds.yMin) * row) / (height - 1)
      if (
        compiled.every(({ c, terms }) =>
          satisfiesConstraint(evaluatePolynomial(terms, x, y), c.relation, c.bound),
        )
      ) {
        cells[row * width + col] = 1
        inside++
      }
    }
  return { width, height, cells, inside }
}

export type IntervalSolution = { intervals: string[]; roots: string[]; empty: boolean }
type Root = { value: number; exact: string }
function radical(n: number): string {
  if (n === 0) return '0'
  const r = Math.sqrt(n)
  if (Number.isInteger(r)) return String(r)
  for (let d = 2; d <= 12; d++) {
    const q = n * d * d
    if (Number.isInteger(Math.sqrt(q))) return `√${q}/${d}`
  }
  return `√(${n})`
}
function rootsOf(terms: Term[]): Root[] {
  const coefficients = Array.from({ length: 3 }, (_, i) => terms.find((t) => t.x === i)?.coefficient ?? 0)
  if (terms.some((t) => t.y !== 0 || t.x > 2))
    throw new Error('Exact interval solving supports degree 0, 1, or 2 polynomials in x.')
  const [c, b, a] = coefficients
  if (Math.abs(a) < 1e-14) {
    if (Math.abs(b) < 1e-14) return []
    const v = -c / b
    return [{ value: v, exact: Number.isInteger(v) ? String(v) : `(${String(-c)})/(${String(b)})` }]
  }
  const d = b * b - 4 * a * c
  if (d < 0) return []
  if (d === 0) {
    const v = -b / (2 * a)
    return [{ value: v, exact: Number.isInteger(v) ? String(v) : `(${String(-b)})/(${String(2 * a)})` }]
  }
  const s = Math.sqrt(d),
    values = [(-b - s) / (2 * a), (-b + s) / (2 * a)].sort((u, v) => u - v)
  const denom = 2 * a,
    sign = denom < 0 ? -1 : 1,
    den = Math.abs(denom),
    bs = -b * sign
  const left = `(${String(bs)} − ${radical(d)})/${String(den)}`,
    right = `(${String(bs)} + ${radical(d)})/${String(den)}`
  return values.map((value, i) => ({
    value,
    exact: Number.isInteger(value) ? String(value) : i === 0 ? left : right,
  }))
}
export function solveUnivariate(constraints: Constraint[], min = -10, max = 10): IntervalSolution {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max)
    throw new Error('Interval endpoints must be finite and increasing.')
  if (constraints.length > 12) throw new Error('Use at most 12 constraints at once.')
  const compiled = constraints.map((c) => ({ c, terms: parsePolynomial(c.expression, 'x') })),
    roots: Root[] = []
  for (const { c, terms } of compiled) {
    const shifted = terms.map((t) => ({ ...t, coefficient: t.coefficient }))
    const constant = shifted.find((t) => t.x === 0)
    if (constant) constant.coefficient -= c.bound
    else shifted.push({ x: 0, y: 0, coefficient: -c.bound })
    roots.push(...rootsOf(shifted).filter((r) => r.value >= min && r.value <= max))
  }
  const unique = roots
    .sort((a, b) => a.value - b.value)
    .filter((r, i, all) => i === 0 || Math.abs(r.value - all[i - 1].value) > 1e-9)
    .map((r) => ({ ...r, value: r.value }))
  const points = [min, ...unique.map((r) => r.value), max]
  const goodIntervals: boolean[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const m = (points[i] + points[i + 1]) / 2
    goodIntervals.push(
      compiled.every(({ c, terms }) =>
        satisfiesConstraint(evaluatePolynomial(terms, m, 0), c.relation, c.bound),
      ),
    )
  }
  const goodPoints = points.map((x) =>
    compiled.every(({ c, terms }) =>
      satisfiesConstraint(evaluatePolynomial(terms, x, 0), c.relation, c.bound),
    ),
  )
  const format = (v: number) => {
    if (Math.abs(v - min) < 1e-9) return String(min)
    if (Math.abs(v - max) < 1e-9) return String(max)
    return unique.find((r) => Math.abs(r.value - v) < 1e-9)?.exact ?? String(Number(v.toPrecision(8)))
  }
  const intervals: string[] = []
  let i = 0
  while (i < goodIntervals.length) {
    if (!goodIntervals[i]) {
      i++
      continue
    }
    let start = i
    while (i + 1 < goodIntervals.length && goodIntervals[i + 1] && goodPoints[i + 1]) i++
    intervals.push(
      `${goodPoints[start] ? '[' : '('}${format(points[start])}, ${format(points[i + 1])}${goodPoints[i + 1] ? ']' : ')'}`,
    )
    i++
  }
  for (let j = 0; j < points.length; j++)
    if (
      goodPoints[j] &&
      !goodIntervals[j - 1] &&
      !goodIntervals[j] &&
      !intervals.some((s) => s.includes(format(points[j])))
    )
      intervals.push(`[${format(points[j])}, ${format(points[j])}]`)
  return {
    intervals: intervals.length ? intervals : ['∅'],
    roots: unique.map((r) => r.exact),
    empty: intervals.length === 0,
  }
}
