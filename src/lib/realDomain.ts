import { all, create, type MathNode } from 'mathjs'

const math = create(all!, { number: 'number', predictable: true })
type Restriction = { node: MathNode; kind: 'nonzero' | 'nonnegative' | 'positive'; reason: string }
export type DomainAnalysis = {
  expression: string
  roots: number[]
  excludedPoints: number[]
  intervals: string[]
  restrictions: string[]
  evaluate: (x: number) => number | null
}

function polynomial(node: MathNode): [number, number, number] | null {
  if (node.type === 'ConstantNode') return [Number((node as unknown as { value: number }).value), 0, 0]
  if (node.type === 'SymbolNode') {
    const name = (node as unknown as { name: string }).name
    return name === 'x' ? [0, 1, 0] : name === 'pi' ? [Math.PI, 0, 0] : name === 'e' ? [Math.E, 0, 0] : null
  }
  if (node.type === 'ParenthesisNode') return polynomial((node as unknown as { content: MathNode }).content)
  if (node.type !== 'OperatorNode') return null
  const op = node as unknown as { op: string; args: MathNode[] }
  const a = polynomial(op.args[0])
  if (!a) return null
  if (op.args.length === 1)
    return op.op === '-' ? (a.map((value) => -value) as [number, number, number]) : op.op === '+' ? a : null
  const b = polynomial(op.args[1])
  if (!b) return null
  if (op.op === '+' || op.op === '-')
    return a.map((value, i) => value + (op.op === '+' ? b[i] : -b[i])) as [number, number, number]
  if (op.op === '*') {
    const out = [0, 0, 0]
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        if (i + j > 2 && Math.abs(a[i] * b[j]) > 1e-12) return null
        if (i + j <= 2) out[i + j] += a[i] * b[j]
      }
    return out as [number, number, number]
  }
  if (op.op === '/')
    return b[1] === 0 && b[2] === 0 && b[0] !== 0
      ? (a.map((value) => value / b[0]) as [number, number, number])
      : null
  if (op.op === '^' && b[1] === 0 && b[2] === 0 && b[0] === 0) return [1, 0, 0]
  if (op.op === '^' && b[1] === 0 && b[2] === 0 && b[0] === 1) return a
  if (op.op === '^' && b[1] === 0 && b[2] === 0 && b[0] === 2) {
    const out = [0, 0, 0]
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        if (i + j > 2 && Math.abs(a[i] * a[j]) > 1e-12) return null
        if (i + j <= 2) out[i + j] += a[i] * a[j]
      }
    return out as [number, number, number]
  }
  return null
}

function roots(node: MathNode): number[] {
  const coeff = polynomial(node)
  if (!coeff)
    throw new Error(
      'Restrictions must reduce to a polynomial of degree at most 2. Try a factored linear or quadratic expression.',
    )
  const [c, b, a] = coeff,
    eps = 1e-12
  if (Math.abs(a) < eps) return Math.abs(b) < eps ? [] : [-c / b]
  const d = b * b - 4 * a * c
  if (d < -eps) return []
  if (Math.abs(d) <= eps) return [-b / (2 * a)]
  return [(-b - Math.sqrt(d)) / (2 * a), (-b + Math.sqrt(d)) / (2 * a)].sort((x, y) => x - y)
}

function constantValue(node: MathNode): number | null {
  if (node.toString().includes('x')) return null
  try {
    const value = Number(node.compile().evaluate({ pi: Math.PI, e: Math.E }))
    return Number.isFinite(value) ? value : null
  } catch {
    return null
  }
}

function format(x: number): string {
  return Number(x.toPrecision(8)).toString()
}
function validAt(restrictions: Restriction[], x: number): boolean {
  return restrictions.every((item) => {
    try {
      const value = Number(item.node.compile().evaluate({ x }))
      return (
        Number.isFinite(value) &&
        (item.kind === 'nonzero' ? value !== 0 : item.kind === 'positive' ? value > 0 : value >= 0)
      )
    } catch {
      return false
    }
  })
}

