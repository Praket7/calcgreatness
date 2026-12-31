import { compileRows } from './plots'
import { formatValue } from './math'
import type { Row, Workspace } from './types'

export interface ScenarioOutput {
  id: string
  name: string
}
export interface ScenarioSample {
  parameter: number
  values: Record<string, string>
}

const RESERVED = new Set(['x', 'y', 'r', 'theta'])
const definition = (row: Row) =>
  row.kind === 'expression' ? row.expr.trim().match(/^([A-Za-z][A-Za-z0-9_]*)\s*=\s*(.+)$/) : null

export function scenarioParameters(workspace: Workspace): string[] {
  return compileRows(workspace.rows, workspace.settings).rows.flatMap((item) => {
    const match = definition(item.row)
    return item.slider && match && !RESERVED.has(match[1]) ? [match[1]] : []
  })
}

export function scenarioOutputs(workspace: Workspace, parameter: string): ScenarioOutput[] {
  const rows = compileRows(workspace.rows, workspace.settings).rows
  return rows.flatMap((item) => {
    const match = item.row.expr.trim().match(/^([A-Za-z][A-Za-z0-9_]*)\s*=/)
    return item.definition && item.result !== undefined && match && match[1] !== parameter
      ? [{ id: item.row.id, name: match[1] }]
      : []
  })
}

export function compareScenarios(
  workspaces: Workspace[],
  parameter: string,
  outputIds: string[],
  from: number,
  to: number,
  samples: number,
): ScenarioSample[] {
  if (
    workspaces.length < 2 ||
    workspaces.length > 4 ||
    outputIds.length !== workspaces.length ||
    !Number.isFinite(from) ||
    !Number.isFinite(to) ||
    from === to ||
    !Number.isInteger(samples) ||
    samples < 2 ||
    samples > 21
  )
    return []
  return Array.from({ length: samples }, (_, index) => {
    const value = from + ((to - from) * index) / (samples - 1)
    const values: Record<string, string> = {}
    workspaces.forEach((workspace, workspaceIndex) => {
      let replaced = false
      const rows = workspace.rows.map((row) => {
        const match = definition(row)
        if (!replaced && match?.[1] === parameter) {
          replaced = true
          return {
            ...row,
            expr: `${parameter}=${formatValue(value)}`,
            latex: `${parameter}=${formatValue(value)}`,
          }
        }
        return row
      })
      if (!replaced) {
        values[workspaceIndex] = '—'
        return
      }
      const output = compileRows(rows, workspace.settings).rows.find(
        (item) => item.row.id === outputIds[workspaceIndex],
      )
      values[workspaceIndex] = output?.result ?? (output?.error ? 'Error' : '—')
    })
    return { parameter: value, values }
  })
}
