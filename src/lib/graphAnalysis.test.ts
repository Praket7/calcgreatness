import { describe, expect, it } from 'vitest'
import { analyzeGraph } from './graphAnalysis'
import { compileRows } from './plots'
import { DEFAULT_SETTINGS, type Row } from './types'

function plots(...expressions: string[]) {
  const rows: Row[] = expressions.map((expr, index) => ({
    id: `row-${index}`,
    kind: 'expression',
    latex: '',
    expr,
    color: '#000000',
    visible: true,
  }))
  return compileRows(rows, DEFAULT_SETTINGS).plots
}

describe('analyzeGraph', () => {
  it('finds intercepts and interval extrema for a parabola', () => {
    const [curve] = plots('y=x^2-1')
    const result = analyzeGraph(curve!, undefined, -2, 2)

    expect(result.xIntercepts).toHaveLength(2)
    expect(result.xIntercepts[0]).toBeCloseTo(-1, 5)
    expect(result.xIntercepts[1]).toBeCloseTo(1, 5)
    expect(result.yIntercept).toEqual([0, -1])
    expect(result.minimum?.[0]).toBeCloseTo(0, 5)
    expect(result.minimum?.[1]).toBeCloseTo(-1, 5)
    expect(result.maximum?.[1]).toBeCloseTo(3, 5)
  })

  it('finds pair intersections and includes endpoints in absolute extrema', () => {
    const [rising, falling] = plots('y=x', 'y=-x')
    const result = analyzeGraph(rising!, falling, 0, 2)

    expect(result.intersections).toHaveLength(1)
    expect(result.intersections[0]?.[0]).toBeCloseTo(0, 5)
    expect(result.minimum).toEqual([0, 0])
    expect(result.maximum?.[0]).toBeCloseTo(2, 5)
  })

  it('handles constant functions without claiming a stationary root list', () => {
    const [constant] = plots('y=3')
    const result = analyzeGraph(constant!, undefined, -1, 4)

    expect(result.yIntercept).toEqual([0, 3])
    expect(result.minimum).toEqual([-1, 3])
    expect(result.maximum).toEqual([-1, 3])
  })

  it('does not report excluded endpoints or intercepts for a restricted domain', () => {
    const [curve] = plots('y=x {x>0}')
    const result = analyzeGraph(curve!, undefined, -2, 2)

    expect(result.xIntercepts).toEqual([])
    expect(result.yIntercept).toBeNull()
    expect(result.maximum).toEqual([2, 2])
  })

  it('rejects reversed or non-finite intervals', () => {
    const [curve] = plots('y=x')
    expect(() => analyzeGraph(curve!, undefined, 2, 2)).toThrow('Enter finite, increasing interval bounds.')
    expect(() => analyzeGraph(curve!, undefined, 0, Infinity)).toThrow(
      'Enter finite, increasing interval bounds.',
    )
  })
})
