export type MonomialOrder = 'lex' | 'grlex' | 'grevlex'
export type GroebnerResult = {
  variables: string[]
  basis: string[]
  elimination: string[]
  reductions: { polynomial: string; remainder: string; member: boolean }[]
}

type Q = { n: bigint; d: bigint }
type Poly = Map<string, Q>
const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a < 0n ? -a : a)
const q = (n: bigint, d = 1n): Q => {
  if (!d) throw new Error('Division by zero.')
  const sign = d < 0n ? -1n : 1n,
    g = gcd(n, d)
  return { n: (sign * n) / g, d: (d < 0n ? -d : d) / g }
}
const addQ = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d)
const negQ = (a: Q) => ({ n: -a.n, d: a.d })
const mulQ = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d)
const divQ = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n)
const zero = (p: Poly) => p.size === 0
const key = (e: number[]) => e.join(',')
const exps = (k: string) => k.split(',').map(Number)
const clean = (p: Poly) => {
  for (const [k, c] of p) if (!c.n) p.delete(k)
  return p
}
const plus = (a: Poly, b: Poly): Poly => {
  const r = new Map(a)
  for (const [k, c] of b) r.set(k, addQ(r.get(k) ?? q(0n), c))
  return clean(r)
}
const scale = (p: Poly, c: Q): Poly => clean(new Map([...p].map(([k, v]) => [k, mulQ(v, c)])))
const times = (a: Poly, b: Poly): Poly => {
  const r: Poly = new Map()
  for (const [ka, ca] of a)
    for (const [kb, cb] of b) {
      const k = key(exps(ka).map((v, i) => v + exps(kb)[i]))
      r.set(k, addQ(r.get(k) ?? q(0n), mulQ(ca, cb)))
    }
  return clean(r)
}
const subtract = (a: Poly, b: Poly) => plus(a, scale(b, q(-1n)))

function cmpExp(a: number[], b: number[], order: MonomialOrder): number {
  if (order !== 'lex') {
    const da = a.reduce((x, y) => x + y, 0),
      db = b.reduce((x, y) => x + y, 0)
    if (da !== db) return da - db
  }
  if (order === 'grevlex') {
    for (let i = a.length - 1; i >= 0; i--) if (a[i] !== b[i]) return b[i] - a[i]
  } else for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}
const leading = (p: Poly, order: MonomialOrder) =>
  [...p].sort((a, b) => cmpExp(exps(b[0]), exps(a[0]), order))[0]
function reduce(p: Poly, basis: Poly[], order: MonomialOrder): Poly {
  let work = new Map(p),
    rem: Poly = new Map(),
    steps = 0
  while (!zero(work)) {
    if (++steps > 20000)
      throw new Error('Reduction exceeded 20,000 steps; simplify the input or use fewer terms.')
    const [wk, wc] = leading(work, order),
      we = exps(wk)
    let used = false
    for (const g of basis) {
      const first = leading(g, order)
      if (!first) continue
      const ge = exps(first[0])
      if (ge.every((v, i) => v <= we[i])) {
        const mon = key(we.map((v, i) => v - ge[i]))
        const factor = divQ(wc, first[1])
        const shifted = new Map(
          [...g].map(([k, c]) => [key(exps(k).map((v, i) => v + exps(mon)[i])), mulQ(c, factor)]),
        )
        work = subtract(work, shifted)
        used = true
        break
      }
    }
    if (!used) {
      rem.set(wk, wc)
      work.delete(wk)
    }
  }
  return clean(rem)
}
const lcmExp = (a: number[], b: number[]) => a.map((v, i) => Math.max(v, b[i]))
function sPolynomial(a: Poly, b: Poly, order: MonomialOrder): Poly {
  const [ak, ac] = leading(a, order),
    [bk, bc] = leading(b, order),
    ae = exps(ak),
    be = exps(bk),
    l = lcmExp(ae, be),
    da = key(l.map((v, i) => v - ae[i])),
    db = key(l.map((v, i) => v - be[i]))
  const shift = (p: Poly, d: string, c: Q) =>
    new Map([...p].map(([k, v]) => [key(exps(k).map((x, i) => x + exps(d)[i])), mulQ(v, c)]))
  return subtract(shift(a, da, divQ(q(1n), ac)), shift(b, db, divQ(q(1n), bc)))
}

