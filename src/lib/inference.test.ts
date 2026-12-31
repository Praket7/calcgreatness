import { describe, expect, it } from 'vitest'
import {
  bayesianSummary,
  meanInterval,
  meanTest,
  normalCdf,
  proportionInterval,
  proportionTest,
  simulateMeans,
  simulatePosterior,
  studentTCdf,
} from './inference'

describe('mean inference', () => {
  it('uses Student t quantiles for a confidence interval and p-value', () => {
    expect(studentTCdf(0, 10)).toBe(0.5)
    expect(studentTCdf(2.228, 10)).toBeCloseTo(0.975, 3)
    const interval = meanInterval({ mean: 10, sd: 2, n: 11 }, 0.95)
    expect(interval.lower).toBeCloseTo(8.655, 2)
    expect(interval.upper).toBeCloseTo(11.345, 2)
    expect(meanTest({ mean: 12, sd: 3, n: 36 }, 10, 'two-sided').pValue).toBeLessThan(0.001)
  })

  it('rejects invalid sample summaries', () => {
    expect(() => meanInterval({ mean: 1, sd: 0, n: 10 }, 0.95)).toThrow('positive sample standard deviation')
    expect(() => meanTest({ mean: 1, sd: 1, n: 1 }, 0, 'greater')).toThrow('at least 2')
  })
})

describe('proportion inference', () => {
  it('keeps normal tail probabilities nonzero when representable', () => {
    expect(normalCdf(-9)).toBeGreaterThan(1e-19)
    expect(normalCdf(-9)).toBeLessThan(2e-19)
    expect(normalCdf(-8) / 6.22096057427178e-16).toBeCloseTo(1, 6)
  })

  it('calculates a Wilson interval that stays within probability bounds', () => {
    const interval = proportionInterval(0, 20, 0.95)
    expect(interval.lower).toBeGreaterThanOrEqual(0)
    expect(interval.upper).toBeLessThan(0.2)
    expect(interval.estimate).toBe(0)
  })

  it('uses null-based standard error and directional alternatives', () => {
    const twoSided = proportionTest(60, 100, 0.5, 'two-sided')
    const greater = proportionTest(60, 100, 0.5, 'greater')
    expect(twoSided.statistic).toBeCloseTo(2)
    expect(greater.pValue).toBeCloseTo(twoSided.pValue / 2, 7)
    expect(() => proportionTest(10, 10, 1, 'less')).toThrow('between 0 and 1')
  })
})

describe('sampling simulation', () => {
  it('is reproducible and approaches the theoretical standard error', () => {
    const first = simulateMeans('normal', 30, 2000, 42)
    const second = simulateMeans('normal', 30, 2000, 42)
    expect(first.means).toEqual(second.means)
    expect(first.standardDeviation).toBeCloseTo(1 / Math.sqrt(30), 1)
  })

  it('rejects unsupported simulation sizes', () => {
    expect(() => simulateMeans('uniform', 1, 100)).toThrow('sample size 2')
  })
})

describe('Bayesian inference', () => {
  it('updates Beta prior parameters and returns a bounded equal tailed interval', () => {
    const result = bayesianSummary({
      model: 'beta-binomial',
      priorA: 2,
      priorB: 2,
      successes: 8,
      trials: 10,
      sampleMean: 0,
      sampleSize: 0,
      knownSd: 0,
      level: 0.95,
    })
    expect(result.posterior.mean).toBeCloseTo(10 / 14)
    expect(result.interval.lower).toBeGreaterThan(0)
    expect(result.interval.upper).toBeLessThan(1)
    expect(result.interval.lower).toBeLessThan(result.posterior.mean)
    expect(result.interval.upper).toBeGreaterThan(result.posterior.mean)
  })

  it('combines Normal prior and known-SD likelihood by precision', () => {
    const result = bayesianSummary({
      model: 'normal-normal',
      priorA: 0,
      priorB: 2,
      successes: 0,
      trials: 0,
      sampleMean: 4,
      sampleSize: 4,
      knownSd: 2,
      level: 0.95,
    })
    expect(result.posterior.mean).toBeCloseTo(3.2)
    expect(result.posterior.sd).toBeCloseTo(Math.sqrt(0.8))
    expect(result.interval.lower).toBeLessThan(3.2)
    expect(result.interval.upper).toBeGreaterThan(3.2)
  })

  it('repeats posterior draws exactly for the same seed', () => {
    const summary = bayesianSummary({
      model: 'beta-binomial',
      priorA: 2,
      priorB: 3,
      successes: 4,
      trials: 9,
      sampleMean: 0,
      sampleSize: 0,
      knownSd: 0,
      level: 0.9,
    })
    expect(simulatePosterior(summary, 500, 42)).toEqual(simulatePosterior(summary, 500, 42))
    expect(simulatePosterior(summary, 500, 42).values).not.toEqual(simulatePosterior(summary, 500, 43).values)
    expect(() => simulatePosterior(summary, 99, 42)).toThrow('100–100,000 draws')
  })
})
