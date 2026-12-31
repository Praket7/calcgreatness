import { all, create, type MathNode } from 'mathjs'

const math = create(all!, { number: 'number', predictable: false })
const units = new Set([
  'm',
  'km',
  'cm',
  'mm',
  'um',
  'nm',
  'mile',
  'mi',
  'yard',
  'yd',
  'foot',
  'ft',
  'inch',
  'in',
  's',
  'ms',
  'minute',
  'h',
  'hr',
  'day',
  'kg',
  'g',
  'mg',
  'lb',
  'oz',
  'tonne',
  'A',
  'mA',
  'K',
  'degC',
  'degF',
  'mol',
  'mmol',
  'L',
  'mL',
  'gal',
  'N',
  'kN',
  'J',
  'kJ',
  'cal',
  'W',
  'kW',
  'Pa',
  'kPa',
  'bar',
  'atm',
  'Hz',
  'kHz',
  'MHz',
  'rad',
  'deg',
  'b',
  'B',
  'km/h',
  'm/s',
])
const constants = new Set(['pi', 'e'])
const functions = new Set([
  'to',
  'sqrt',
  'abs',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'log',
  'log10',
  'exp',
  'min',
  'max',
])
const operators = new Set(['+', '-', '*', '/', '^', '%', 'to'])
const allowedNodes = new Set([
  'ConstantNode',
  'SymbolNode',
  'OperatorNode',
  'ParenthesisNode',
  'FunctionNode',
])

export interface UnitCalculation {
  value: number | null
  unit: string | null
  dimension: string
  formatted: string
}

function normalizeUnits(source: string): string {
  return source.replace(/\bmin\b(?!\s*\()/g, 'minute')
}

function validateExpression(source: string): MathNode {
  source = normalizeUnits(source)
  if (!source.trim() || source.length > 512) throw new Error('Enter an expression of at most 512 characters.')
  let root: MathNode
  try {
    root = math.parse(source)
  } catch {
    throw new Error('Check the expression syntax and unit names.')
  }
  let count = 0
  root.traverse((node) => {
    if (++count > 180 || !allowedNodes.has(node.type))
      throw new Error('This expression contains an unsupported operation.')
    if (node.type === 'OperatorNode') {
      const op = (node as unknown as { op: string }).op
      if (!operators.has(op)) throw new Error(`The operator “${op}” is not supported here.`)
    }
    if (node.type === 'SymbolNode') {
      const name = (node as unknown as { name: string }).name
      if (!units.has(name) && !constants.has(name) && !functions.has(name))
        throw new Error(`Unknown unit or symbol “${name}”.`)
    }
    if (node.type === 'FunctionNode') {
      const fn = (node as unknown as { fn: { type: string; name: string } }).fn
      if (fn.type !== 'SymbolNode' || !functions.has(fn.name))
        throw new Error('That function is not supported in unit calculations.')
    }
  })
  return root
}

function describeDimension(vector: number[]): string {
  const signature = vector.map((value) => Number(value.toFixed(8))).join(',')
  const known: Record<string, string> = {
    '0,1,0,0,0,0,0,0,0': 'Length',
    '1,0,0,0,0,0,0,0,0': 'Mass',
    '0,0,1,0,0,0,0,0,0': 'Time',
    '0,0,0,0,1,0,0,0,0': 'Temperature',
    '0,1,-1,0,0,0,0,0,0': 'Velocity',
    '0,1,-2,0,0,0,0,0,0': 'Acceleration',
    '0,2,0,0,0,0,0,0,0': 'Area',
    '0,3,0,0,0,0,0,0,0': 'Volume',
    '1,1,-2,0,0,0,0,0,0': 'Force',
    '1,2,-2,0,0,0,0,0,0': 'Energy',
    '1,2,-3,0,0,0,0,0,0': 'Power',
    '1,-1,-2,0,0,0,0,0,0': 'Pressure',
    '0,0,-1,0,0,0,0,0,0': 'Frequency',
    '0,0,0,1,0,0,0,0,0': 'Electric current',
    '0,0,0,0,0,0,1,0,0': 'Amount of substance',
  }
  return (
    known[signature] ??
    (vector
      .map((power, index) =>
        power
          ? `${['mass', 'length', 'time', 'electric current', 'temperature', 'luminous intensity', 'amount of substance', 'angle', 'other'][index]}${power === 1 ? '' : `^${power}`}`
          : '',
      )
      .filter(Boolean)
      .join(' · ') ||
      'Dimensionless')
  )
}

function describe(value: unknown): UnitCalculation {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('The result is not finite.')
    return { value, unit: null, dimension: 'Dimensionless', formatted: String(Number(value.toPrecision(12))) }
  }
  if (typeof value === 'object' && value !== null && 'isUnit' in value && value.isUnit === true) {
    const unit = value as unknown as { formatUnits: () => string; value: number; dimensions: number[] }
    const label = unit.formatUnits() || 'Dimensionless'
    return {
      value: unit.value,
      unit: label,
      dimension: describeDimension(unit.dimensions),
      formatted: math.format(value as Parameters<typeof math.format>[0], { precision: 12 }),
    }
  }
  throw new Error('The result must be a number or a physical quantity.')
}

export function calculateWithUnits(expression: string, targetUnit = ''): UnitCalculation {
  const root = validateExpression(expression)
  let value: unknown
  try {
    value = root.compile().evaluate()
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (/units do not match|Unit mismatch|Cannot convert/i.test(message))
      throw new Error('These units are incompatible for this operation.')
    throw new Error(message || 'Could not calculate this expression.')
  }
  if (targetUnit.trim()) {
    const target = normalizeUnits(targetUnit.trim())
    if (!units.has(target)) throw new Error(`Unknown target unit “${targetUnit.trim()}”.`)
    if (typeof value !== 'object' || value === null || !('isUnit' in value) || value.isUnit !== true)
      throw new Error('Add a unit to the expression before converting it.')
    try {
      value = (value as unknown as { to: (unit: string) => unknown }).to(target)
    } catch {
      throw new Error('The target unit is incompatible with the expression.')
    }
  }
  return describe(value)
}

export const COMMON_UNITS = [
  'm',
  'cm',
  'km',
  'ft',
  'inch',
  's',
  'min',
  'h',
  'kg',
  'g',
  'L',
  'mL',
  'degC',
  'degF',
  'K',
  'N',
  'J',
  'W',
  'Pa',
  'Hz',
] as const
