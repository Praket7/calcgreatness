import { all, create, type MathNode } from 'mathjs'

export type ComplexPoint = { re: number; im: number }
export type ComplexEvaluator = (z: ComplexPoint) => ComplexPoint | null

const math = create(all!, { number: 'number', predictable: false })
const allowedFunctions = new Set([
  'sin',
  'cos',
  'tan',
  'sinh',
  'cosh',
  'tanh',
  'sqrt',
  'cbrt',
  'exp',
  'log',
  'log10',
  'log2',
  'abs',
  'arg',
  're',
  'im',
  'conj',
  'complex',
  'pow',
])
const allowedConstants = new Set(['pi', 'e', 'i'])

export function compileComplexFunction(source: string): ComplexEvaluator {
  const expression = source.trim()
  if (!expression || expression.length > 180) throw new Error('Enter an expression from 1 to 180 characters.')
  let node: MathNode
  try {
    node = math.parse(expression)
  } catch {
    throw new Error('Check the expression syntax and parentheses.')
  }
  let nodes = 0
  node.traverse((part) => {
    if (++nodes > 80) throw new Error('Keep the expression under 80 syntax nodes.')
    if (part.type === 'AssignmentNode')
      throw new Error('Assignments are not supported. Use arithmetic operators +, −, ×, ÷, %, and powers.')
    if (part.type === 'SymbolNode') {
      const name = (part as unknown as { name: string }).name
      if (name !== 'z' && !allowedFunctions.has(name) && !allowedConstants.has(name))
        throw new Error(`Unknown symbol “${name}”. Use z and supported functions.`)
    }
    if (part.type === 'FunctionNode') {
      const fn = (part as unknown as { fn: { type: string; name: string } }).fn
      if (fn.type !== 'SymbolNode' || !allowedFunctions.has(fn.name))
        throw new Error('Use a supported one-variable complex function.')
    }
    if (part.type === 'OperatorNode') {
      const operator = (part as unknown as { op: string }).op
      if (!['+', '-', '*', '/', '^', '%'].includes(operator))
        throw new Error('Use arithmetic operators +, −, ×, ÷, %, and powers.')
    }
    if (
      !['ConstantNode', 'SymbolNode', 'OperatorNode', 'ParenthesisNode', 'FunctionNode'].includes(part.type)
    )
      throw new Error('This expression form is not supported.')
  })
  const compiled = node.compile()
  return (z) => {
    try {
      const value = compiled.evaluate({ z: math.complex(z.re, z.im) })
      const number = typeof value === 'number' ? math.complex(value, 0) : value
      if (
        !number ||
        typeof number.re !== 'number' ||
        typeof number.im !== 'number' ||
        !Number.isFinite(number.re) ||
        !Number.isFinite(number.im)
      )
        return null
      return { re: number.re, im: number.im }
    } catch {
      return null
    }
  }
}

export function domainColor(value: ComplexPoint | null): [number, number, number] {
  if (!value) return [18, 22, 35]
  const magnitude = Math.hypot(value.re, value.im)
  if (!Number.isFinite(magnitude)) return [18, 22, 35]
  const hue = (Math.atan2(value.im, value.re) / (2 * Math.PI) + 1) % 1
  const logMagnitude = Math.log10(Math.max(magnitude, 1e-12))
  const contour = Math.abs((logMagnitude * 2) % 1)
  const brightness = Math.max(
    0.24,
    Math.min(0.94, 0.66 + 0.2 * Math.tanh(logMagnitude * 0.55) - (contour < 0.08 ? 0.19 : 0)),
  )
  const saturation = 0.7
  const chroma = (1 - Math.abs(2 * brightness - 1)) * saturation
  const x = chroma * (1 - Math.abs(((hue * 6) % 2) - 1))
  const m = brightness - chroma / 2
  const sector = Math.floor(hue * 6) % 6
  const rgb =
    sector === 0
      ? [chroma, x, 0]
      : sector === 1
        ? [x, chroma, 0]
        : sector === 2
          ? [0, chroma, x]
          : sector === 3
            ? [0, x, chroma]
            : sector === 4
              ? [x, 0, chroma]
              : [chroma, 0, x]
  return rgb.map((channel) => Math.round((channel + m) * 255)) as [number, number, number]
}

export function complexLog(z: ComplexPoint): ComplexPoint {
  return { re: Math.log(Math.hypot(z.re, z.im)), im: Math.atan2(z.im, z.re) }
}
