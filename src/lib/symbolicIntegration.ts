import { parse, type MathNode } from 'mathjs'
import { compileExpression, derivative, normalize } from './math'

export type SymbolicIntegral = {
  source: string
  antiderivative: string
  derivative: string
  assumptions: string[]
}

const children = (node: MathNode): MathNode[] => {
  const value = node as unknown as { args?: MathNode[]; content?: MathNode }
  return value.args ?? (value.content ? [value.content] : [])
}
const op = (node: MathNode) => node as unknown as { op: string; args: MathNode[]; isUnary: boolean }
const call = (node: MathNode) => node as unknown as { fn: { name?: string; type: string }; args: MathNode[] }
const symbol = (node: MathNode) => (node as unknown as { name: string }).name
const constant = (node: MathNode) => (node as unknown as { value: unknown }).value
const hasX = (node: MathNode): boolean =>
  (node.type === 'SymbolNode' && symbol(node) === 'x') || children(node).some(hasX)
const add = (a: string, b: string) => `(${a}) + (${b})`
const mul = (a: string, b: string) => `(${a}) * (${b})`

function linear(node: MathNode): { slope: string; offset: string } | null {
  if (!hasX(node)) return { slope: '0', offset: node.toString() }
  if (node.type === 'SymbolNode' && symbol(node) === 'x') return { slope: '1', offset: '0' }
  if (node.type === 'ParenthesisNode') return linear(children(node)[0])
  if (node.type !== 'OperatorNode') return null
  const value = op(node)
  if ((value.op === '+' || value.op === '-') && value.args.length === 1) {
    const inner = linear(value.args[0])
    if (!inner) return null
    return {
      slope: value.op === '-' ? `-(${inner.slope})` : inner.slope,
      offset: value.op === '-' ? `-(${inner.offset})` : inner.offset,
    }
  }
  if ((value.op === '+' || value.op === '-') && value.args.length === 2) {
    const a = linear(value.args[0]),
      b = linear(value.args[1])
    if (!a || !b) return null
    return {
      slope: value.op === '+' ? add(a.slope, b.slope) : `(${a.slope}) - (${b.slope})`,
      offset: value.op === '+' ? add(a.offset, b.offset) : `(${a.offset}) - (${b.offset})`,
    }
  }
  if (value.op === '*' && value.args.length === 2) {
    const [a, b] = value.args,
      la = linear(a),
      lb = linear(b)
    if (!la || !lb || (hasX(a) && hasX(b))) return null
    return hasX(a)
      ? { slope: mul(la.slope, b.toString()), offset: mul(la.offset, b.toString()) }
      : { slope: mul(lb.slope, a.toString()), offset: mul(lb.offset, a.toString()) }
  }
  if (value.op === '/' && value.args.length === 2 && !hasX(value.args[1])) {
    const inner = linear(value.args[0])
    if (!inner) return null
    return {
      slope: `(${inner.slope}) / (${value.args[1].toString()})`,
      offset: `(${inner.offset}) / (${value.args[1].toString()})`,
    }
  }
  return null
}

