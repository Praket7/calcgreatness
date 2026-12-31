import { describe, expect, it } from 'vitest'
import {
  createScientificReport,
  MAX_REPORT_SAMPLES,
  SCIENTIFIC_REPORT_FORMAT,
  validateScientificReport,
} from './report'
import { initialWorkspace } from './types'

describe('scientific reports', () => {
  it('captures expressions, sampled plots, datasets, graph settings, and assumptions', () => {
    const workspace = initialWorkspace()
    workspace.title = 'Cooling study'
    workspace.rows[0].expr = 'y=x^2'
    workspace.rows[1].expr = 'a=3'
    workspace.rows[2] = {
      id: 'data',
      kind: 'table',
      latex: '',
      expr: '',
      color: '#388c46',
      visible: true,
      points: [{ x: '1', y: '4' }],
    }
    const report = createScientificReport(workspace, {
      purpose: 'Estimate response',
      assumptions: 'Inputs are dimensionless.',
      sampleCount: 9,
      createdAt: '2026-12-31T00:00:00.000Z',
    })

    expect(report.format).toBe(SCIENTIFIC_REPORT_FORMAT)
    expect(report.calculations).toEqual(
      expect.arrayContaining([expect.objectContaining({ expression: 'a=3', result: '3', error: null })]),
    )
    expect(report.plots.find((plot) => plot.expression === 'y=x^2')?.samples).toHaveLength(9)
    expect(report.workspace.rows[2].points).toEqual([{ x: '1', y: '4' }])
    expect(report.assumptions).toBe('Inputs are dimensionless.')
    expect(validateScientificReport(JSON.parse(JSON.stringify(report)))).toMatchObject({ ok: true })
  })

  it('omits non-finite values and respects domain restrictions while sampling', () => {
    const workspace = initialWorkspace()
    workspace.rows = [{ ...workspace.rows[0], expr: 'y=1/x {0<x<2}' }]
    workspace.bounds = { xMin: -1, xMax: 2, yMin: -2, yMax: 2 }
    const report = createScientificReport(workspace, { sampleCount: 7 })
    const samples = report.plots[0].samples ?? []
    expect(samples.every((point) => point.x > 0 && point.x < 2 && Number.isFinite(point.y))).toBe(true)
  })

  it('rejects unsupported versions and unsafe numerical payloads', () => {
    const report = createScientificReport(initialWorkspace())
    expect(validateScientificReport({ ...report, version: 2 }).ok).toBe(false)
    expect(
      validateScientificReport({
        ...report,
        plots: [{ ...report.plots[0], samples: [{ x: 0, y: Number.POSITIVE_INFINITY }] }],
      }).ok,
    ).toBe(false)
    expect(validateScientificReport({ ...report, assumptions: 'x'.repeat(20_001) }).ok).toBe(false)
  })

  it('bounds sampling options and imported sample counts', () => {
    expect(() => createScientificReport(initialWorkspace(), { sampleCount: 1 })).toThrow(/Sample count/)
    expect(() => createScientificReport(initialWorkspace(), { sampleCount: 10_001 })).toThrow(/Sample count/)
    const many = initialWorkspace()
    many.rows = Array.from({ length: 150 }, (_, i) => ({ ...many.rows[0], id: `row-${i}`, expr: 'y=x' }))
    expect(() =>
      createScientificReport(many, { sampleCount: Math.floor(MAX_REPORT_SAMPLES / 149) + 1 }),
    ).toThrow(/samples/)
    const report = createScientificReport(initialWorkspace())
    expect(
      validateScientificReport({ ...report, reproducibility: { ...report.reproducibility, sampleCount: 1 } })
        .ok,
    ).toBe(false)
  })
})
