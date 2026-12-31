import { parse, type MathNode } from 'mathjs'

export interface LaplaceTerm {
  coefficient: number
  power: number
  shift: number
}
export interface LaplaceResult {
  expression: string
  terms: LaplaceTerm[]
}

function op(node: MathNode): { operator: string; args: MathNode[] } | null {
  if (node.type !== 'OperatorNode') return null
  const value = node as MathNode & { op: string; args: MathNode[] }
  return { operator: value.op, args: value.args }
}
function constant(node: MathNode): number | null {
  try {
    if (node.type === 'ConstantNode') {
      const value = Number((node as MathNode & { value: number | string }).value)
      return Number.isFinite(value) ? value : null
    }
    if (node.type === 'OperatorNode' || node.type === 'ParenthesisNode') {
      const value = node.evaluate()
      return typeof value === 'number' && Number.isFinite(value) ? value : null
    }
  } catch {
    return null
  }
  return null
}
function affine(node: MathNode, variable: string): number | null {
  if (node.type === 'SymbolNode') return (node as MathNode & { name: string }).name === variable ? 1 : null
  const value = constant(node)
  if (value !== null) return value === 0 ? 0 : null
  const parsed = op(node)
  if (!parsed) return null
  const [left, right] = parsed.args
  if (parsed.operator === '+' || parsed.operator === '-') {
    const a = affine(left, variable),
      b = affine(right, variable)
    return a !== null && b !== null ? a + (parsed.operator === '+' ? b : -b) : null
  }
  if (parsed.operator === '*') {
    const a = constant(left),
      b = constant(right)
    if (a !== null) {
      const inner = affine(right, variable)
      return inner === null ? null : a * inner
    }
    if (b !== null) {
      const inner = affine(left, variable)
      return inner === null ? null : b * inner
    }
  }
  if (parsed.operator === 'unaryMinus') {
    const inner = affine(left, variable)
    return inner === null ? null : -inner
  }
  return null
}
function terms(node: MathNode): LaplaceTerm[] | null {
  if (node.type === 'ParenthesisNode') return terms((node as MathNode & { content: MathNode }).content)
  const value = constant(node)
  if (value !== null) return [{ coefficient: value, power: 0, shift: 0 }]
  if (node.type === 'SymbolNode') {
    return (node as MathNode & { name: string }).name === 't'
      ? [{ coefficient: 1, power: 1, shift: 0 }]
      : null
  }
  if (node.type === 'FunctionNode') {
    const fn = node as MathNode & { name?: string; fn?: MathNode; args: MathNode[] }
    const name = fn.name ?? (fn.fn?.type === 'SymbolNode' ? (fn.fn as MathNode & { name: string }).name : '')
    if (name !== 'exp' || fn.args.length !== 1) return null
    const shift = affine(fn.args[0], 't')
    return shift === null ? null : [{ coefficient: 1, power: 0, shift }]
  }
  const parsed = op(node)
  if (!parsed) return null
  const [left, right] = parsed.args
  if (parsed.operator === '+' || parsed.operator === '-') {
    const a = terms(left),
      b = terms(right)
    return a && b
      ? [
          ...a,
          ...b.map((term) => ({
            ...term,
            coefficient: term.coefficient * (parsed.operator === '+' ? 1 : -1),
          })),
        ]
      : null
  }
  if (parsed.operator === '-' && parsed.args.length === 1) {
    const inner = terms(left)
    return inner?.map((term) => ({ ...term, coefficient: -term.coefficient })) ?? null
  }
  if (parsed.operator === '^') {
    const exponent = constant(right)
    if (
      exponent === null ||
      !Number.isInteger(exponent) ||
      exponent < 0 ||
      exponent > 20 ||
      left.type !== 'SymbolNode' ||
      (left as MathNode & { name: string }).name !== 't'
    )
      return null
    return [{ coefficient: 1, power: exponent, shift: 0 }]
  }
  if (parsed.operator === '*') {
    const a = terms(left),
      b = terms(right)
    if (!a || !b || a.length * b.length > 100) return null
    const result: LaplaceTerm[] = []
    for (const x of a)
      for (const y of b) {
        if (x.power && y.power && x.power + y.power > 20) return null
        result.push({
          coefficient: x.coefficient * y.coefficient,
          power: x.power + y.power,
          shift: x.shift + y.shift,
        })
      }
    return result
  }
  if (parsed.operator === '/') {
    const numerator = terms(left),
      denominator = constant(right)
    return numerator && denominator !== null && denominator !== 0
      ? numerator.map((term) => ({ ...term, coefficient: term.coefficient / denominator }))
      : null
  }
  return null
}