function integrateNode(node: MathNode, assumptions: Set<string>): string {
  if (!hasX(node)) return mul(node.toString(), 'x')
  if (node.type === 'ParenthesisNode') return integrateNode(children(node)[0], assumptions)
  if (node.type === 'SymbolNode' && symbol(node) === 'x') return 'x^2 / 2'
  if (node.type === 'OperatorNode') {
    const value = op(node)
    if (value.op === '+' || value.op === '-') {
      if (value.args.length === 1)
        return value.op === '+'
          ? integrateNode(value.args[0], assumptions)
          : `-(${integrateNode(value.args[0], assumptions)})`
      return `(${integrateNode(value.args[0], assumptions)}) ${value.op} (${integrateNode(value.args[1], assumptions)})`
    }
    if (value.op === '*' && value.args.length === 2) {
      const [a, b] = value.args
      if (!hasX(a)) return mul(a.toString(), integrateNode(b, assumptions))
      if (!hasX(b)) return mul(b.toString(), integrateNode(a, assumptions))
      throw new Error(
        'Products of two x-dependent expressions are outside this integration subset. Expand simple polynomials first.',
      )
    }
    if (value.op === '/' && value.args.length === 2) {
      const [numerator, denominator] = value.args
      if (!hasX(denominator))
        return `(${integrateNode(numerator, assumptions)}) / (${denominator.toString()})`
      if (!hasX(numerator)) {
        const inner = linear(denominator)
        if (inner) {
          assumptions.add(`${denominator.toString()} ≠ 0`)
          return `${numerator.toString()} * log(abs(${denominator.toString()})) / (${inner.slope})`
        }
      }
    }
    if (value.op === '^' && value.args.length === 2) {
      const base = linear(value.args[0]),
        powerNode = value.args[1]
      if (
        base &&
        hasX(value.args[0]) &&
        powerNode.type === 'ConstantNode' &&
        typeof constant(powerNode) === 'number'
      ) {
        const power = constant(powerNode) as number
        if (!Number.isInteger(power) || power < -12 || power > 24)
          throw new Error('Powers must be integers from −12 to 24 in this workspace.')
        if (power === -1) {
          assumptions.add(`${value.args[0].toString()} ≠ 0`)
          return `log(abs(${value.args[0].toString()})) / (${base.slope})`
        }
        if (power < 0) assumptions.add(`${value.args[0].toString()} ≠ 0`)
        return `(${value.args[0].toString()})^${power + 1} / ((${base.slope}) * ${power + 1})`
      }
    }
    throw new Error('This operator form is outside the supported integration subset.')
  }
  if (node.type === 'FunctionNode') {
    const value = call(node),
      arg = value.args[0],
      name = value.fn.name
    if (value.args.length !== 1 || !arg || !name || !['sin', 'cos', 'exp'].includes(name))
      throw new Error('Supported functions are sin(u), cos(u), and exp(u), where u is linear in x.')
    const inner = linear(arg)
    if (!inner || !hasX(arg))
      throw new Error('Function inputs must be linear expressions in x, such as 3*x + 2.')
    if (name === 'sin') return `-cos(${arg.toString()}) / (${inner.slope})`
    if (name === 'cos') return `sin(${arg.toString()}) / (${inner.slope})`
    return `exp(${arg.toString()}) / (${inner.slope})`
  }
  throw new Error('This expression form is outside the supported integration subset.')
}

export function integrateSymbolically(input: string): SymbolicIntegral {
  const source = normalize(input)
  if (!source || source.length > 512) throw new Error('Enter an expression of at most 512 characters.')
  compileExpression(source, [], ['x'])
  let node: MathNode
  try {
    node = parse(source)
  } catch {
    throw new Error('Enter a valid expression in x.')
  }
  let hasVariable = false
  node.traverse((part) => {
    if (part.type === 'SymbolNode' && symbol(part) === 'x') hasVariable = true
  })
  if (!hasVariable) throw new Error('Use x as the integration variable.')
  const assumptions = new Set<string>()
  const antiderivative = integrateNode(node, assumptions)
  let derived: string
  try {
    const rewriteLogAbs = (node: MathNode): MathNode => {
      const mapped = node.map((child) => rewriteLogAbs(child)) as MathNode
      const part = mapped
      if (part.type !== 'FunctionNode') return part
      const value = call(part)
      if (value.fn.name === 'log' && value.args[0]?.type === 'FunctionNode') {
        const innerCall = call(value.args[0])
        if (innerCall.fn.name === 'abs' && innerCall.args.length === 1)
          return parse(`log(${innerCall.args[0].toString()})`)
      }
      return part
    }
    const verificationNode = rewriteLogAbs(parse(antiderivative))
    derived = derivative(verificationNode.toString(), 'x')
  } catch (error) {
    throw new Error(
      `Could not verify the generated antiderivative symbolically${error instanceof Error ? `: ${error.message}` : '.'}`,
    )
  }
  const original = compileExpression(source, [], ['x'])
  const differentiated = compileExpression(derived, [], ['x'])
  const samples = [-1.7, -0.63, 0.41, 1.29, 2.3]
  let checked = false
  for (const x of samples) {
    let expected: number, actual: number
    try {
      expected = Number(original({ x }))
      actual = Number(differentiated({ x }))
    } catch {
      continue
    }
    if (!Number.isFinite(expected) || !Number.isFinite(actual)) continue
    checked = true
    if (Math.abs(expected - actual) > 1e-8 * Math.max(1, Math.abs(expected), Math.abs(actual)))
      throw new Error('The symbolic derivative check failed for this result.')
  }
  if (!checked)
    throw new Error(
      'The derivative check is inconclusive on the sample points; check domain assumptions or choose a different expression.',
    )
  return { source, antiderivative, derivative: derived, assumptions: [...assumptions] }
}
