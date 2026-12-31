import { derivative, compileExpression, numeric, normalize } from './math'
import { all, create } from 'mathjs'

export interface SeriesTerm {
  order: number
  coefficient: number
}
export interface SeriesComparison {
  order: number
  approximation: number
  absoluteError: number
}
export interface SeriesResult {
  expression: string
  variable: 'x'
  center: number
  order: number
  terms: SeriesTerm[]
  polynomial: string
  comparisonPoint: number
  originalValue: number
  comparisons: SeriesComparison[]
  caveat: string
}

const supportedFunctions = new Set(['sin', 'cos', 'tan', 'exp', 'log', 'sqrt', 'sinh', 'cosh', 'tanh'])
const MAX_ORDER = 12

/** Taylor expansion from repeated symbolic differentiation, evaluated in JS numbers.
 * Supported syntax is arithmetic, powers, pi/e and sin/cos/tan, exp/log, sqrt,
 * sinh/cosh/tanh of the single variable x. Coefficients are numeric approximations.
 */
export function expandTaylor(
  source: string,
  center: number,
  order: number,
  comparisonPoint: number,
): SeriesResult {
  if (!Number.isFinite(center) || !Number.isFinite(comparisonPoint))
    throw new Error('Center and comparison point must be finite numbers.')
  if (!Number.isInteger(order) || order < 0 || order > MAX_ORDER)
    throw new Error(`Order must be a whole number from 0 to ${MAX_ORDER}.`)
  const expression = normalize(source)
  if (!expression || expression.length > 512) throw new Error('Enter a function of at most 512 characters.')
  let variableSeen = false
  try {
    // The shared compiler rejects unsafe and unsupported expression nodes.
    compileExpression(expression, [], ['x'])
    const math = create(all, { number: 'number' })
    const tree = math.parse(expression)
    tree.traverse((node) => {
      if (node.type === 'SymbolNode') {
        const name = (node as unknown as { name: string }).name
        if (name === 'x') variableSeen = true
        else if (!['pi', 'e', ...supportedFunctions].includes(name))
          throw new Error(`Symbol “${name}” is outside the supported series subset.`)
      }
      if (node.type === 'FunctionNode') {
        const call = node as unknown as { fn: { name?: string }; args: unknown[] }
        const name = call.fn.name ?? ''
        if (!supportedFunctions.has(name))
          throw new Error(`Function “${name || 'unknown'}” is outside the supported series subset.`)
      }
      if (node.type === 'OperatorNode') {
        const operator = node as unknown as { op: string }
        if (!['+', '-', '*', '/', '^'].includes(operator.op))
          throw new Error(`Operator “${operator.op}” is outside the supported series subset.`)
      }
    })
    if (!variableSeen) throw new Error('Use x as the expansion variable.')
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : 'Could not read this function.')
  }

  let current = expression
  const terms: SeriesTerm[] = []
  let factorial = 1
  for (let k = 0; k <= order; k++) {
    if (k > 1) factorial *= k
    const fn = compileExpression(current, [], ['x'])
    const value = numeric(fn({ x: center }))
    if (!Number.isFinite(value))
      throw new Error(
        `The ${k === 0 ? 'function' : `order ${k} derivative`} is not finite at the expansion center.`,
      )
    const coefficient = value / factorial
    terms.push({ order: k, coefficient: Object.is(coefficient, -0) ? 0 : coefficient })
    if (k < order) current = derivative(current, 'x')
  }
  const polynomial =
    terms
      .map(({ order: k, coefficient }) => {
        if (coefficient === 0) return ''
        const sign = coefficient < 0 ? ' − ' : ' + '
        const magnitude = Math.abs(coefficient)
        const factor = k === 0 ? '' : `(${center === 0 ? 'x' : `(x − (${center}))`})${k === 1 ? '' : `^${k}`}`
        return `${sign}${Number(magnitude.toPrecision(10))}${factor}`
      })
      .join('')
      .replace(/^ \+ /, '') || '0'

  const original = numeric(compileExpression(expression, [], ['x'])({ x: comparisonPoint }))
  if (!Number.isFinite(original)) throw new Error('The function is not finite at the comparison point.')
  let sum = 0
  const comparisons = terms.map((term) => {
    sum += term.coefficient * (comparisonPoint - center) ** term.order
    return { order: term.order, approximation: sum, absoluteError: Math.abs(original - sum) }
  })
  return {
    expression,
    variable: 'x',
    center,
    order,
    terms,
    polynomial,
    comparisonPoint,
    originalValue: original,
    comparisons,
    caveat:
      'This is a finite Taylor polynomial. The error table compares values at one point; it does not prove convergence or bound the remainder.',
  }
}