function tokenize(source: string): string[] {
  const tokens = source.match(/\d+|[xyz]|[()+*/^=-]/gi) ?? []
  const joined = tokens.join('')
  const stripped = source.replace(/\s/g, '')
  if (joined.toLowerCase() !== stripped.toLowerCase())
    throw new Error(
      `Unsupported symbol or syntax in “${source}”. Use x, y, z, integers, +, −, *, /, parentheses, and nonnegative integer powers.`,
    )
  return tokens.map((t) => t.toLowerCase())
}
function parse(source: string, vars: string[]): Poly {
  const text = source.trim()
  if (!text) throw new Error('Enter at least one polynomial.')
  if (text.length > 500) throw new Error('Keep each polynomial under 500 characters.')
  const equal = text.indexOf('=')
  if (equal !== text.lastIndexOf('=')) throw new Error('Use at most one equals sign per polynomial.')
  const left = equal < 0 ? text : text.slice(0, equal),
    right = equal < 0 ? '0' : text.slice(equal + 1),
    ts = [...tokenize(left), '@', ...tokenize(right), '$']
  let i = 0
  const constant = (n: bigint): Poly => (n ? new Map([[key(vars.map(() => 0)), q(n)]]) : new Map())
  const add = (a: Poly, b: Poly, sgn = 1) => plus(a, scale(b, q(BigInt(sgn))))
  const atom = (): Poly => {
    const t = ts[i++]
    if (t === '(') {
      const p = expr()
      if (ts[i++] !== ')') throw new Error('Missing closing parenthesis.')
      return p
    }
    if (t === '-') return scale(atom(), q(-1n))
    if (t === '+') return atom()
    if (t === '@' || t === '$' || !t) throw new Error('Expected a polynomial term.')
    if (/^\d+$/.test(t)) {
      if (t.length > 10 || BigInt(t) > 1000000000n)
        throw new Error('Integer coefficients must be at most 1,000,000,000 in magnitude.')
      return constant(BigInt(t))
    }
    if (vars.includes(t)) {
      const e = vars.map((v) => (v === t ? 1 : 0))
      return new Map([[key(e), q(1n)]])
    }
    throw new Error(`Unknown variable “${t}”.`)
  }
  const power = (): Poly => {
    let p = atom()
    if (ts[i] === '^') {
      i++
      const n = ts[i++]
      if (!/^\d+$/.test(n) || Number(n) > 8) throw new Error('Powers must be integers from 0 to 8.')
      let r = constant(1n)
      for (let k = 0; k < Number(n); k++) r = times(r, p)
      p = r
    }
    return p
  }
  const product = (): Poly => {
    let p = power()
    while (ts[i] === '*' || ts[i] === '/') {
      const op = ts[i++],
        b = power()
      if (op === '*') p = times(p, b)
      else {
        if (zero(b)) throw new Error('Division by zero.')
        if (b.size !== 1 || exps([...b.keys()][0]).some(Boolean))
          throw new Error('Division is allowed by nonzero rational constants only.')
        p = scale(p, divQ(q(1n), [...b.values()][0]))
      }
    }
    return p
  }
  const expr = (): Poly => {
    let p = product()
    while (ts[i] === '+' || ts[i] === '-') {
      const op = ts[i++],
        b = product()
      p = add(p, b, op === '+' ? 1 : -1)
    }
    return p
  }
  const result = expr()
  if (ts[i] !== '@') throw new Error('Expected a complete polynomial on the left side.')
  i++
  const rhs = expr()
  if (ts[i] !== '$') throw new Error('Expected a complete polynomial on the right side.')
  return subtract(result, rhs)
}
function format(p: Poly, vars: string[], order: MonomialOrder): string {
  if (zero(p)) return '0'
  return [...p]
    .sort((a, b) => cmpExp(exps(b[0]), exps(a[0]), order))
    .map(([k, c], idx) => {
      const e = exps(k),
        factors = e.flatMap((v, i) => (v ? [`${vars[i]}${v === 1 ? '' : `^${v}`}`] : [])),
        abs = c.n < 0n ? q(-c.n, c.d) : c,
        coeff = abs.d === 1n ? String(abs.n) : `${abs.n}/${abs.d}`,
        omit = coeff === '1' && factors.length > 0,
        body = [omit ? '' : coeff, ...factors].filter(Boolean).join('*') || '1'
      return `${idx === 0 ? (c.n < 0n ? '-' : '') : c.n < 0n ? ' - ' : ' + '}${body}`
    })
    .join('')
}
function groebner(generators: Poly[], order: MonomialOrder): Poly[] {
  let basis: Poly[] = []
  for (const p of generators) {
    const r = reduce(p, basis, order)
    if (!zero(r)) basis.push(scale(r, divQ(q(1n), leading(r, order)[1])))
  }
  const pairs: [number, number][] = []
  for (let i = 0; i < basis.length; i++) for (let j = 0; j < i; j++) pairs.push([j, i])
  let work = 0
  while (pairs.length) {
    if (++work > 2000)
      throw new Error(
        'Buchberger computation exceeded 2,000 pairs; reduce the system or use fewer variables.',
      )
    const [i, j] = pairs.shift()!,
      s = sPolynomial(basis[i], basis[j], order),
      r = reduce(s, basis, order)
    if (!zero(r)) {
      const normalized = scale(r, divQ(q(1n), leading(r, order)[1]))
      const n = basis.length
      basis.push(normalized)
      for (let k = 0; k < n; k++) pairs.push([k, n])
    }
    if (basis.length > 60)
      throw new Error('The basis grew beyond 60 polynomials; this system is too large for the workspace.')
  }
  const minimal = basis.filter(
    (p, i) =>
      !basis.some(
        (g, j) =>
          i !== j &&
          leading(g, order) &&
          leading(p, order) &&
          exps(leading(g, order)[0]).every((v, k) => v <= exps(leading(p, order)[0])[k]),
      ),
  )
  return minimal
    .map((p, i) => {
      const tailBasis = minimal.filter((_, j) => i !== j)
      const remainder = reduce(p, tailBasis, order)
      return scale(remainder, divQ(q(1n), leading(remainder, order)![1]))
    })
    .sort((a, b) => cmpExp(exps(leading(b, order)![0]), exps(leading(a, order)![0]), order))
}
export function computeGroebner(
  input: string[],
  order: MonomialOrder,
  eliminate: string | null = null,
  queries: string[] = [],
): GroebnerResult {
  if (!['lex', 'grlex', 'grevlex'].includes(order))
    throw new Error('Choose lex, graded lex, or graded reverse lexicographic order.')
  if (input.length < 1 || input.length > 8) throw new Error('Use 1 to 8 equations in one system.')
  const chars = [...new Set([...input, ...queries].join(' ').toLowerCase().match(/[xyz]/g) ?? [])].sort()
  if (chars.length < 1) throw new Error('Use at least one variable: x, y, or z.')
  if (chars.length > 3) throw new Error('This workspace supports at most three variables (x, y, z).')
  if (queries.length > 5) throw new Error('Check at most 5 membership polynomials at a time.')
  const vars = chars,
    generators = input.map((s) => parse(s, vars))
  if (generators.some((p) => p.size > 80))
    throw new Error('Each input is limited to 80 terms after expansion.')
  const basis = groebner(generators, order),
    elimination = eliminate
      ? (() => {
          if (!vars.includes(eliminate))
            throw new Error('Choose a variable present in the system to eliminate.')
          const orderVars = [eliminate, ...vars.filter((v) => v !== eliminate)]
          const reordered = generators.map(
            (p) => new Map([...p].map(([k, c]) => [key(orderVars.map((v) => exps(k)[vars.indexOf(v)])), c])),
          )
          const eBasis = groebner(reordered, 'lex')
          return eBasis
            .filter((p) => [...p.keys()].every((k) => exps(k)[0] === 0))
            .map((p) => {
              const original = new Map(
                [...p].map(([k, c]) => [key(vars.map((v) => exps(k)[orderVars.indexOf(v)])), c]),
              )
              return format(original, vars, order)
            })
        })()
      : []
  return {
    variables: vars,
    basis: basis.map((p) => format(p, vars, order)),
    elimination,
    reductions: queries.map((query) => {
      const p = parse(query, vars)
      if (p.size > 80) throw new Error('Each membership polynomial is limited to 80 terms after expansion.')
      const remainder = reduce(p, basis, order)
      return { polynomial: query, remainder: format(remainder, vars, order), member: zero(remainder) }
    }),
  }
}
