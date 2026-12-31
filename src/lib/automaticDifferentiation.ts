import { parse, type MathNode } from 'mathjs'

export type ADNode = {
  id: number
  label: string
  operation: string
  value: number
  parents: number[]
  localPartials: number[]
  tangent: number
  adjoint: number
}

export type ADResult = {
  value: number
  forward: number
  reverse: number
  finiteDifference: number
  forwardError: number
  reverseError: number
  graph: ADNode[]
}

type Built = { id: number; value: number; tangent: number }
const finite = (value: number, what: string) => {
  if (!Number.isFinite(value)) throw new Error(`${what} is not finite at this point.`)
  return value
}

function evaluateSupported(node: MathNode, x: number): number {
  if (node.type === 'ConstantNode')
    return finite(Number((node as MathNode & { value: unknown }).value), 'Function value')
  if (node.type === 'SymbolNode') {
    const name = (node as MathNode & { name: string }).name
    if (name === 'x') return x
    if (name === 'pi') return Math.PI
    if (name === 'e') return Math.E
    throw new Error('Unsupported symbol')
  }
  if (node.type === 'ParenthesisNode')
    return evaluateSupported((node as MathNode & { content: MathNode }).content, x)
  if (node.type === 'OperatorNode') {
    const op = node as MathNode & { op: string; args: MathNode[] }
    const values = op.args.map((arg) => evaluateSupported(arg, x))
    if (values.length === 1 && op.op === '-') return -values[0]
    if (values.length === 1 && op.op === '+') return values[0]
    const [a, b] = values
    if (op.op === '+') return a + b
    if (op.op === '-') return a - b
    if (op.op === '*') return a * b
    if (op.op === '/') return a / b
    if (op.op === '^') return a ** b
    throw new Error('Unsupported operator')
  }
  if (node.type === 'FunctionNode') {
    const fn = node as MathNode & { name: string; args: MathNode[] }
    if (fn.args.length !== 1) throw new Error('Unsupported function arity')
    const value = evaluateSupported(fn.args[0], x)
    if (fn.name === 'sin') return Math.sin(value)
    if (fn.name === 'cos') return Math.cos(value)
    if (fn.name === 'tan') return Math.tan(value)
    if (fn.name === 'exp') return Math.exp(value)
    if (fn.name === 'log' || fn.name === 'ln') return Math.log(value)
    if (fn.name === 'sqrt') return Math.sqrt(value)
    if (fn.name === 'abs') return Math.abs(value)
    throw new Error('Unsupported function')
  }
  throw new Error('Unsupported expression element')
}

