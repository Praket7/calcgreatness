import { describe, expect, it } from 'vitest'
import { graphExportData, graphSvg } from './graphExport'
import type { GraphSettings } from './types'

const settings: GraphSettings = { grid: true, axes: true, numbers: true, aspect: false, degrees: false }
const annotations = { points: [{ id: 'p1', name: 'Peak & point', x: 1, y: 2 }], measurements: [] }

describe('scientific graph exports', () => {
  it('records the graph definition and plotting settings in a versioned manifest', () => {
    const manifest = graphExportData({
      bounds: { xMin: -4, xMax: 4, yMin: -3, yMax: 3 },
      settings,
      annotations,
      expressions: ['y = sin(x)'],
    })
    expect(manifest).toMatchObject({
      format: 'calcgreatness-graph-export',
      version: 1,
      bounds: { xMin: -4, xMax: 4, yMin: -3, yMax: 3 },
      settings,
      annotations,
      expressions: ['y = sin(x)'],
    })
    expect(manifest.exportedAt).toMatch(/^\d{4}-\d\d-\d\dT/)
  })

  it('writes graph metadata, vector curves, grid, and escaped annotation text as SVG', () => {
    const svg = graphSvg(
      { width: 400, height: 300, bounds: { xMin: -4, xMax: 4, yMin: -3, yMax: 3 } },
      [{ a: [10, 200], b: [20, 180], color: '#6254db', rowId: 'r1' }],
      [],
      settings,
      annotations,
      {
        bounds: { xMin: -4, xMax: 4, yMin: -3, yMax: 3 },
        settings,
        annotations,
        expressions: ['y = sin(x)'],
      },
    )
    expect(svg).toContain('<metadata>')
    expect(svg).toContain('stroke="#6254db"')
    expect(svg).toContain('Peak &amp; point')
    expect(svg).toContain('<line')
  })
})
