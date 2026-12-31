import { describe, expect, it } from 'vitest'
import { analyzeODESensitivity, analyzeSensitivity } from './sensitivity'

describe('analyzeSensitivity', () => {
  it('sweeps parameters and sorts one-at-a-time endpoint effects', () => {
    const result = analyzeSensitivity(
      'a+2*b',
      [
        { name: 'a', base: 2, low: 0, high: 4 },
        { name: 'b', base: 3, low: 1, high: 5 },
      ],
      'a',
      5,
    )
    expect(result.baseline).toBe(8)
    expect(result.sweep.map((point) => point.output)).toEqual([6, 7, 8, 9, 10])
    expect(result.effects.map((effect) => effect.name)).toEqual(['b', 'a'])
    expect(result.effects[0]).toMatchObject({ lowDelta: -4, highDelta: 4, magnitude: 4 })
  })
  it('marks undefined-at-endpoint values as unavailable without losing finite samples', () => {
    const result = analyzeSensitivity('sqrt(a)', [{ name: 'a', base: 1, low: -1, high: 4 }], 'a', 3)
    expect(result.sweep.map((point) => point.output)).toEqual([null, Math.sqrt(1.5), 2])
    expect(result.effects[0].lowOutput).toBeNull()
  })
  it('rejects missing variables, invalid ranges, and excessive sampling', () => {
    expect(() => analyzeSensitivity('a+c', [{ name: 'a', base: 1, low: 0, high: 2 }], 'a', 3)).toThrow(
      /undefined/i,
    )
    expect(() => analyzeSensitivity('a', [{ name: 'a', base: 4, low: 0, high: 2 }], 'a', 3)).toThrow(
      /low ≤ base ≤ high/,
    )
    expect(() => analyzeSensitivity('a', [{ name: 'a', base: 1, low: 0, high: 2 }], 'a', 102)).toThrow(
      /2 and 101/,
    )
  })
})

describe('analyzeODESensitivity', () => {
  it('integrates a parameter derivative and agrees with central finite differences', () => {
    const result = analyzeODESensitivity({
      expression: 'p*y',
      parameter: 'p',
      parameterValue: 0.8,
      uncertainty: 0.15,
      t0: 0,
      y0: 1,
      tEnd: 2,
      steps: 120,
    })
    expect(result.finalValue).toBeCloseTo(Math.exp(1.6), 4)
    expect(result.derivative).toBeCloseTo(2 * Math.exp(1.6), 3)
    expect(result.finiteDifference).toBeCloseTo(result.derivative, 5)
    expect(result.absoluteDifference).toBeLessThan(1e-5)
    expect(result.points).toHaveLength(121)
    expect(result.points.at(-1)!.lower).toBeLessThan(result.finalValue)
    expect(result.points.at(-1)!.upper).toBeGreaterThan(result.finalValue)
  })

  it('supports parameter-independent equations and rejects invalid parameter ranges', () => {
    const result = analyzeODESensitivity({
      expression: '-y',
      parameter: 'p',
      parameterValue: 2,
      uncertainty: 0,
      t0: 0,
      y0: 1,
      tEnd: 1,
      steps: 20,
    })
    expect(result.derivative).toBe(0)
    expect(result.points.at(-1)!.lower).toBeCloseTo(Math.exp(-1), 6)
    expect(() =>
      analyzeODESensitivity({
        expression: 'p*y',
        parameter: 't',
        parameterValue: 1,
        uncertainty: 0,
        t0: 0,
        y0: 1,
        tEnd: 1,
        steps: 10,
      }),
    ).toThrow(/distinct from t and y/)
    expect(() =>
      analyzeODESensitivity({
        expression: 'sin*y',
        parameter: 'sin',
        parameterValue: 1,
        uncertainty: 0,
        t0: 0,
        y0: 1,
        tEnd: 1,
        steps: 10,
      }),
    ).toThrow(/parameter name distinct/)
    expect(() =>
      analyzeODESensitivity({
        expression: 'p*y',
        parameter: 'p',
        parameterValue: 1,
        uncertainty: -1,
        t0: 0,
        y0: 1,
        tEnd: 1,
        steps: 10,
      }),
    ).toThrow(/greater/)
    expect(() =>
      analyzeODESensitivity({
        expression: 'p*y',
        parameter: 'p',
        parameterValue: 1,
        uncertainty: 0,
        t0: 0,
        y0: 1,
        tEnd: 1,
        steps: 2001,
      }),
    ).toThrow(/2,000/)
  })
})
