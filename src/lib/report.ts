import { compileRows, type PlotProgram } from './plots'
import { formatValue } from './math'
import { validateWorkspace } from './workspace'
import type { Workspace } from './types'

export const SCIENTIFIC_REPORT_FORMAT = 'calcgreatness-scientific-report' as const
export const SCIENTIFIC_REPORT_VERSION = 1 as const
export const MAX_REPORT_ASSUMPTIONS = 20_000
export const MAX_REPORT_SAMPLES = 50_000
export const MAX_SAMPLES_PER_PLOT = 10_000

export interface ReportPoint {
  x: number
  y: number
}
export interface ReportPlot {
  rowId: string
  expression: string
  kind: 'explicit' | 'vertical' | 'parametric' | 'points' | 'implicit'
  samples?: ReportPoint[]
  note?: string
}
export interface ScientificReport {
  format: typeof SCIENTIFIC_REPORT_FORMAT
  version: typeof SCIENTIFIC_REPORT_VERSION
  createdAt: string
  applicationVersion: string
  title: string
  purpose: string
  assumptions: string
  workspace: Workspace
  calculations: Array<{ rowId: string; expression: string; result: string | null; error: string | null }>
  plots: ReportPlot[]
  reproducibility: { evaluator: string; sampleCount: number; limitations: string[] }
}

function finitePoint(x: number, y: number): ReportPoint | null {
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
}

function samplePlots(program: PlotProgram, workspace: Workspace, sampleCount: number): ReportPlot[] {
  const result: ReportPlot[] = []
  for (const plot of program.plots) {
    if (plot.kind === 'explicit') {
      const samples = Array.from({ length: sampleCount }, (_, i) => {
        const x =
          workspace.bounds.xMin + ((workspace.bounds.xMax - workspace.bounds.xMin) * i) / (sampleCount - 1)
        const y = plot.fn(x)
        return plot.valid(x, y) ? finitePoint(x, y) : null
      }).filter((p): p is ReportPoint => p !== null)
      result.push({ rowId: plot.row.id, expression: plot.row.expr, kind: 'explicit', samples })
    } else if (plot.kind === 'vertical') {
      result.push({
        rowId: plot.row.id,
        expression: plot.row.expr,
        kind: 'vertical',
        samples: [
          { x: plot.x, y: workspace.bounds.yMin },
          { x: plot.x, y: workspace.bounds.yMax },
        ],
      })
    } else if (plot.kind === 'parametric') {
      const samples = Array.from({ length: sampleCount }, (_, i) => {
        const t = plot.min + ((plot.max - plot.min) * i) / (sampleCount - 1)
        const [x, y] = plot.fn(t)
        return finitePoint(x, y)
      }).filter((p): p is ReportPoint => p !== null)
      result.push({ rowId: plot.row.id, expression: plot.row.expr, kind: 'parametric', samples })
    } else if (plot.kind === 'points') {
      result.push({
        rowId: plot.row.id,
        expression: plot.row.expr,
        kind: 'points',
        samples: plot.points.map(([x, y]) => finitePoint(x, y)).filter((p): p is ReportPoint => p !== null),
      })
    } else {
      result.push({
        rowId: plot.row.id,
        expression: plot.row.expr,
        kind: 'implicit',
        note: 'Expression and graph bounds are included; implicit contour geometry is not sampled.',
      })
    }
  }
  return result
}

export function createScientificReport(
  workspace: Workspace,
  options: { purpose?: string; assumptions?: string; sampleCount?: number; createdAt?: string } = {},
): ScientificReport {
  const sampleCount = options.sampleCount ?? 201
  if (!Number.isInteger(sampleCount) || sampleCount < 2 || sampleCount > MAX_SAMPLES_PER_PLOT)
    throw new Error(`Sample count must be an integer from 2 to ${MAX_SAMPLES_PER_PLOT}.`)
  const purpose = options.purpose?.trim() ?? ''
  const assumptions = options.assumptions ?? ''
  if (purpose.length > 2_000) throw new Error('Purpose must be 2,000 characters or fewer.')
  if (assumptions.length > MAX_REPORT_ASSUMPTIONS)
    throw new Error(`Assumptions must be ${MAX_REPORT_ASSUMPTIONS.toLocaleString()} characters or fewer.`)
  const program = compileRows(workspace.rows, workspace.settings)
  const estimatedSamples = program.plots.reduce(
    (total, plot) =>
      total +
      (plot.kind === 'implicit'
        ? 0
        : plot.kind === 'points'
          ? plot.points.length
          : plot.kind === 'vertical'
            ? 2
            : sampleCount),
    0,
  )
  if (estimatedSamples > MAX_REPORT_SAMPLES)
    throw new Error(
      `This report would contain ${estimatedSamples.toLocaleString()} samples. Reduce the graph to ${MAX_REPORT_SAMPLES.toLocaleString()} or fewer.`,
    )
  const calculations = program.rows
    .filter((item) => item.row.kind === 'expression' && item.row.expr.trim())
    .map((item) => ({
      rowId: item.row.id,
      expression: item.row.expr,
      result: item.result ?? null,
      error: item.error ?? null,
    }))
  const plots = samplePlots(program, workspace, sampleCount)
  const sourceRows = workspace.rows.filter((row) => row.kind === 'table').length
  return {
    format: SCIENTIFIC_REPORT_FORMAT,
    version: SCIENTIFIC_REPORT_VERSION,
    createdAt: options.createdAt ?? new Date().toISOString(),
    applicationVersion: '0.1.0',
    title: workspace.title,
    purpose,
    assumptions,
    workspace,
    calculations,
    plots,
    reproducibility: {
      evaluator:
        'CalcGreatness expression evaluator (mathjs-backed); graph angle mode and definitions are stored in workspace settings and rows.',
      sampleCount,
      limitations: [
        'Sampled plot points are finite values only; gaps caused by undefined or non-finite evaluations are omitted.',
        'Implicit plots include their expression and bounds but not sampled contour geometry.',
        ...(sourceRows
          ? ['Table datasets are preserved as their original text values in workspace rows.']
          : []),
      ],
    },
  }
}

