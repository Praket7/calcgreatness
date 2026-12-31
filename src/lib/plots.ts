import {
  angleScope,
  normalize,
  compileExpression,
  formatValue,
  isConstantName,
  isFunctionName,
  numeric,
  splitTopLevel,
  type Evaluator,
  type Scope,
} from './math'
import type { Row, GraphSettings } from './types'

type Fn = (x: number) => number
export type Plot =
  | { kind: 'explicit'; row: Row; fn: Fn; valid: (x: number, y: number) => boolean }
  | { kind: 'vertical'; row: Row; x: number }
  | {
      kind: 'implicit'
      row: Row
      fn: (x: number, y: number) => number
      relation: '=' | '!=' | '<' | '>' | '<=' | '>='
    }
  | {
      kind: 'parametric'
      row: Row
      fn: (t: number) => [number, number]
      min: number
      max: number
      parameter: number
    }
  | { kind: 'points'; row: Row; points: [number, number][] }
export interface CompiledRow {
  row: Row
  result?: string
  error?: string
  slider?: { name: string; value: number }
  parametric?: boolean
  definition?: boolean
}
export interface PlotProgram {
  plots: Plot[]
  rows: CompiledRow[]
  scope: Scope
  names: string[]
}

function safeNumber(fn: () => unknown): number {
  try {
    return numeric(fn())
  } catch {
    return NaN
  }
}
function relation(
  source: string,
): { left: string; right: string; op: '=' | '!=' | '<' | '>' | '<=' | '>=' } | null {
  let depth = 0
  for (let i = 0; i < source.length; i++) {
    const c = source[i]
    if ('([{'.includes(c)) depth++
    if (')]}'.includes(c)) depth--
    if (depth === 0 && '=<>!'.includes(c)) {
      if (c === '!' && source[i + 1] !== '=') continue
      const op =
        c === '!'
          ? '!='
          : (((c === '<' || c === '>') && source[i + 1] === '=' ? c + '=' : c) as
              '=' | '<' | '>' | '<=' | '>=')
      return { left: source.slice(0, i).trim(), right: source.slice(i + op.length).trim(), op }
    }
  }
  return null
}
function separateRestriction(source: string): [string, string | undefined] {
  const match = source.match(/^(.*?)\{([^{}]+)\}\s*$/)
  return match ? [match[1].trim(), match[2].trim()] : [source, undefined]
}
function restrictionTest(
  source: string | undefined,
  scope: Scope,
  names: string[],
  availableNames: string[],
): (x: number, y: number) => boolean {
  if (!source) return () => true
  // Chained bounds such as -2<x<3 are evaluated as adjacent comparisons.
  const tokens = source.split(/(<=|>=|<|>)/).map((s) => s.trim())
  if (tokens.length < 3 || tokens.length % 2 === 0) throw new Error('Use a comparison in the restriction.')
  const values: Evaluator[] = []
  for (let i = 0; i < tokens.length; i += 2) values.push(compileExpression(tokens[i], names, availableNames))
  return (x, y) => {
    const s = { ...scope, x, y }
    for (let i = 0; i < values.length - 1; i++) {
      const a = safeNumber(() => values[i](s)),
        b = safeNumber(() => values[i + 1](s))
      const op = tokens[i * 2 + 1]
      if (!(op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : a >= b)) return false
    }
    return true
  }
}
export function compileRows(rows: Row[], settings: GraphSettings): PlotProgram {
  const scope: Scope = { ...angleScope(settings.degrees), theta: 0 }
  const names: string[] = [],
    plots: Plot[] = [],
    results: CompiledRow[] = []
  const compile = (source: string, localNames: string[] = []) =>
    compileExpression(source, names, [...Object.keys(scope), 'x', 'y', 't', 'r', ...localNames])
  for (const row of rows) {
    const item: CompiledRow = { row }
    results.push(item)
    if (row.kind === 'table') {
      if (row.visible)
        plots.push({
          kind: 'points',
          row,
          points: (row.points ?? [])
            .filter((p) => p.x.trim() !== '' && p.y.trim() !== '')
            .map((p) => [Number(p.x), Number(p.y)] as [number, number])
            .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])),
        })
      continue
    }
    if (row.kind !== 'expression' || !row.expr.trim()) continue
    try {
      const [source, restriction] = separateRestriction(normalize(row.expr))
      const unsupported = source.match(/==|&&|\|\|/)
      if (unsupported)
        throw new Error(
          `The operator “${unsupported[0]}” is not supported at character ${source.indexOf(unsupported[0]) + 1}. Use a single =, <, or > sign for equations, or +, −, ×, ÷, or ^ for calculations.`,
        )
      const def = source.match(/^([A-Za-z][A-Za-z0-9_]*)\s*\(\s*([a-zA-Z])\s*\)\s*=\s*(.+)$/)
      if (def && !['x', 'y', 'r', 'theta'].includes(def[1])) {
        const [, name, arg, body] = def
        if (isFunctionName(name)) throw new Error('Built-in function names cannot be redefined.')
        if (isConstantName(name)) throw new Error('Built-in constant names cannot be redefined.')
        if (names.includes(name) || name in scope) throw new Error('This name is already defined.')
        const fn = compile(body, [arg])
        const captured = { ...scope }
        scope[name] = (value: number) => fn({ ...captured, [arg]: value })
        names.push(name)
        item.definition = true
        continue
      }
      const rel = relation(source)
      if (
        rel?.op === '=' &&
        /^[A-Za-z][A-Za-z0-9_]*$/.test(rel.left) &&
        !['x', 'y', 'r', 'theta'].includes(rel.left)
      ) {
        const name = rel.left
        if (isFunctionName(name)) throw new Error('Built-in function names cannot be redefined.')
        if (isConstantName(name)) throw new Error('Built-in constant names cannot be redefined.')
        const fn = compile(rel.right)
        const value = fn(scope)
        if (typeof value !== 'number' || !Number.isFinite(value))
          throw new Error('The variable needs a finite number.')
        scope[name] = value
        item.definition = true
        item.result = formatValue(value)
        item.slider = { name, value }
        continue
      }
      if (source.startsWith('(') && source.endsWith(')')) {
        const parts = splitTopLevel(source.slice(1, -1))
        if (parts.length === 2) {
          if (/\bt\b/.test(source)) {
            const a = compile(parts[0]),
              b = compile(parts[1])
            const captured = { ...scope }
            item.parametric = true
            if (row.visible)
              plots.push({
                kind: 'parametric',
                row,
                min: row.min ?? -10,
                max: row.max ?? 10,
                parameter: row.parameter ?? row.min ?? -10,
                fn: (t) => [safeNumber(() => a({ ...captured, t })), safeNumber(() => b({ ...captured, t }))],
              })
          } else {
            const point: [number, number] = [
              numeric(compile(parts[0])(scope)),
              numeric(compile(parts[1])(scope)),
            ]
            if (!point.every(Number.isFinite)) throw new Error('Point coordinates must be finite.')
            if (row.visible) plots.push({ kind: 'points', row, points: [point] })
          }
          continue
        }
      }
      const valid = restrictionTest(restriction, scope, names, [...Object.keys(scope), 'x', 'y', 't', 'r'])
      if (rel?.op === '=' && rel.left === 'r') {
        const fn = compile(rel.right),
          captured = { ...scope }
        if (row.visible)
          plots.push({
            kind: 'parametric',
            row,
            min: 0,
            max: settings.degrees ? 360 : 2 * Math.PI,
            parameter: row.parameter ?? 0,
            fn: (theta) => {
              const r = safeNumber(() => fn({ ...captured, theta }))
              const a = settings.degrees ? (theta * Math.PI) / 180 : theta
              return [r * Math.cos(a), r * Math.sin(a)]
            },
          })
      } else if (rel?.op === '=' && rel.left === 'x' && !/\by\b/.test(rel.right)) {
        const x = numeric(compile(rel.right)(scope))
        if (!Number.isFinite(x)) throw new Error('Vertical line needs a finite x value.')
        if (row.visible) plots.push({ kind: 'vertical', row, x })
      } else if (!rel || (rel.op === '=' && rel.left === 'y')) {
        const fn = compile(rel ? rel.right : source),
          captured = { ...scope }
        if (!rel && !/\bx\b/.test(source)) {
          item.result = formatValue(fn(scope))
          item.definition = true
        } else if (row.visible) {
          plots.push({ kind: 'explicit', row, valid, fn: (x) => safeNumber(() => fn({ ...captured, x })) })
        }
      } else {
        const a = compile(rel.left),
          b = compile(rel.right),
          captured = { ...scope }
        if (row.visible)
          plots.push({
            kind: 'implicit',
            row,
            relation: rel.op,
            fn: (x, y) =>
              safeNumber(() => a({ ...captured, x, y })) - safeNumber(() => b({ ...captured, x, y })),
          })
      }
    } catch (error) {
      item.error = error instanceof Error ? error.message.split('\n')[0] : 'Invalid expression.'
    }
  }
  return { plots, rows: results, scope, names }
}
