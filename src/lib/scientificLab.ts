import { compileExpression, numeric } from './math'
import { compileComplexFunction } from './domainColoring'
import { catalog } from './labCatalog'

export type Point = [number, number]
export type Figure = { lines: Point[][]; caption: string; arrows?: boolean; dots?: boolean; equal?: boolean }
export type Answer = { value: string; notes: string[]; figure?: Figure }
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const fail = (s: string): never => {
  throw new Error(s)
}
function finite(x: number) {
  return Number.isFinite(x) ? x : fail('The result is undefined or outside numerical range.')
}
export const fmt = (x: number) => String(+finite(x).toPrecision(11))
function number(s: string, min = -1e6, max = 1e6, integer = false) {
  const x = Number(s)
  if (!s.trim() || !Number.isFinite(x) || x < min || x > max || (integer && !Number.isInteger(x)))
    fail('Enter ' + (integer ? 'an integer' : 'a number') + ' between ' + min + ' and ' + max + '.')
  return x
}
function whole(s: string) {
  if (!/^[+-]?\d{1,32}$/.test(s.trim())) fail('Use integers of up to 32 digits.')
  return BigInt(s.trim())
}
const mod = (a: bigint, m: bigint) => ((a % m) + m) % m
function gcd(a: bigint, b: bigint) {
  let x = 1n,
    y = 0n
  while (b) {
    const q = a / b
    ;[a, b] = [b, a % b]
    ;[x, y] = [y, x - q * y]
  }
  return { d: a, x }
}
function poly(a: bigint[]) {
  return (
    a
      .map((v, i) =>
        v === 0n
          ? ''
          : (v < 0n ? ' − ' : ' + ') +
            (i && [1n, -1n].includes(v) ? '' : String(v < 0n ? -v : v)) +
            (i > 1 ? 'x^' + i : i ? 'x' : ''),
      )
      .reverse()
      .join('')
      .replace(/^ \+ /, '')
      .trim() || '0'
  )
}
function multiply(a: bigint[], b: bigint[]) {
  const out = range(a.length + b.length - 1).map(() => 0n)
  a.forEach((v, i) => b.forEach((w, j) => (out[i + j] += v * w)))
  return out
}
function exact(k: number, s: string[]): Answer {
  const list = (i: number) => s[i].split(',').map(whole)
  if (k === 0) {
    let [base, e, m] = s.map(whole)
    if (m < 2n) fail('Modulus must be at least 2.')
    base = mod(base, m)
    if (e < 0n) {
      const { d, x } = gcd(base, m)
      if (d !== 1n) fail('No inverse exists for this base and modulus.')
      base = mod(x, m)
      e = -e
    }
    let r = 1n
    const notes: string[] = []
    while (e) {
      if (e % 2n) r = (r * base) % m
      notes.push('Exponent ' + e + ' · base ' + base + ' · accumulator ' + r)
      base = (base * base) % m
      e /= 2n
    }
    return { value: String(r), notes }
  }
  if (k === 1) {
    const a = list(0),
      b = list(1)
    if (a.length !== b.length || b.some((x) => x < 2n) || b.length > 12)
      fail('Use matching lists of up to 12 entries with moduli ≥ 2.')
    let x = 0n,
      m = 1n
    b.forEach((n, i) => {
      const g = gcd(m, n)
      const delta = a[i] - x
      if (delta % g.d) fail('Incompatible congruence at row ' + (i + 1))
      x += m * mod((delta / g.d) * g.x, n / g.d)
      m *= n / g.d
      x = mod(x, m)
    })
    return { value: x + ' (mod ' + m + ')', notes: b.map((n) => x + ' mod ' + n + ' = ' + (x % n)) }
  }
  if (k === 2) {
    const n = number(s[0], 1, 100, true),
      counts = range(n + 1).map((i) => Number(i === 0))
    for (let j = 1; j <= n; j++) for (let i = j; i <= n; i++) counts[i] += counts[i - j]
    const index = number(s[1], 1, Math.min(counts[n], 100), true)
    const rows: number[][] = []
    function visit(rest: number, max: number, row: number[]) {
      if (!rest) rows.push(row)
      for (let i = Math.min(rest, max); i > 0 && rows.length < 100; i--) visit(rest - i, i, [...row, i])
    }
    visit(n, n, [])
    if (rows.length !== Math.min(100, counts[n])) fail('Enumeration disagrees with the partition count.')
    const choice = rows[index - 1]
    return {
      value: counts[n] + ' partitions',
      notes: rows.map((r, i) => i + 1 + '. ' + r.join(' + ')),
      figure: {
        caption: 'Ferrers diagram · ' + choice.join(' + '),
        lines: choice.map((v, i) => range(v).map((j) => [j, -i])),
        dots: true,
        equal: true,
      },
    }
  }
  if (k === 3) {
    const a = whole(s[0]),
      b = whole(s[1]),
      d = BigInt(number(s[2], 0, 1e6, true)),
      r = BigInt(Math.floor(Math.sqrt(Number(d))))
    if (!b || r * r === d)
      return { value: poly([-a - b * r, 1n]), notes: ['The radical simplifies to an integer.'] }
    return {
      value: poly([a * a - b * b * d, -2n * a, 1n]),
      notes: [
        'Multiply the two conjugate factors. Substitution gives b²d − b²d = 0.',
        'The radicand is not a square, so the quadratic is irreducible over the rationals.',
      ],
    }
  }
  if (k === 4) {
    const n = number(s[0], 1, 100, true),
      factors = new Map<number, bigint[]>()
    for (let j = 1; j <= n; j++)
      if (n % j === 0) {
        let a: bigint[] = range(j + 1).map((i) => (i === j ? 1n : i === 0 ? -1n : 0n))
        for (const [l, b] of factors)
          if (j % l === 0) {
            const q = range(a.length - b.length + 1).map(() => 0n)
            for (let i = q.length - 1; i >= 0; i--) {
              q[i] = a[i + b.length - 1]
              b.forEach((c, t) => (a[t + i] -= q[i] * c))
            }
            if (a.some(Boolean)) fail('Polynomial division left a remainder.')
            a = q
          }
        factors.set(j, a)
      }
    const product = [...factors.values()].reduce(multiply)
    if (product.length !== n + 1 || product.some((v, i) => v !== (i === 0 ? -1n : i === n ? 1n : 0n)))
      fail('The factor product check failed.')
    return {
      value: poly(factors.get(n)!),
      notes: [...Array.from(factors, ([i, p]) => 'Φ' + i + ' = ' + poly(p)), 'Product = ' + poly(product)],
    }
  }
  const p = list(0),
    q = list(1),
    n = number(s[2], 1, 100, true)
  if (q[0] !== 1n || Math.max(p.length, q.length) > 24) fail('Use up to 24 coefficients with Q(0) = 1.')
  const a: bigint[] = []
  for (let i = 0; i < n; i++)
    a.push((p[i] ?? 0n) - q.slice(1, i + 1).reduce((v, c, j) => v + c * a[i - j - 1], 0n))
  const check = multiply(q, a)
  if (a.some((_, i) => check[i] !== (p[i] ?? 0n))) fail('Coefficient check failed.')
  return {
    value: a.join(', '),
    notes: ['P = ' + poly(p), 'Q = ' + poly(q), 'Verified Q × series = P through degree ' + (n - 1) + '.'],
  }
}
const curve = (f: (x: number) => number, a: number, b: number, n = 120): Point[] =>
  range(n + 1).map((i) => {
    const x = a + ((b - a) * i) / n
    return [x, finite(f(x))]
  })
