import { all, create, type MathNode } from 'mathjs'

const math = create(all!, { number: 'number', predictable: false })
type Polynomial = Map<string, { powers: Map<string, number>; coefficient: number }>
const MAX_NODES = 180
const MAX_TERMS = 256
const MAX_DEGREE = 12

function monomialKey(powers: Map<string, number>): string {
  return [...powers]
    .filter(([, power]) => power > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, power]) => `${name}^${power}`)
    .join('*')
}
function polynomialTerm(powers: Map<string, number>, coefficient: number): Polynomial {
  return coefficient === 0 ? new Map() : new Map([[monomialKey(powers), { powers, coefficient }]])
}
function checked(value: number): number {
  if (!Number.isFinite(value)) throw new Error('Simplification exceeded finite numeric precision.')
  return Object.is(value, -0) ? 0 : value
}
function combine(left: Polynomial, right: Polynomial, sign = 1): Polynomial {
  const out = new Map(left)
  for (const [key, term] of right) {
    const coefficient = checked((out.get(key)?.coefficient ?? 0) + sign * term.coefficient)
    if (coefficient === 0) out.delete(key)
    else out.set(key, { powers: term.powers, coefficient })
  }
  if (out.size > MAX_TERMS) throw new Error(`Simplification is limited to ${MAX_TERMS} terms.`)
  return out
}
function multiply(left: Polynomial, right: Polynomial): Polynomial {
  const out: Polynomial = new Map()
  for (const a of left.values())
    for (const b of right.values()) {
      const powers = new Map(a.powers)
      for (const [name, power] of b.powers) powers.set(name, (powers.get(name) ?? 0) + power)
      const degree = [...powers.values()].reduce((sum, power) => sum + power, 0)
      if (degree > MAX_DEGREE) throw new Error(`Simplification is limited to total degree ${MAX_DEGREE}.`)
      const key = monomialKey(powers)
      const coefficient = checked((out.get(key)?.coefficient ?? 0) + a.coefficient * b.coefficient)
      if (coefficient === 0) out.delete(key)
      else out.set(key, { powers, coefficient })
      if (out.size > MAX_TERMS) throw new Error(`Simplification is limited to ${MAX_TERMS} terms.`)
    }
  return out
}
function power(base: Polynomial, exponent: number): Polynomial {
  let out: Polynomial = polynomialTerm(new Map(), 1)
  for (let i = 0; i < exponent; i++) out = multiply(out, base)
  return out
}
function visit(node: MathNode): Polynomial {
  if (node.type === 'ConstantNode')
    return polynomialTerm(new Map(), checked(Number((node as unknown as { value: number }).value)))
  if (node.type === 'SymbolNode') {
    const name = (node as unknown as { name: string }).name
    if (
      !/^[A-Za-z][A-Za-z0-9_]*$/.test(name) ||
      ['pi', 'e', 'i', 'Infinity', 'NaN', 'true', 'false'].includes(name)
    )
      throw new Error('Use ordinary variable names and numeric coefficients only.')
    return polynomialTerm(new Map([[name, 1]]), 1)
  }
  if (node.type === 'ParenthesisNode') return visit((node as unknown as { content: MathNode }).content)
  if (node.type !== 'OperatorNode')
    throw new Error(
      'Use polynomial expressions with numbers, variables, +, −, ×, and nonnegative integer powers.',
    )
  const { op, args } = node as unknown as { op: string; args: MathNode[] }
  if (op === 'unary+') return visit(args[0])
  if (op === 'unary-')
    return new Map(
      [...visit(args[0])].map(([key, term]) => [key, { ...term, coefficient: -term.coefficient }]),
    )
  if (op === '+' || op === '-') return combine(visit(args[0]), visit(args[1]), op === '+' ? 1 : -1)
  if (op === '*') return multiply(visit(args[0]), visit(args[1]))
  if (op === '^') {
    const exponentNode = args[1]
    if (exponentNode.type !== 'ConstantNode') throw new Error('Powers must be numeric integers from 0 to 8.')
    const exponent = Number((exponentNode as unknown as { value: number }).value)
    if (!Number.isInteger(exponent) || exponent < 0 || exponent > 8)
      throw new Error('Powers must be numeric integers from 0 to 8.')
    return power(visit(args[0]), exponent)
  }
  throw new Error('Division, functions, and this operator are outside the supported polynomial subset.')
}
function format(polynomial: Polynomial): string {
  if (polynomial.size === 0) return '0'
  const terms = [...polynomial.values()].sort((a, b) => {
    const degree = (term: typeof a) => [...term.powers.values()].reduce((sum, n) => sum + n, 0)
    return degree(b) - degree(a) || monomialKey(a.powers).localeCompare(monomialKey(b.powers))
  })
  return terms
    .map((term, index) => {
      const variables = [...term.powers]
        .filter(([, n]) => n > 0)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, n]) => (n === 1 ? name : `${name}^${n}`))
        .join('*')
      const magnitude = Math.abs(term.coefficient)
      const body = variables
        ? magnitude === 1
          ? variables
          : `${String(magnitude)}*${variables}`
        : String(magnitude)
      return index === 0
        ? `${term.coefficient < 0 ? '-' : ''}${body}`
        : `${term.coefficient < 0 ? ' - ' : ' + '}${body}`
    })
    .join('')
}

/** Simplifies polynomial expressions over numeric coefficients and ordinary variables. */
export function simplifyPolynomial(source: string): string {
  const input = source.trim().replace(/−/g, '-').replace(/×|·/g, '*').replace(/\*\*/g, '^')
  if (!input || input.length > 512) throw new Error('Enter an expression of at most 512 characters.')
  let tree: MathNode
  try {
    tree = math.parse(input)
  } catch {
    throw new Error('Enter a valid polynomial expression.')
  }
  let count = 0
  tree.traverse(() => {
    if (++count > MAX_NODES) throw new Error(`Expressions are limited to ${MAX_NODES} nodes.`)
  })
  return format(visit(tree))
}
