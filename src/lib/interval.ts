import { all, create, type MathNode } from 'mathjs'

export interface Interval {
  lower: number
  upper: number
}
export interface RootIsolation {
  intervals: Interval[]
  complete: boolean
  examined: number
}

const math = create(all!, { number: 'number' })
const buffer = new ArrayBuffer(8)
const view = new DataView(buffer)
function adjacent(value: number, direction: -1 | 1): number {
  if (Number.isNaN(value) || value === direction * Infinity) return value
  if (value === 0) return direction * Number.MIN_VALUE
  view.setFloat64(0, value)
  let bits = view.getBigUint64(0)
  bits += BigInt(value > 0 ? direction : -direction)
  view.setBigUint64(0, bits)
  return view.getFloat64(0)
}
const down = (x: number) => adjacent(x, -1)
const up = (x: number) => adjacent(x, 1)
function make(lower: number, upper: number): Interval {
  if (!Number.isFinite(lower) || !Number.isFinite(upper))
    throw new Error('Interval arithmetic reached a non-finite bound.')
  if (lower > upper) throw new Error('Interval bounds are reversed.')
  return { lower, upper }
}
export function interval(lower: number, upper: number): Interval {
  return make(lower, upper)
}
export function add(a: Interval, b: Interval): Interval {
  return make(down(a.lower + b.lower), up(a.upper + b.upper))
}
export function subtract(a: Interval, b: Interval): Interval {
  return make(down(a.lower - b.upper), up(a.upper - b.lower))
}
export function multiply(a: Interval, b: Interval): Interval {
  const values = [a.lower * b.lower, a.lower * b.upper, a.upper * b.lower, a.upper * b.upper]
  return make(down(Math.min(...values)), up(Math.max(...values)))
}
export function divide(a: Interval, b: Interval): Interval {
  if (b.lower <= 0 && b.upper >= 0) throw new Error('Division by an interval containing zero is undefined.')
  return multiply(a, make(down(1 / b.upper), up(1 / b.lower)))
}
function power(a: Interval, n: number): Interval {
  if (!Number.isSafeInteger(n) || Math.abs(n) > 32)
    throw new Error('Powers must be integer constants between -32 and 32.')
  if (n === 0) return interval(1, 1)
  if (n < 0) return divide(interval(1, 1), power(a, -n))
  if (n % 2 === 0) {
    const hi = Math.max(a.lower ** n, a.upper ** n)
    const lo = a.lower <= 0 && a.upper >= 0 ? 0 : Math.min(a.lower ** n, a.upper ** n)
    return make(lo === 0 ? 0 : down(lo), up(hi))
  }
  return make(down(a.lower ** n), up(a.upper ** n))
}
function trig(a: Interval, fn: 'sin' | 'cos'): Interval {
  if (a.upper - a.lower >= 2 * Math.PI) return interval(-1, 1)
  const f = fn === 'sin' ? Math.sin : Math.cos
  const values = [f(a.lower), f(a.upper)]
  const shift = fn === 'sin' ? Math.PI / 2 : 0
  const first = Math.ceil((a.lower - shift) / Math.PI),
    last = Math.floor((a.upper - shift) / Math.PI)
  for (let k = first; k <= last; k++) values.push(k % 2 === 0 ? 1 : -1)
  return make(Math.max(-1, down(Math.min(...values))), Math.min(1, up(Math.max(...values))))
}
function unary(name: string, a: Interval): Interval {
  switch (name) {
    case 'sin':
    case 'cos':
      return trig(a, name)
    case 'exp':
      return make(down(Math.exp(a.lower)), up(Math.exp(a.upper)))
    case 'log':
      if (a.lower <= 0) throw new Error('log(x) requires an interval strictly above zero.')
      return make(down(Math.log(a.lower)), up(Math.log(a.upper)))
    case 'sqrt':
      if (a.lower < 0) throw new Error('sqrt(x) requires a nonnegative interval.')
      return make(a.lower === 0 ? 0 : down(Math.sqrt(a.lower)), up(Math.sqrt(a.upper)))
    case 'abs':
      return make(
        a.lower <= 0 && a.upper >= 0 ? 0 : down(Math.min(Math.abs(a.lower), Math.abs(a.upper))),
        up(Math.max(Math.abs(a.lower), Math.abs(a.upper))),
      )
    default:
      throw new Error(`Function “${name}” is not supported for interval evaluation.`)
  }
}
type INode = MathNode & { [key: string]: unknown }
function evaluateNode(node: INode, x: Interval): Interval {
  if (node.type === 'ConstantNode') {
    const value = (node as unknown as { value: unknown }).value
    if (typeof value !== 'number' || !Number.isFinite(value))
      throw new Error('Use finite numeric constants only.')
    return interval(value, value)
  }
  if (node.type === 'SymbolNode') {
    const name = (node as unknown as { name: string }).name
    if (name === 'x') return x
    if (name === 'pi') return interval(down(Math.PI), up(Math.PI))
    if (name === 'e') return interval(down(Math.E), up(Math.E))
    throw new Error(`Symbol “${name}” is not supported; use x, pi, or e.`)
  }
  if (node.type === 'ParenthesisNode') return evaluateNode((node as unknown as { content: INode }).content, x)
  if (node.type === 'OperatorNode') {
    const op = node as unknown as { op: string; args: INode[] }
    if (op.args.length === 1) {
      const a = evaluateNode(op.args[0], x)
      if (op.op === '+') return a
      if (op.op === '-') return make(-a.upper, -a.lower)
    }
    if (op.args.length !== 2) throw new Error('Only unary signs and binary arithmetic are supported.')
    const a = evaluateNode(op.args[0], x),
      b = evaluateNode(op.args[1], x)
    if (op.op === '+') return add(a, b)
    if (op.op === '-') return subtract(a, b)
    if (op.op === '*') return multiply(a, b)
    if (op.op === '/') return divide(a, b)
    if (op.op === '^' && op.args[1].type === 'ConstantNode')
      return power(a, Number((op.args[1] as unknown as { value: unknown }).value))
    throw new Error('Use +, −, ×, ÷, or a supported integer constant power.')
  }
  if (node.type === 'FunctionNode') {
    const call = node as unknown as { fn: { type: string; name: string }; args: INode[] }
    if (call.fn.type !== 'SymbolNode' || call.args.length !== 1)
      throw new Error('Only supported single-argument functions can be evaluated.')
    return unary(call.fn.name, evaluateNode(call.args[0], x))
  }
  throw new Error(`Expression node “${node.type}” is not supported for interval evaluation.`)
}
function parseExpression(expression: string): INode {
  const source = expression
    .trim()
    .replace(/−/g, '-')
    .replace(/×|·/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi')
    .replace(/\*\*/g, '^')
  if (!source || source.length > 512) throw new Error('Enter an expression of at most 512 characters.')
  let node: MathNode
  try {
    node = math.parse(source)
  } catch {
    throw new Error('Expression syntax is invalid.')
  }
  if (node.toString().length > 512) throw new Error('Expression is too complex.')
  return node as INode
}
export function evaluateInterval(expression: string, bounds: Interval): Interval {
  const node = parseExpression(expression)
  return evaluateNode(node, make(bounds.lower, bounds.upper))
}
export function isolateRoots(
  expression: string,
  bounds: Interval,
  tolerance: number,
  maxIntervals = 4096,
): RootIsolation {
  if (!(tolerance > 0) || !Number.isFinite(tolerance))
    throw new Error('Tolerance must be a positive finite number.')
  if (!Number.isInteger(maxIntervals) || maxIntervals < 1 || maxIntervals > 20000)
    throw new Error('Maximum intervals must be between 1 and 20,000.')
  const node = parseExpression(expression),
    start = make(bounds.lower, bounds.upper)
  if (start.lower >= start.upper) throw new Error('Enter finite bounds with lower less than upper.')
  const pending = [start],
    candidates: Interval[] = []
  let examined = 0
  while (pending.length && examined < maxIntervals) {
    const current = pending.pop()!
    examined++
    const range = evaluateNode(node, current)
    if (range.lower > 0 || range.upper < 0) continue
    if (current.upper - current.lower <= tolerance) {
      candidates.push(current)
      continue
    }
    const mid = current.lower / 2 + current.upper / 2
    if (mid === current.lower || mid === current.upper) {
      candidates.push(current)
      continue
    }
    pending.push(make(mid, current.upper), make(current.lower, mid))
  }
  candidates.sort((a, b) => a.lower - b.lower)
  const merged: Interval[] = []
  for (const candidate of candidates) {
    const previous = merged.at(-1)
    if (previous && candidate.lower <= previous.upper)
      previous.upper = Math.max(previous.upper, candidate.upper)
    else merged.push({ ...candidate })
  }
  return { intervals: merged, complete: pending.length === 0, examined }
}
