import { describe, expect, it } from 'vitest'
import {
  chebyshevNodes,
  compareInterpolants,
  equallySpacedNodes,
  interpolateBarycentric,
  REFERENCE_FUNCTIONS,
} from './polynomialApproximation'

describe('polynomial interpolation workbench', () => {
  it('creates deterministic Chebyshev roots and endpoint-inclusive uniform nodes', () => {
    expect(chebyshevNodes(4)).toEqual([...chebyshevNodes(4)])
    expect(chebyshevNodes(4)[0]).toBeCloseTo(-Math.cos(Math.PI / 8))
    expect(chebyshevNodes(4)[3]).toBeCloseTo(Math.cos(Math.PI / 8))
    expect(equallySpacedNodes(5, -2, 2)).toEqual([-2, -1, 0, 1, 2])
  })

  it('interpolates a cubic exactly at and between nodes', () => {
    const evaluate = interpolateBarycentric([-1, 0, 1, 2].map((x) => [x, x ** 3 - 2 * x + 1]))
    for (const x of [-1, 0, 1, 2, -0.5, 0.25, 1.5]) expect(evaluate(x)).toBeCloseTo(x ** 3 - 2 * x + 1, 10)
    expect(Number.isNaN(evaluate(Infinity))).toBe(true)
  })

  it('compares both methods reproducibly and shows lower Runge error for Chebyshev nodes', () => {
    const runge = REFERENCE_FUNCTIONS.find((reference) => reference.id === 'runge')!
    const first = compareInterpolants(runge, 11)
    const second = compareInterpolants(runge, 11)
    expect(first.chebyshev.maxAbsoluteError).toBeLessThan(first.equallySpaced.maxAbsoluteError)
    expect(first.chebyshev.rmsError).toBeLessThan(first.equallySpaced.rmsError)
    expect(first.chebyshev.maxAbsoluteError).toBe(second.chebyshev.maxAbsoluteError)
    expect(first.sampleCount).toBe(801)
    expect(first.chebyshev.sampledValues).toHaveLength(801)
  })

  it('rejects invalid counts, intervals, duplicate nodes, and non-finite reference samples', () => {
    expect(() => chebyshevNodes(1)).toThrow(/2 and 32/)
    expect(() => equallySpacedNodes(3, 1, 1)).toThrow(/endpoints/)
    expect(() =>
      interpolateBarycentric([
        [0, 1],
        [0, 2],
      ]),
    ).toThrow(/distinct/)
    expect(() =>
      compareInterpolants(
        { id: 'runge', label: 'Broken function', expression: '1/x', evaluate: (x) => 1 / x },
        5,
      ),
    ).toThrow(/non-finite/)
    expect(() => compareInterpolants(REFERENCE_FUNCTIONS[0], 5, -1, 1, 20)).toThrow(/101 and 10,001/)
  })
})
