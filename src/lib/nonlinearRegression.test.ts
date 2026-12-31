import { describe, expect, it } from 'vitest'
import { compileRows } from './plots'
import { DEFAULT_SETTINGS } from './types'
import { fitNonlinear, nonlinearExpression, type NonlinearParameter } from './nonlinearRegression'

const exponential: NonlinearParameter[] = [
  { name: 'p1', initial: 1.4, lower: 0, upper: 5 },
  { name: 'p2', initial: 0.25, lower: 0, upper: 2 },
  { name: 'p3', initial: 0.1, lower: -2, upper: 2 },
]
const data = Array.from({ length: 16 }, (_, i) => {
  const x = i / 3
  return [x, 2.5 * Math.exp(-0.7 * x) + 0.4] as [number, number]
})

describe('bounded nonlinear least squares', () => {
  it('recovers an exponential model, reports residual diagnostics, and emits a graphable fit', () => {
    const result = fitNonlinear(data, 'p1*exp(-p2*x)+p3', exponential)
    expect(result.converged).toBe(true)
    expect(result.parameters[0]).toBeCloseTo(2.5, 4)
    expect(result.parameters[1]).toBeCloseTo(0.7, 4)
    expect(result.parameters[2]).toBeCloseTo(0.4, 4)
    expect(result.rSquared).toBeCloseTo(1, 8)
    expect(result.residuals).toHaveLength(data.length)
    expect(result.standardErrors.every((value) => value != null)).toBe(true)
    const expression = nonlinearExpression('p1*exp(-p2*x)+p3', result.parameters)
    const program = compileRows(
      [
        {
          id: 'fit',
          kind: 'expression',
          latex: expression,
          expr: expression,
          color: '#000000',
          visible: true,
        },
      ],
      DEFAULT_SETTINGS,
    )
    expect(program.rows[0].error).toBeUndefined()
    expect(program.plots[0]?.kind).toBe('explicit')
    if (program.plots[0]?.kind === 'explicit') expect(program.plots[0].fn(1)).toBeCloseTo(result.evaluate(1))
  })

  it('keeps a parameter inside its bound and withholds local uncertainty at an active bound', () => {
    const result = fitNonlinear(
      [
        [0, 0],
        [1, 1],
        [2, 2],
      ],
      'p1*x',
      [{ name: 'p1', initial: 0.2, lower: 0, upper: 0.75 }],
    )
    expect(result.parameters[0]).toBeCloseTo(0.75)
    expect(result.converged).toBe(true)
    expect(result.standardErrors).toEqual([null])
    expect(result.degreesOfFreedom).toBe(2)
  })

  it('rejects insufficient data, invalid bounds, unknown variables, and unsafe model values', () => {
    expect(() => fitNonlinear([[0, 1]], 'p1*x', exponential)).toThrow(/at least 4/)
    expect(() => fitNonlinear(data, 'p1*x', [{ name: 'p1', initial: 2, lower: 3, upper: 1 }])).toThrow(
      /bounds/,
    )
    expect(() => fitNonlinear(data, 'missing*x+p1', [exponential[0]])).toThrow(/undefined/)
    expect(() =>
      fitNonlinear(
        [
          [0, 1],
          [1, 2],
        ],
        'log(x)+p1',
        [{ name: 'p1', initial: 1, lower: 0, upper: 2 }],
      ),
    ).toThrow(/non-finite/)
  })

  it('returns unavailable uncertainty for a locally rank-deficient parameterization', () => {
    const result = fitNonlinear(data, 'p1*x+p2*x', [
      { name: 'p1', initial: 0.5, lower: -5, upper: 5 },
      { name: 'p2', initial: 0.5, lower: -5, upper: 5 },
    ])
    expect(result.standardErrors).toEqual([null, null])
  })
})
