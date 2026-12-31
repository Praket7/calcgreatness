import { parse } from 'mathjs'
import { compileExpression, formatValue, isConstantName, isFunctionName } from './math'

export const NOTEBOOK_STORAGE_KEY = 'calcgreatness-notebook-v1'
export const MAX_NOTEBOOK_CELLS = 200
export const MAX_NOTEBOOK_NAME_LENGTH = 32
export const MAX_NOTEBOOK_EXPRESSION_LENGTH = 512

export interface NotebookCell {
  id: string
  name: string
  expression: string
}

export interface Notebook {
  version: 1
  cells: NotebookCell[]
}

export type CellResult =
  | { status: 'empty' }
  | { status: 'ok'; value: unknown; formatted: string; dependencies: string[] }
  | { status: 'error'; message: string; dependencies: string[] }

const safeName = /^[A-Za-z][A-Za-z0-9_]{0,31}$/
const blockedNames = new Set(['constructor', 'prototype', '__proto__'])

export function emptyNotebook(): Notebook {
  return { version: 1, cells: [] }
}

export function newNotebookCell(index: number): NotebookCell {
  return { id: `cell-${crypto.randomUUID()}`, name: `result${index + 1}`, expression: '' }
}

export function validateNotebook(value: unknown): Notebook | null {
  if (!value || typeof value !== 'object') return null
  const candidate = value as Partial<Notebook>
  if (
    candidate.version !== 1 ||
    !Array.isArray(candidate.cells) ||
    candidate.cells.length > MAX_NOTEBOOK_CELLS
  )
    return null
  const ids = new Set<string>()
  const cells: NotebookCell[] = []
  for (const item of candidate.cells) {
    if (!item || typeof item !== 'object') return null
    const cell = item as Partial<NotebookCell>
    if (
      typeof cell.id !== 'string' ||
      !cell.id ||
      cell.id.length > 120 ||
      ids.has(cell.id) ||
      typeof cell.name !== 'string' ||
      cell.name.length > MAX_NOTEBOOK_NAME_LENGTH ||
      typeof cell.expression !== 'string' ||
      cell.expression.length > MAX_NOTEBOOK_EXPRESSION_LENGTH
    )
      return null
    ids.add(cell.id)
    cells.push({ id: cell.id, name: cell.name, expression: cell.expression })
  }
  return { version: 1, cells }
}

export function loadNotebook(storage: Pick<Storage, 'getItem'> = localStorage): Notebook {
  try {
    return validateNotebook(JSON.parse(storage.getItem(NOTEBOOK_STORAGE_KEY) ?? 'null')) ?? emptyNotebook()
  } catch {
    return emptyNotebook()
  }
}

export function persistNotebook(
  notebook: Notebook,
  storage: Pick<Storage, 'setItem'> = localStorage,
): boolean {
  try {
    storage.setItem(NOTEBOOK_STORAGE_KEY, JSON.stringify(notebook))
    return true
  } catch {
    return false
  }
}

function getDependencies(source: string, names: Set<string>): string[] {
  if (!source.trim()) return []
  const found = new Set<string>()
  try {
    parse(source).traverse((node) => {
      if (node.type !== 'SymbolNode') return
      const name = (node as unknown as { name: string }).name
      if (names.has(name) && !isFunctionName(name) && !isConstantName(name)) found.add(name)
    })
  } catch {
    /* Syntax errors are reported by the shared expression compiler. */
  }
  return [...found]
}

export function evaluateNotebook(notebook: Notebook): CellResult[] {
  const occurrences = new Map<string, number>()
  for (const cell of notebook.cells) occurrences.set(cell.name, (occurrences.get(cell.name) ?? 0) + 1)
  const validName = (name: string) =>
    safeName.test(name) && !blockedNames.has(name) && !isFunctionName(name) && !isConstantName(name)
  const uniqueNames = new Set(
    notebook.cells
      .filter((cell) => validName(cell.name) && occurrences.get(cell.name) === 1)
      .map((cell) => cell.name),
  )
  const dependencies = notebook.cells.map((cell) => getDependencies(cell.expression, uniqueNames))
  const results: CellResult[] = notebook.cells.map(() => ({ status: 'empty' }))
  const states: ('unvisited' | 'visiting' | 'done')[] = notebook.cells.map(() => 'unvisited')
  const byName = new Map(notebook.cells.map((cell, index) => [cell.name, index]))
  const scope: Record<string, unknown> = {}

  const visit = (index: number): CellResult => {
    if (states[index] === 'done') return results[index]
    if (states[index] === 'visiting') {
      return {
        status: 'error',
        message: `Dependency cycle includes “${notebook.cells[index].name}”.`,
        dependencies: dependencies[index],
      }
    }
    states[index] = 'visiting'
    const cell = notebook.cells[index]
    const deps = dependencies[index]
    let error = ''
    if (!cell.expression.trim()) {
      results[index] = { status: 'empty' }
      states[index] = 'done'
      return results[index]
    }
    if (!validName(cell.name))
      error = 'Use a unique name starting with a letter (letters, numbers, and _ only).'
    else if (occurrences.get(cell.name)! > 1) error = `The name “${cell.name}” is used by more than one cell.`
    if (!error) {
      for (const dependency of deps) {
        const target = byName.get(dependency)
        if (target === undefined) continue
        const result = visit(target)
        if (states[target] === 'visiting' || result.status === 'error') {
          error = result.status === 'error' ? result.message : `Dependency cycle includes “${dependency}”.`
          break
        }
        if (result.status === 'ok') scope[dependency] = result.value
      }
    }
    if (!error) {
      try {
        const evaluate = compileExpression(cell.expression, [], [...uniqueNames])
        const value = evaluate(scope)
        if (typeof value === 'number' && !Number.isFinite(value))
          throw new Error('Result is not a finite number.')
        results[index] = { status: 'ok', value, formatted: formatValue(value), dependencies: deps }
      } catch (cause) {
        error = cause instanceof Error ? cause.message : 'Could not evaluate this expression.'
      }
    }
    if (error) results[index] = { status: 'error', message: error, dependencies: deps }
    states[index] = 'done'
    return results[index]
  }

  notebook.cells.forEach((_, index) => visit(index))
  return results
}
