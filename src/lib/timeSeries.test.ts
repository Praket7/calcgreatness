import { describe, expect, it } from 'vitest'
import { analyzeTimeSeries } from './timeSeries'

const points = (values: number[]) => values.map((y, x) => ({ x, y }))

describe('time series analysis', () => {
  it('detrends a linear series and returns finite autocorrelation and validated baselines', () => {
    const result = analyzeTimeSeries(
      points(Array.from({ length: 40 }, (_, i) => 3 + 2 * i + Math.sin(i * 0.7))),
      5,
    )
    expect(result.trend.slope).toBeCloseTo(2, 1)
    expect(result.detrended).toHaveLength(40)
    expect(result.acf[0]).toBe(1)
    expect(result.validation.trainCount + result.validation.testCount).toBe(40)
    expect(result.validation.scores.map((score) => score.method)).toEqual(['naive', 'mean', 'drift'])
    expect(
      result.validation.scores.every((score) => Number.isFinite(score.mae) && Number.isFinite(score.rmse)),
    ).toBe(true)
    expect(
      Object.values(result.forecasts).every((values) => values.length === 5 && values.every(Number.isFinite)),
    ).toBe(true)
  })

  it('rejects short, irregular, duplicate, constant, and non-finite series', () => {
    expect(() => analyzeTimeSeries(points([1, 2, 3, 4, 5, 6, 7]), 2)).toThrow(/at least 8/)
    expect(() =>
      analyzeTimeSeries(
        [
          { x: 0, y: 1 },
          { x: 1, y: 2 },
          { x: 3, y: 4 },
          ...points([5, 6, 7, 8, 9]).map((p, i) => ({ ...p, x: i + 4 })),
        ],
        2,
      ),
    ).toThrow(/evenly spaced/)
    expect(() =>
      analyzeTimeSeries(
        points([1, 2, 3, 4, 5, 6, 7, 8]).map((p, i) => ({ ...p, x: i ? i - 1 : 0 })),
        2,
      ),
    ).toThrow(/strictly increasing/)
    expect(() => analyzeTimeSeries(points(Array(10).fill(4)), 2)).toThrow(/undefined/)
    expect(() =>
      analyzeTimeSeries(
        points([1, 2, 3, 4, 5, 6, 7, 8]).map((point, index) =>
          index === 4 ? { ...point, y: Number.NaN } : point,
        ),
        2,
      ),
    ).toThrow(/finite/)
  })

  it('validates horizon and holdout inputs', () => {
    const sample = points([1, 2, 3, 2, 4, 3, 5, 4, 6, 5, 7, 6])
    expect(() => analyzeTimeSeries(sample, 0)).toThrow(/horizon/)
    expect(() => analyzeTimeSeries(sample, 2, 0.5)).toThrow(/15% and 40%/)
  })
})