function simpson(f: (x: number) => number, a: number, b: number, n = 256) {
  const h = (b - a) / n
  let sum = f(a) + f(b)
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * f(a + h * i)
  return finite((h * sum) / 3)
}
function logGamma(x: number): number {
  if (x <= 0 && Number.isInteger(x)) fail('Gamma has a pole at each nonpositive integer.')
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - logGamma(1 - x)
  let y = x,
    shift = 0
  while (y < 14) {
    shift -= Math.log(y)
    y++
  }
  return (
    shift +
    (y - 0.5) * Math.log(y) -
    y +
    0.5 * Math.log(2 * Math.PI) +
    1 / (12 * y) -
    1 / (360 * y ** 3) +
    1 / (1260 * y ** 5) -
    1 / (1680 * y ** 7)
  )
}
function special(k: number, s: string[]): Answer {
  const N = (i: number, a: number, b: number) => number(s[i], a, b)
  const plot = (
    f: (x: number) => number,
    x: number,
    a: number,
    b: number,
    caption: string,
    notes: string[] = [],
  ): Answer => ({ value: fmt(f(x)), notes, figure: { lines: [curve(f, a, b)], caption } })
  if (k === 6) {
    const n = number(s[0], 0, 12, true),
      x = N(1, -12, 12)
    const J = (v: number, m = n) => simpson((t) => Math.cos(m * t - v * Math.sin(t)), 0, Math.PI) / Math.PI
    return plot((v) => J(v), x, -12, 12, 'J' + n + '(x) on [−12, 12]', [
      'Recurrence residual = ' + fmt(x * (J(x, n - 1) + J(x, n + 1)) - 2 * n * J(x)),
      'Cosine integral for integer order. Near a zero, absolute errors dominate.',
    ])
  }
  if (k === 7) {
    const phi = N(0, -Math.PI, Math.PI),
      m = N(1, -10, 0.99)
    const F = (x: number, n = 512) => simpson((t) => 1 / Math.sqrt(1 - m * Math.sin(t) ** 2), 0, x, n)
    return plot((v) => F(v), phi, -Math.PI, Math.PI, 'F(φ | ' + m + ') for −π ≤ φ ≤ π', [
      'Change on doubling the mesh = ' + fmt(Math.abs(F(phi) - F(phi, 256))),
      'The parameter is m = k².',
    ])
  }
  if (k === 8) {
    const x = N(0, -10, 170),
      y = logGamma(x),
      sign = x > 0 || Math.sin(Math.PI * x) > 0 ? 1 : -1
    return {
      value: fmt(sign * Math.exp(y)),
      notes: [
        'log |Γ(x)| = ' + fmt(y),
        'Computed by recurrence, reflection and a Stirling expansion. Values near poles are sensitive to rounding.',
      ],
    }
  }
  if (k <= 11) {
    const n = number(s[0], 0, 16, true),
      a = k === 11 ? N(1, 0, 5) : 0,
      l = k === 9 ? -1 : k === 10 ? -4 : 0,
      h = k === 9 ? 1 : k === 10 ? 4 : 20,
      x = N(s.length - 1, l, h)
    function P(t: number, m = n, c = 2) {
      let p = 1,
        q = k === 9 ? t : k === 10 ? c * t : 1 + a - t
      for (let i = 1; i < m; i++)
        [p, q] = [
          q,
          k === 9
            ? ((2 * i + 1) * t * q - i * p) / (i + 1)
            : k === 10
              ? c * (t * q - i * p)
              : ((2 * i + 1 + a - t) * q - (i + a) * p) / (i + 1),
        ]
      return m ? q : 1
    }
    if (k === 9) {
      const adjacent = Math.max(0, n - 1)
      const cross = simpson((t) => P(t) * P(t, n === 0 ? 1 : adjacent), -1, 1, 4096)
      const roots = range(n).map((i) => {
        let v = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5))
        for (let j = 0; j < 12; j++) v -= (P(v) * (v * v - 1)) / (n * (v * P(v) - P(v, n - 1)))
        return fmt(v)
      })
      return plot((t) => P(t), x, l, h, 'P' + n + ' on [−1, 1]', [
        'Roots · ' + (roots.join(', ') || 'none'),
        'Inner product with P' + (n === 0 ? 1 : adjacent) + ' ≈ ' + fmt(cross) + ' · expected 0',
        'Integral of Pₙ² ≈ ' + fmt(simpson((t) => P(t) ** 2, -1, 1, 4096)) + ' · exact 2/' + (2 * n + 1),
      ])
    }
    const weight = (t: number) => (k === 10 ? Math.exp((-t * t) / 2) : Math.sqrt(t ** a * Math.exp(-t)))
    const other = n === 0 ? 1 : n - 1
    // Square the integration variable for the Laguerre integral to resolve the endpoint at zero.
    const inner = (i: number, j: number) =>
      k === 10
        ? simpson((t) => P(t, i) * P(t, j) * Math.exp(-t * t), -12, 12, 2048)
        : simpson((t) => 2 * t * P(t * t, i) * P(t * t, j) * weight(t * t) ** 2, 0, 12, 4096)
    const normalized = inner(n, other) / Math.sqrt(inner(n, n) * inner(other, other))
    const notes = [
      k === 10 ? 'Physicists’ Hₙ above · probabilists’ Heₙ = ' + fmt(P(x, n, 1)) : 'Weight xᵅ exp(−x)',
      'Normalized weighted inner product with order ' + other + ' ≈ ' + fmt(normalized) + ' · expected 0',
      'Numerical integration over ' + (k === 10 ? '[−12, 12]' : '[0, 144]') + '.',
    ]
    return {
      value: fmt(P(x)),
      notes,
      figure: {
        lines: [curve((t) => P(t) * weight(t), l, h)],
        caption: 'Polynomial × √weight on [' + l + ', ' + h + ']',
      },
    }
  }
  if (k === 13) {
    const p = N(0, 1.05, 30),
      n = 50000
    let sum = 0
    for (let j = n; j >= 1; j--) sum += j ** -p
    const low = (n + 1) ** (1 - p) / (p - 1),
      high = n ** (1 - p) / (p - 1)
    return {
      value: fmt(sum + (low + high) / 2),
      notes: [
        'Integral test · truncation error ≤ ' + fmt((high - low) / 2) + ' before rounding.',
        '50,000 terms, summed from smallest to largest.',
      ],
    }
  }
  const hyper = k === 12,
    a = N(0, 0, hyper ? 2 : 100),
    b = hyper ? N(1, 0, 2) : 0,
    c = hyper ? N(2, 1, 100) : 1,
    z = hyper ? N(3, -0.85, 0.85) : N(1, -0.9, 0.9)
  let term = hyper ? 1 : z,
    sum = term
  for (let j = 1; j <= 1000; j++) {
    term *= hyper ? (z * (a + j - 1) * (b + j - 1)) / ((c + j - 1) * j) : z * (j / (j + 1)) ** a
    sum += term
    const ratio = Math.abs(z) * (hyper ? (1 + 1 / (j + 1)) ** 2 : 1)
    if (ratio < 1 && (Math.abs(term) * ratio) / (1 - ratio) < 1e-13)
      return { value: fmt(sum), notes: [j + 1 + ' terms · geometric tail below 10⁻¹³ before rounding.'] }
  }
  return fail('The series did not converge within 1,000 terms.')
}

