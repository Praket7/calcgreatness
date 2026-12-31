import { compile } from 'mathjs'
import { windowCoefficient, type WindowKind } from './signals'

export type FourierTerm = { harmonic: number; a: number; b: number; amplitude: number }
export type FourierAnalysis = {
  terms: FourierTerm[]
  mean: number
  samples: number[]
  reconstruction: number[]
  errors: number[]
  rmsError: number
}
export type TransformBin = { frequency: number; amplitude: number; phase: number }
export type TransformAnalysis = {
  samples: number[]
  spectrum: TransformBin[]
  rms: number
  windowGain: number
}

/** Direct DFT for short educational signals. This is O(N²), not an FFT. */
export function analyzeTransform(
  expression: string,
  period: number,
  sampleCount: number,
  window: WindowKind,
): TransformAnalysis {
  if (!expression.trim()) throw new Error('Enter a function of x.')
  if (!Number.isFinite(period) || period <= 0) throw new Error('Period must be positive and finite.')
  if (!Number.isInteger(sampleCount) || sampleCount < 32 || sampleCount > 1024)
    throw new Error('Sample count must be an integer from 32 to 1024.')
  if (!['rectangular', 'hann', 'hamming'].includes(window)) throw new Error('Choose a supported window.')
  const fn = compile(expression)
  const samples = Array.from({ length: sampleCount }, (_, index) => {
    const x = (index / sampleCount) * period
    const value = fn.evaluate({ x })
    if (typeof value !== 'number' || !Number.isFinite(value))
      throw new Error(`The function is not finite near x = ${x.toPrecision(3)}.`)
    return value
  })
  const weights = samples.map((_, index) => windowCoefficient(window, index, sampleCount))
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0)
  if (!(weightSum > 0) || !Number.isFinite(weightSum))
    throw new Error('This window has no usable gain for the selected sample count.')
  const spectrum = Array.from({ length: Math.floor(sampleCount / 2) + 1 }, (_, bin) => {
    let real = 0,
      imaginary = 0
    for (let index = 0; index < sampleCount; index++) {
      const angle = (2 * Math.PI * bin * index) / sampleCount
      const weighted = samples[index] * weights[index]
      real += weighted * Math.cos(angle)
      imaginary -= weighted * Math.sin(angle)
    }
    const edge = bin === 0 || (sampleCount % 2 === 0 && bin === sampleCount / 2)
    return {
      frequency: bin / period,
      amplitude: (Math.hypot(real, imaginary) / weightSum) * (edge ? 1 : 2),
      phase: Math.atan2(imaginary, real),
    }
  })
  return {
    samples,
    spectrum,
    rms: Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / sampleCount),
    windowGain: weightSum / sampleCount,
  }
}

export function analyzeFourier(
  expression: string,
  period: number,
  harmonics: number,
  sampleCount = 1024,
): FourierAnalysis {
  if (!expression.trim()) throw new Error('Enter a periodic function of x.')
  if (!Number.isFinite(period) || period <= 0) throw new Error('Period must be positive.')
  if (!Number.isInteger(sampleCount) || sampleCount < 32 || sampleCount > 4096)
    throw new Error('Sample count must be between 32 and 4096.')
  const maxHarmonics = Math.min(40, Math.floor((sampleCount - 1) / 2))
  if (!Number.isInteger(harmonics) || harmonics < 1 || harmonics > maxHarmonics)
    throw new Error(`Harmonics must be between 1 and ${maxHarmonics} for this sample count.`)
  const fn = compile(expression)
  const values = Array.from({ length: sampleCount }, (_, i) => {
    const value = fn.evaluate({ x: (i / sampleCount - 0.5) * period })
    if (typeof value !== 'number' || !Number.isFinite(value))
      throw new Error(
        `The function is not finite near x = ${((i / sampleCount - 0.5) * period).toPrecision(3)}.`,
      )
    return value
  })
  const mean = values.reduce((sum, value) => sum + value, 0) / sampleCount
  const terms: FourierTerm[] = Array.from({ length: harmonics }, (_, index) => {
    const harmonic = index + 1
    let a = 0,
      b = 0
    for (let i = 0; i < sampleCount; i++) {
      const phase = 2 * Math.PI * harmonic * (i / sampleCount - 0.5)
      a += values[i] * Math.cos(phase)
      b += values[i] * Math.sin(phase)
    }
    a *= 2 / sampleCount
    b *= 2 / sampleCount
    return { harmonic, a, b, amplitude: Math.hypot(a, b) }
  })
  const approximation = (i: number, count: number) => {
    const phase = 2 * Math.PI * (i / sampleCount - 0.5)
    return terms
      .slice(0, count)
      .reduce(
        (sum, term) =>
          sum + term.a * Math.cos(term.harmonic * phase) + term.b * Math.sin(term.harmonic * phase),
        mean,
      )
  }
  const reconstruction = values.map((_, i) => approximation(i, harmonics))
  const errors = terms.map((term) => {
    let sum = 0
    for (let i = 0; i < sampleCount; i++) sum += (values[i] - approximation(i, term.harmonic)) ** 2
    return Math.sqrt(sum / sampleCount)
  })
  return { terms, mean, samples: values, reconstruction, errors, rmsError: errors.at(-1) ?? 0 }
}
