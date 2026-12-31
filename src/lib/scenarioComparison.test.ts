import { describe, expect, it } from 'vitest'
import { compareScenarios, scenarioOutputs, scenarioParameters } from './scenarioComparison'
import { initialWorkspace, type Workspace } from './types'

function workspace(title: string, rows: [string, string][]): Workspace {
  const base = initialWorkspace()
  return {
    ...base,
    title,
    rows: rows.map(([name, expr], index) => ({
      id: `${title}-${index}`,
      kind: 'expression',
      latex: expr,
      expr,
      color: base.rows[0].color,
      visible: true,
    })),
  }
}

describe('saved graph scenario comparison', () => {
  it('finds shared scalar parameters and selectable downstream outputs', () => {
    const graph = workspace('Square', [
      ['a', 'a=1'],
      ['z', 'z=a^2'],
    ])
    expect(scenarioParameters(graph)).toEqual(['a', 'z'])
    expect(scenarioOutputs(graph, 'a')).toEqual([{ id: 'Square-1', name: 'z' }])
  })

  it('sweeps a shared variable and evaluates each saved graph side by side', () => {
    const square = workspace('Square', [
      ['a', 'a=1'],
      ['z', 'z=a^2'],
    ])
    const linear = workspace('Linear', [
      ['a', 'a=2'],
      ['z', 'z=2*a+3'],
    ])
    const result = compareScenarios([square, linear], 'a', ['Square-1', 'Linear-1'], -1, 1, 3)

    expect(result.map((sample) => sample.parameter)).toEqual([-1, 0, 1])
    expect(result.map((sample) => [sample.values[0], sample.values[1]])).toEqual([
      ['1', '1'],
      ['0', '3'],
      ['1', '5'],
    ])
    expect(square.rows[0].expr).toBe('a=1')
    expect(linear.rows[0].expr).toBe('a=2')
  })

  it('rejects invalid sweep sizes and endpoints', () => {
    const graph = workspace('Square', [
      ['a', 'a=1'],
      ['z', 'z=a^2'],
    ])
    expect(compareScenarios([graph, graph], 'a', ['Square-1', 'Square-1'], 0, 1, 1)).toEqual([])
    expect(compareScenarios([graph, graph], 'a', ['Square-1', 'Square-1'], 2, 2, 3)).toEqual([])
  })
})
