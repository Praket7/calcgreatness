import { describe, expect, it } from 'vitest'
import { analyzeFourier, analyzeTransform } from './fourier'

describe('Fourier series analysis', () => {
  it('recovers the mean and harmonic coefficients of a trigonometric function', () => {
    const result = analyzeFourier('2 + 3*cos(x) - 0.5*sin(2*x)', 2 * Math.PI, 4)
    expect(result.mean).toBeCloseTo(2, 10)
    expect(result.terms[0].a).toBeCloseTo(3, 10)
    expect(result.terms[1].b).toBeCloseTo(-0.5, 10)
    expect(result.rmsError).toBeCloseTo(0, 10)
  })

  it('shows decreasing square-wave error as harmonics are added', () => {
    const result = analyzeFourier('sign(sin(x))', 2 * Math.PI, 15)
    expect(result.errors[0]).toBeGreaterThan(result.errors[6])
    expect(result.terms[0].b).toBeCloseTo(4 / Math.PI, 2)
    expect(result.terms[1].amplitude).toBeLessThan(0.01)
    expect(Math.max(...result.reconstruction)).toBeGreaterThan(1.05)
    expect(result.rmsError).toBeCloseTo(result.errors.at(-1) ?? NaN, 12)
  })

  it('recovers coefficients for a known cosine and sine mixture and reports its sampled reconstruction error', () => {
    const result = analyzeFourier('1.25 + 2*cos(x) - 3*sin(3*x)', 2 * Math.PI, 5, 1024)
    expect(result.mean).toBeCloseTo(1.25, 10)
    expect(result.terms[0].a).toBeCloseTo(2, 10)
    expect(result.terms[2].b).toBeCloseTo(-3, 10)
    expect(result.rmsError).toBeLessThan(1e-10)
    expect(
      Math.max(...result.samples.map((value, index) => Math.abs(value - result.reconstruction[index]))),
    ).toBeLessThan(1e-9)
  })

  it('rejects unsupported harmonic and sample counts', () => {
    expect(() => analyzeFourier('sin(x)', 2 * Math.PI, 0)).toThrow(/harmonics/i)
    expect(() => analyzeFourier('sin(x)', 2 * Math.PI, 16, 32)).toThrow(/harmonics/i)
    expect(() => analyzeFourier('sin(x)', 2 * Math.PI, 4, 16)).toThrow(/sample count/i)
  })

  it('rejects invalid domains and non-finite functions', () => {
    expect(() => analyzeFourier('sin(x)', 0, 4)).toThrow(/period/i)
    expect(() => analyzeFourier('1/x', 2, 4)).toThrow(/not finite/i)
  })
})

describe('sampled Fourier transform', () => {
  it('matches the DFT reference for a bin-centered sine and a constant offset', () => {
    const result = analyzeTransform('2 + 3*cos(2*pi*7*x)', 1, 128, 'rectangular')
    expect(result.spectrum).toHaveLength(65)
    expect(result.spectrum[0].amplitude).toBeCloseTo(2, 12)
    expect(result.spectrum[7].frequency).toBeCloseTo(7, 12)
    expect(result.spectrum[7].amplitude).toBeCloseTo(3, 12)
    expect(result.spectrum[7].phase).toBeCloseTo(0, 12)
    expect(result.windowGain).toBe(1)
  })

  it('corrects coherent gain for Hann and Hamming windows', () => {
    for (const window of ['hann', 'hamming'] as const) {
      const result = analyzeTransform('4*sin(2*pi*5*x)', 1, 256, window)
      expect(result.spectrum[5].amplitude).toBeCloseTo(4, 2)
      expect(result.windowGain).toBeGreaterThan(0)
      expect(result.windowGain).toBeLessThan(1)
    }
  })

  it('rejects invalid sample ranges, periods, windows, and non-finite samples', () => {
    expect(() => analyzeTransform('sin(x)', 0, 128, 'hann')).toThrow(/period/i)
    expect(() => analyzeTransform('sin(x)', 1, 31, 'hann')).toThrow(/sample count/i)
    expect(() => analyzeTransform('sin(x)', 1, 2048, 'hann')).toThrow(/sample count/i)
    expect(() => analyzeTransform('1/(x-0.5)', 1, 128, 'hann')).toThrow(/not finite/i)
    expect(() => analyzeTransform('sin(x)', 1, 128, 'bad' as 'hann')).toThrow(/window/i)
  })
})