export type ReportValidation = { ok: true; report: ScientificReport } | { ok: false; message: string }

export function validateScientificReport(raw: unknown): ReportValidation {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    return { ok: false, message: 'Report must be a JSON object.' }
  const value = raw as Partial<ScientificReport>
  if (value.format !== SCIENTIFIC_REPORT_FORMAT)
    return { ok: false, message: 'This file is not a CalcGreatness scientific report.' }
  if (value.version !== SCIENTIFIC_REPORT_VERSION)
    return {
      ok: false,
      message: `Unsupported report version. This app supports version ${SCIENTIFIC_REPORT_VERSION}.`,
    }
  if (
    typeof value.createdAt !== 'string' ||
    !Number.isFinite(Date.parse(value.createdAt)) ||
    typeof value.applicationVersion !== 'string' ||
    value.applicationVersion.length > 40 ||
    typeof value.title !== 'string' ||
    value.title.length > 80 ||
    typeof value.purpose !== 'string' ||
    value.purpose.length > 2_000 ||
    typeof value.assumptions !== 'string' ||
    value.assumptions.length > MAX_REPORT_ASSUMPTIONS
  )
    return { ok: false, message: 'Report metadata is invalid or exceeds its size limits.' }
  const workspace = validateWorkspace(value.workspace)
  if (!workspace || workspace.title !== value.title)
    return { ok: false, message: 'The embedded workspace is invalid or its title does not match the report.' }
  if (
    !Array.isArray(value.calculations) ||
    value.calculations.length > workspace.rows.length ||
    !Array.isArray(value.plots) ||
    value.plots.length > workspace.rows.length
  )
    return { ok: false, message: 'Report calculation or plot entries are invalid.' }
  const rowIds = new Set(workspace.rows.map((row) => row.id))
  const rowsById = new Map(workspace.rows.map((row) => [row.id, row]))
  for (const calculation of value.calculations) {
    if (
      !calculation ||
      !rowIds.has(calculation.rowId) ||
      rowsById.get(calculation.rowId)?.kind !== 'expression' ||
      rowsById.get(calculation.rowId)?.expr !== calculation.expression ||
      typeof calculation.expression !== 'string' ||
      calculation.expression.length > 2048 ||
      !(
        calculation.result === null ||
        (typeof calculation.result === 'string' && calculation.result.length <= 500)
      ) ||
      !(
        calculation.error === null ||
        (typeof calculation.error === 'string' && calculation.error.length <= 1_000)
      )
    )
      return { ok: false, message: 'A calculation entry is invalid.' }
  }
  let totalSamples = 0
  for (const plot of value.plots) {
    if (
      !plot ||
      !rowIds.has(plot.rowId) ||
      rowsById.get(plot.rowId)?.expr !== plot.expression ||
      typeof plot.expression !== 'string' ||
      plot.expression.length > 2048 ||
      !['explicit', 'vertical', 'parametric', 'points', 'implicit'].includes(plot.kind)
    )
      return { ok: false, message: 'A plot entry is invalid.' }
    if (plot.note !== undefined && (typeof plot.note !== 'string' || plot.note.length > 1_000))
      return { ok: false, message: 'A plot note is invalid.' }
    if (plot.samples !== undefined) {
      if (!Array.isArray(plot.samples)) return { ok: false, message: 'Plot samples must be an array.' }
      totalSamples += plot.samples.length
      if (totalSamples > MAX_REPORT_SAMPLES)
        return { ok: false, message: 'Report contains too many plot samples.' }
      if (
        plot.samples.some(
          (point) =>
            !point ||
            !Number.isFinite(point.x) ||
            !Number.isFinite(point.y) ||
            Math.abs(point.x) > 1e12 ||
            Math.abs(point.y) > 1e12,
        )
      )
        return { ok: false, message: 'Plot samples must contain finite, bounded coordinates.' }
    }
  }
  const reproducibility = value.reproducibility
  if (
    !reproducibility ||
    typeof reproducibility.evaluator !== 'string' ||
    reproducibility.evaluator.length > 1_000 ||
    !Number.isInteger(reproducibility.sampleCount) ||
    reproducibility.sampleCount < 2 ||
    reproducibility.sampleCount > MAX_SAMPLES_PER_PLOT ||
    !Array.isArray(reproducibility.limitations) ||
    reproducibility.limitations.length > 30 ||
    reproducibility.limitations.some((item) => typeof item !== 'string' || item.length > 1_000)
  )
    return { ok: false, message: 'Reproducibility metadata is invalid.' }
  return {
    ok: true,
    report: { ...value, workspace, calculations: value.calculations, plots: value.plots } as ScientificReport,
  }
}

export function reportCalculationSummary(report: ScientificReport): string {
  const results = report.calculations.filter((item) => item.result !== null)
  return results.length
    ? `${results.length} evaluated result${results.length === 1 ? '' : 's'}; ${report.plots.length} plot${report.plots.length === 1 ? '' : 's'}.`
    : `${report.plots.length} plot${report.plots.length === 1 ? '' : 's'}; no scalar results.`
}

export function formatReportNumber(value: number): string {
  return formatValue(value)
}