/** Evaluate a supported scalar expression and expose its shared computation DAG. */
export function differentiateExpression(source: string, x: number, step = 1e-5): ADResult {
  if (!Number.isFinite(x)) throw new Error('x must be a finite number.')
  if (!Number.isFinite(step) || step <= 0 || step > 1)
    throw new Error('Finite-difference step must be greater than 0 and at most 1.')
  if (!source.trim()) throw new Error('Enter a function of x.')
  let root: MathNode
  try {
    root = parse(source)
  } catch {
    throw new Error('Enter a valid expression.')
  }
  const graph: ADNode[] = []

  const add = (
    label: string,
    operation: string,
    value: number,
    tangent: number,
    parents: Built[] = [],
    partials: number[] = [],
  ): Built => {
    finite(value, 'Function value')
    finite(tangent, 'Forward derivative')
    const id = graph.length
    graph.push({
      id,
      label,
      operation,
      value,
      parents: parents.map((p) => p.id),
      localPartials: partials,
      tangent,
      adjoint: 0,
    })
    return { id, value, tangent }
  }
  const build = (node: MathNode): Built => {
    if (node.type === 'ConstantNode') {
      const value = Number((node as MathNode & { value: unknown }).value)
      if (!Number.isFinite(value)) throw new Error('Only finite numeric constants are supported.')
      return add(String(value), 'constant', value, 0)
    }
    if (node.type === 'SymbolNode') {
      const name = (node as MathNode & { name: string }).name
      if (name === 'x') return add('x', 'input', x, 1)
      if (name === 'pi' || name === 'e') {
        const value = name === 'pi' ? Math.PI : Math.E
        return add(name, 'constant', value, 0)
      }
      throw new Error(`Unsupported variable “${name}”. Use x, pi, or e.`)
    }
    if (node.type === 'ParenthesisNode') return build((node as MathNode & { content: MathNode }).content)
    if (node.type === 'OperatorNode') {
      const op = node as MathNode & { op: string; args: MathNode[]; fn?: unknown }
      if (op.args.length === 1 && (op.op === '-' || op.op === '+')) {
        const a = build(op.args[0])
        const sign = op.op === '-' ? -1 : 1
        return add(
          `${op.op}${graph[a.id].label}`,
          op.op === '-' ? 'negate' : 'positive',
          sign * a.value,
          sign * a.tangent,
          [a],
          [sign],
        )
      }
      if (op.args.length !== 2) throw new Error(`Unsupported operator “${op.op}”.`)
      const a = build(op.args[0])
      const b = build(op.args[1])
      let value: number, da: number, db: number
      if (op.op === '+') {
        value = a.value + b.value
        da = 1
        db = 1
      } else if (op.op === '-') {
        value = a.value - b.value
        da = 1
        db = -1
      } else if (op.op === '*') {
        value = a.value * b.value
        da = b.value
        db = a.value
      } else if (op.op === '/') {
        value = a.value / b.value
        da = 1 / b.value
        db = -a.value / (b.value * b.value)
      } else if (op.op === '^') {
        value = a.value ** b.value
        da = b.value === 0 ? 0 : b.value * a.value ** (b.value - 1)
        db = a.value > 0 ? value * Math.log(a.value) : b.tangent === 0 ? 0 : NaN
      } else throw new Error(`Unsupported operator “${op.op}”.`)
      return add(
        `(${graph[a.id].label} ${op.op} ${graph[b.id].label})`,
        op.op,
        value,
        da * a.tangent + db * b.tangent,
        [a, b],
        [da, db],
      )
    }
    if (node.type === 'FunctionNode') {
      const fn = node as MathNode & { name: string; args: MathNode[] }
      if (fn.args.length !== 1) throw new Error('Only single-input functions are supported.')
      const a = build(fn.args[0])
      const v = a.value
      let value: number, derivative: number
      switch (fn.name) {
        case 'sin':
          value = Math.sin(v)
          derivative = Math.cos(v)
          break
        case 'cos':
          value = Math.cos(v)
          derivative = -Math.sin(v)
          break
        case 'tan':
          value = Math.tan(v)
          derivative = 1 / Math.cos(v) ** 2
          break
        case 'exp':
          value = Math.exp(v)
          derivative = value
          break
        case 'log':
        case 'ln':
          value = Math.log(v)
          derivative = 1 / v
          break
        case 'sqrt':
          value = Math.sqrt(v)
          derivative = 1 / (2 * value)
          break
        case 'abs':
          value = Math.abs(v)
          derivative = v > 0 ? 1 : v < 0 ? -1 : NaN
          break
        default:
          throw new Error(`Unsupported function “${fn.name}”. Supported: sin, cos, tan, exp, log, sqrt, abs.`)
      }
      return add(
        `${fn.name}(${graph[a.id].label})`,
        fn.name,
        value,
        derivative * a.tangent,
        [a],
        [derivative],
      )
    }
    throw new Error(`Unsupported expression element: ${node.type}.`)
  }

  const output = build(root)
  graph[output.id].adjoint = 1
  for (let i = graph.length - 1; i >= 0; i--) {
    const current = graph[i]
    current.parents.forEach((parent, index) => {
      graph[parent].adjoint += current.adjoint * current.localPartials[index]
    })
  }
  const at = (value: number) => {
    try {
      return finite(evaluateSupported(root, value), 'Finite-difference sample')
    } catch {
      throw new Error(
        'The expression is undefined at a finite-difference sample. Reduce the step or choose another x value.',
      )
    }
  }
  const finiteDifference = (at(x + step) - at(x - step)) / (2 * step)
  finite(finiteDifference, 'Finite-difference estimate')
  const forward = graph[output.id].tangent
  const reverse = graph.filter((n) => n.operation === 'input').reduce((sum, node) => sum + node.adjoint, 0)
  return {
    value: output.value,
    forward,
    reverse,
    finiteDifference,
    forwardError: Math.abs(forward - finiteDifference),
    reverseError: Math.abs(reverse - finiteDifference),
    graph,
  }
}