export function analyzeRealDomain(source: string): DomainAnalysis {
  const expression = source.trim()
  if (!expression || expression.length > 180) throw new Error('Enter an expression from 1 to 180 characters.')
  let node: MathNode
  try {
    node = math.parse(expression)
  } catch {
    throw new Error('Check the expression syntax and parentheses.')
  }
  const functions = new Set(['sqrt', 'log', 'ln', 'abs', 'sin', 'cos', 'asin', 'acos', 'atan', 'exp'])
  const restrictions: Restriction[] = []
  let count = 0
  node.traverse((part) => {
    if (++count > 100) throw new Error('Keep the expression under 100 syntax nodes.')
    if (part.type === 'SymbolNode') {
      const name = (part as unknown as { name: string }).name
      if (name !== 'x' && name !== 'pi' && name !== 'e' && !functions.has(name))
        throw new Error(`Unknown symbol “${name}”. Use x, pi, and e.`)
    }
    if (part.type === 'FunctionNode') {
      const fn = (part as unknown as { fn: { type: string; name: string } }).fn
      if (fn.type !== 'SymbolNode' || !functions.has(fn.name))
        throw new Error('Use sqrt, ln, log, abs, sin, cos, asin, acos, atan, or exp.')
    }
    if (
      !['ConstantNode', 'SymbolNode', 'OperatorNode', 'ParenthesisNode', 'FunctionNode'].includes(part.type)
    )
      throw new Error('This expression form is not supported.')
    if (part.type === 'OperatorNode') {
      const op = part as unknown as { op: string; args: MathNode[] }
      if (!['+', '-', '*', '/', '^'].includes(op.op)) throw new Error('Use +, −, ×, ÷, and powers.')
      if (op.op === '/' && op.args[1])
        restrictions.push({ node: op.args[1], kind: 'nonzero', reason: 'Denominator must not be zero' })
      if (op.op === '^') {
        const exponent = op.args[1] ? constantValue(op.args[1]) : null
        if (exponent === null || !Number.isInteger(exponent) || Math.abs(exponent) > 12)
          throw new Error('Powers must be integer constants from −12 to 12.')
        if (exponent < 0)
          restrictions.push({
            node: op.args[0],
            kind: 'nonzero',
            reason: 'Base of a negative power must not be zero',
          })
      }
    }
    if (part.type === 'FunctionNode') {
      const call = part as unknown as { fn: { name: string }; args: MathNode[] },
        arg = call.args[0]
      if (call.fn.name === 'sqrt')
        restrictions.push({ node: arg, kind: 'nonnegative', reason: 'Square-root input must be nonnegative' })
      if (call.fn.name === 'log' || call.fn.name === 'ln')
        restrictions.push({ node: arg, kind: 'positive', reason: 'Logarithm input must be positive' })
      if (call.fn.name === 'asin' || call.fn.name === 'acos') {
        restrictions.push({
          node: math.parse(`1+(${arg.toString()})`),
          kind: 'nonnegative',
          reason: 'Inverse-trig input must be at least −1',
        })
        restrictions.push({
          node: math.parse(`1-(${arg.toString()})`),
          kind: 'nonnegative',
          reason: 'Inverse-trig input must be at most 1',
        })
      }
    }
  })
  const allRoots = [
    ...new Set(
      restrictions
        .flatMap((item) => roots(item.node))
        .filter(Number.isFinite)
        .map((x) => Number(x.toPrecision(12))),
    ),
  ].sort((a, b) => a - b)
  const excludedPoints = allRoots.filter((x) => !validAt(restrictions, x))
  const boundaries = [-Infinity, ...allRoots, Infinity]
  const parts: string[] = []
  for (let i = 0; i < boundaries.length - 1; i++) {
    const left = boundaries[i],
      right = boundaries[i + 1]
    const sample =
      left === -Infinity
        ? right === Infinity
          ? 0
          : right - Math.max(1, Math.abs(right) + 1)
        : right === Infinity
          ? left + Math.max(1, Math.abs(left) + 1)
          : left + (right - left) / 2
    if (!validAt(restrictions, sample)) continue
    const leftClosed = left !== -Infinity && validAt(restrictions, left),
      rightClosed = right !== Infinity && validAt(restrictions, right)
    parts.push(
      `${leftClosed ? '[' : '('}${left === -Infinity ? '-∞' : format(left)}, ${right === Infinity ? '∞' : format(right)}${rightClosed ? ']' : ')'}`,
    )
  }
  const compiled = node.compile()
  return {
    expression,
    roots: allRoots,
    excludedPoints,
    intervals: parts,
    restrictions: [...new Set(restrictions.map((item) => item.reason))],
    evaluate(x) {
      if (!validAt(restrictions, x)) return null
      try {
        const y = Number(compiled.evaluate({ x, pi: Math.PI, e: Math.E }))
        return Number.isFinite(y) ? y : null
      } catch {
        return null
      }
    },
  }
}