function evaluate(source: string, names: string[]) {
  const f = compileExpression(source, [], names)
  return (...args: number[]) => finite(numeric(f(Object.fromEntries(names.map((v, i) => [v, args[i]])))))
}
export function labResult(k: number, s: string[]): Answer {
  if (
    !catalog[k] ||
    s.length !== catalog[k][2].split('|').length ||
    s.some((v) => !v.trim() || v.length > 140)
  )
    fail('Fill in each field using at most 140 characters.')
  if (k < 6) return exact(k, s)
  if (k < 15) return special(k, s)
  if (k === 15) {
    const f = compileComplexFunction(s[0]),
      w = number(s[1], 0.01, 10)
    const lines: Point[][] = []
    let omitted = 0
    for (let j = -5; j <= 5; j++)
      for (const vertical of [false, true]) {
        let line: Point[] = []
        for (let i = -40; i <= 40; i++) {
          const a = (w * j) / 5,
            b = (w * i) / 40,
            p = f({ re: vertical ? a : b, im: vertical ? b : a })
          if (!p || !Number.isFinite(p.re + p.im) || Math.hypot(p.re, p.im) > 1e4) {
            if (line.length) lines.push(line)
            line = []
            omitted++
            continue
          }
          line.push([p.re, p.im])
        }
        if (line.length) lines.push(line)
      }
    if (!lines.length) fail('No mapped points within the display range.')
    return {
      value: lines.reduce((v, l) => v + l.length, 0) + ' samples',
      notes: [
        omitted + ' samples omitted (undefined or magnitude above 10,000).',
        'A sampled grid cannot certify conformality. Critical points and branch cuts may distort the image.',
      ],
      figure: { lines, caption: 'Mapped grid · real and imaginary axes', equal: true },
    }
  }
  if (k === 16) {
    const fields = s.slice(0, 3).map((t) => evaluate(t, ['x', 'y', 'z'])),
      z = number(s[3]),
      r = number(s[4], 2, 7, true)
    const lines: Point[][] = []
    const project = (x: number, y: number, v: number): Point => [x - 0.55 * y, 0.42 * y + v]
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const u = fields.map((f) => f(x, y, z)),
          m = Math.hypot(...u) || 1
        lines.push([project(x, y, 0), project(x + (0.7 * u[0]) / m, y + (0.7 * u[1]) / m, (0.7 * u[2]) / m)])
      }
    const div = fields.reduce((sum, f, i) => {
      const d = [0, 0, z],
        h = 1e-5
      d[i] += h
      const up = f(...d)
      d[i] -= 2 * h
      return sum + (up - f(...d)) / (2 * h)
    }, 0)
    return {
      value: 'Divergence ≈ ' + fmt(div),
      notes: [
        'Centered differences at (0, 0, ' + z + ').',
        'Arrows show normalized 3D directions in oblique projection.',
      ],
      figure: { lines, caption: 'Horizontal slice at z = ' + z, arrows: true, equal: true },
    }
  }
  if (k === 17) {
    const [P, Q] = s.slice(0, 2).map((v) => evaluate(v, ['x', 'y'])),
      [x, y] = s.slice(2, 4).map((v) => evaluate(v, ['t']))
    const a = number(s[4]),
      b = number(s[5])
    const path = (n: number): Point[] =>
      range(n + 1).map((i) => {
        const t = a + ((b - a) * i) / n
        return [x(t), y(t)]
      })
    const integrate = (points: Point[]) =>
      points.slice(1).reduce((v, [u, w], i) => {
        const [j, l] = points[i],
          p = (u + j) / 2,
          q = (w + l) / 2
        return v + (u - j) * P(p, q) + (w - l) * Q(p, q)
      }, 0)
    const fine = integrate(path(1024))
    return {
      value: fmt(fine),
      notes: [
        'Reversed path · ' + fmt(integrate(path(1024).reverse())),
        'Change from 512 segments · ' + fmt(Math.abs(fine - integrate(path(512)))),
      ],
      figure: { lines: [path(128)], caption: 'Path in the xy plane', equal: true },
    }
  }
  if (k === 18) {
    const coords = s.slice(0, 3).map((v) => evaluate(v, ['u', 'v'])),
      field = s.slice(3, 6).map((v) => evaluate(v, ['x', 'y', 'z']))
    const [[a, b], [c, d]] = s.slice(6).map((v) => {
      const pair = v.split(',').map((w) => number(w))
      if (pair.length !== 2 || pair[0] === pair[1]) fail('Use two distinct bounds separated by a comma.')
      return pair
    })
    function mesh(n: number) {
      const du = (b - a) / n,
        dv = (d - c) / n
      let area = 0,
        flux = 0
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const u = a + (i + 0.5) * du,
            v = c + (j + 0.5) * dv
          const p = coords.map((f) => f(u, v)),
            A = coords.map((f) => f(u + du / 2, v) - f(u - du / 2, v)),
            B = coords.map((f) => f(u, v + dv / 2) - f(u, v - dv / 2))
          const normal = [0, 1, 2].map(
            (t) => A[(t + 1) % 3] * B[(t + 2) % 3] - A[(t + 2) % 3] * B[(t + 1) % 3],
          )
          area += Math.hypot(...normal)
          flux += normal.reduce((sum, x, t) => sum + x * field[t](...p), 0)
        }
      return { area, flux }
    }
    const fine = mesh(32),
      rough = mesh(16)
    return {
      value: 'Flux ≈ ' + fmt(fine.flux),
      notes: [
        'Area ≈ ' + fmt(fine.area),
        'Normal follows ∂u × ∂v with signed bounds.',
        'Flux change from 16² to 32² cells · ' + fmt(Math.abs(fine.flux - rough.flux)),
      ],
    }
  }
  const f = evaluate(s[0], ['t', 'y']),
    start = number(s[1]),
    end = number(s[3]),
    tol = number(s[4], 1e-10, 0.1)
  if (start === end) fail('Choose distinct initial and final times.')
  let t = start,
    y = number(s[2]),
    h = (end - start) / 10,
    rejected = 0
  const steps: Point[] = [[t, y]],
    line: Point[] = [[t, y]]
  function rk(x: number, v: number, h: number) {
    const a = f(x, v),
      b = f(x + h / 2, v + (h * a) / 2),
      c = f(x + h / 2, v + (h * b) / 2),
      d = f(x + h, v + h * c)
    return finite(v + (h * (a + 2 * b + 2 * c + d)) / 6)
  }
  while (t !== end) {
    if (steps.length + rejected > 3000 || !Number.isFinite(h) || t + h === t)
      fail('Step limit reached. Shorten the interval or relax tolerance.')
    if (Math.abs(h) > Math.abs(end - t)) h = end - t
    const coarse = rk(t, y, h),
      fine = rk(t + h / 2, rk(t, y, h / 2), h / 2),
      err = Math.abs(fine - coarse) / 15
    if (err <= tol) {
      const next = finite(fine + (fine - coarse) / 15)
      const mid = (y + next) / 2 + (h * (f(t, y) - f(t + h, next))) / 8
      line.push([t + h / 2, mid])
      t += h
      y = next
      line.push([t, y])
      steps.push([t, y])
    } else rejected++
    h *= Math.min(3, Math.max(0.2, 0.9 * (tol / err) ** 0.2))
  }
  return {
    value: 'y(' + end + ') ≈ ' + fmt(y),
    notes: [
      steps.length - 1 + ' accepted steps · ' + rejected + ' rejected',
      'Local absolute tolerance, with cubic Hermite midpoint samples. Global error may be larger.',
    ],
    figure: { lines: [line], caption: 'Solution y(t)' },
  }
}
