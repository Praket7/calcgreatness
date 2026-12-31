import { describe, expect, it } from 'vitest'
import { aliasedFrequency, fftSpectrum, sampleSignal, windowCoefficient } from './signals'

describe('signal analysis', () => {
  it('recovers an on-bin sine amplitude and frequency', () => {
    const spectrum = fftSpectrum(sampleSignal('sine', 125, 1000, 64), 1000)
    const peak = spectrum.reduce((best, bin) => (bin.amplitude > best.amplitude ? bin : best))
    expect(peak.frequency).toBe(125)
    expect(peak.amplitude).toBeCloseTo(1, 10)
  })

  it('compensates Hann coherent gain for an on-bin tone', () => {
    const peak = fftSpectrum(sampleSignal('sine', 125, 1000, 64), 1000, 'hann')
      .slice(1)
      .reduce((best, bin) => (bin.amplitude > best.amplitude ? bin : best))
    expect(peak.frequency).toBe(125)
    expect(peak.amplitude).toBeCloseTo(1, 2)
    expect(windowCoefficient('hann', 0, 64)).toBe(0)
  })

  it('folds above-Nyquist tones into the observable band', () => {
    expect(aliasedFrequency(700, 1000)).toBe(300)
    expect(aliasedFrequency(1200, 1000)).toBe(200)
  })

  it('rejects FFT inputs that are not power-of-two sized', () => {
    expect(() => fftSpectrum([1, 2, 3], 1000)).toThrow(/power of two/)
  })

  it('rejects windows with zero coherent gain and non-finite samples', () => {
    expect(() => fftSpectrum([1, -1], 1000, 'hann')).toThrow(/coherent gain/)
    expect(() => fftSpectrum([1, Number.NaN], 1000)).toThrow(/finite samples/)
  })
})