function factorial(value: number): number {
  let result = 1
  for (let i = 2; i <= value; i++) result *= i
  return result
}
function format(value: number): string {
  return Number(value.toPrecision(10)).toString()
}
function combine(values: LaplaceTerm[]): LaplaceTerm[] {
  const combined = new Map<string, LaplaceTerm>()
  for (const term of values) {
    const key = `${term.power}:${term.shift}`
    const previous = combined.get(key)
    combined.set(key, { ...term, coefficient: (previous?.coefficient ?? 0) + term.coefficient })
  }
  return [...combined.values()].filter((term) => Math.abs(term.coefficient) > 1e-12)
}
export function laplaceTransform(expression: string): LaplaceResult {
  if (!expression.trim()) throw new Error('Enter a function of t.')
  const parsed = terms(parse(expression))
  if (!parsed || parsed.some((term) => !Number.isFinite(term.coefficient) || !Number.isFinite(term.shift)))
    throw new Error(
      'Supported inputs are finite sums of c·t^n·exp(a·t), with numeric c and a and integer n from 0 to 20.',
    )
  const merged = combine(parsed)
  return {
    terms: merged,
    expression: merged.length
      ? merged
          .map(
            (term) =>
              `${format(term.coefficient)}·${term.power ? `t^${term.power}·` : ''}e^(${format(term.shift)}t) → ${format(term.coefficient * factorial(term.power))}/(s − (${format(term.shift)}))^${term.power + 1}`,
          )
          .join('; ')
      : '0 → 0',
  }
}

export function inverseLaplaceTransform(expression: string): LaplaceResult {
  if (!expression.trim()) throw new Error('Enter an expression in s.')
  const parsed = inverseTerms(parse(expression))
  if (!parsed)
    throw new Error(
      'Supported inverse inputs are finite sums of c/(s − a)^m, with numeric c and a and integer m from 1 to 21.',
    )
  const merged = combine(parsed)
  return {
    terms: merged,
    expression: merged.length
      ? merged
          .map(
            (term) =>
              `${format(term.coefficient)}/(s − (${format(term.shift)}))^${term.power + 1} → ${format(term.coefficient / factorial(term.power))}${term.power ? `·t^${term.power}` : ''}${term.shift ? `·e^(${format(term.shift)}t)` : ''}`,
          )
          .join('; ')
      : '0 → 0',
  }
}
function inverseTerms(node: MathNode): LaplaceTerm[] | null {
  const value = constant(node)
  if (value !== null) return value === 0 ? [] : null
  const parsed = op(node)
  if (!parsed) return null
  const [left, right] = parsed.args
  if (parsed.operator === '+' || parsed.operator === '-') {
    const a = inverseTerms(left),
      b = inverseTerms(right)
    return a && b
      ? [
          ...a,
          ...b.map((term) => ({
            ...term,
            coefficient: term.coefficient * (parsed.operator === '+' ? 1 : -1),
          })),
        ]
      : null
  }
  if (parsed.operator === '-' && parsed.args.length === 1) {
    const inner = inverseTerms(left)
    return inner?.map((term) => ({ ...term, coefficient: -term.coefficient })) ?? null
  }
  if (parsed.operator === '*') {
    const a = inverseTerms(left),
      b = inverseTerms(right),
      ca = constant(left),
      cb = constant(right)
    if (a && cb !== null) return a.map((term) => ({ ...term, coefficient: term.coefficient * cb }))
    if (b && ca !== null) return b.map((term) => ({ ...term, coefficient: term.coefficient * ca }))
    return null
  }
  if (parsed.operator !== '/') return null
  const coefficient = constant(left)
  if (coefficient === null) return null
  let base = right,
    power = 1
  const denominatorPower = op(right)
  if (denominatorPower?.operator === '^') {
    const exponent = constant(denominatorPower.args[1])
    if (exponent === null || !Number.isInteger(exponent) || exponent < 1 || exponent > 21) return null
    base = denominatorPower.args[0]
    power = exponent
  }
  const inner = base.type === 'ParenthesisNode' ? (base as MathNode & { content: MathNode }).content : base
  const difference = op(inner)
  if (!difference || !['-', '+'].includes(difference.operator)) return null
  const symbolLeft =
    difference.args[0].type === 'SymbolNode' &&
    (difference.args[0] as MathNode & { name: string }).name === 's'
  const symbolRight =
    difference.args[1].type === 'SymbolNode' &&
    (difference.args[1] as MathNode & { name: string }).name === 's'
  const numberLeft = constant(difference.args[0]),
    numberRight = constant(difference.args[1])
  if (symbolLeft && numberRight !== null)
    return [
      { coefficient, power: power - 1, shift: difference.operator === '-' ? numberRight : -numberRight },
    ]
  if (difference.operator === '+' && symbolRight && numberLeft !== null)
    return [{ coefficient, power: power - 1, shift: -numberLeft }]
  return null
}
