export type SignalKind = 'sine' | 'two-tone' | 'square'
export type WindowKind = 'rectangular' | 'hann' | 'hamming'

export interface SignalComponent {
  frequency: number
  amplitude: number
}
export interface SpectrumBin {
  frequency: number
  amplitude: number
}

export function signalComponents(kind: SignalKind, frequency: number): SignalComponent[] {
  if (kind === 'two-tone')
    return [
      { frequency, amplitude: 1 },
      { frequency: frequency * 1.7, amplitude: 0.55 },
    ]
  if (kind === 'square')
    return Array.from({ length: 12 }, (_, index) => ({
      frequency: frequency * (index * 2 + 1),
      amplitude: 1 / (index * 2 + 1),
    }))
  return [{ frequency, amplitude: 1 }]
}

export function windowCoefficient(kind: WindowKind, index: number, length: number): number {
  if (kind === 'rectangular' || length <= 1) return 1
  const phase = (2 * Math.PI * index) / (length - 1)
  return kind === 'hann' ? 0.5 * (1 - Math.cos(phase)) : 0.54 - 0.46 * Math.cos(phase)
}

export function sampleSignal(
  kind: SignalKind,
  frequency: number,
  sampleRate: number,
  length: number,
): number[] {
  const components = signalComponents(kind, frequency)
  return Array.from({ length }, (_, index) =>
    components.reduce(
      (sum, component) =>
        sum + component.amplitude * Math.sin((2 * Math.PI * component.frequency * index) / sampleRate),
      0,
    ),
  )
}

export function fftSpectrum(
  samples: number[],
  sampleRate: number,
  window: WindowKind = 'rectangular',
): SpectrumBin[] {
  const n = samples.length
  if (n < 2 || (n & (n - 1)) !== 0) throw new Error('Sample count must be a power of two.')
  if (!(sampleRate > 0) || !Number.isFinite(sampleRate)) throw new Error('Sample rate must be positive.')
  if (samples.some((value) => !Number.isFinite(value)))
    throw new Error('FFT input must contain only finite samples.')

  const real = samples.map((value, index) => value * windowCoefficient(window, index, n))
  const imag = Array<number>(n).fill(0)
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[real[i], real[j]] = [real[j], real[i]]
      ;[imag[i], imag[j]] = [imag[j], imag[i]]
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (-2 * Math.PI) / size
    const stepReal = Math.cos(angle),
      stepImag = Math.sin(angle)
    for (let start = 0; start < n; start += size) {
      let twiddleReal = 1,
        twiddleImag = 0
      for (let offset = 0; offset < size / 2; offset++) {
        const even = start + offset,
          odd = even + size / 2
        const oddReal = real[odd] * twiddleReal - imag[odd] * twiddleImag
        const oddImag = real[odd] * twiddleImag + imag[odd] * twiddleReal
        real[odd] = real[even] - oddReal
        imag[odd] = imag[even] - oddImag
        real[even] += oddReal
        imag[even] += oddImag
        ;[twiddleReal, twiddleImag] = [
          twiddleReal * stepReal - twiddleImag * stepImag,
          twiddleReal * stepImag + twiddleImag * stepReal,
        ]
      }
    }
  }
  const gain = samples.reduce((sum, _, index) => sum + windowCoefficient(window, index, n), 0) / n
  if (!(gain > 0) || !Number.isFinite(gain))
    throw new Error('Choose a window with positive coherent gain for this sample count.')
  const spectrum = Array.from({ length: n / 2 + 1 }, (_, index) => ({
    frequency: (index * sampleRate) / n,
    amplitude: (Math.hypot(real[index], imag[index]) / (n * gain)) * (index === 0 || index === n / 2 ? 1 : 2),
  }))
  if (spectrum.some((bin) => !Number.isFinite(bin.frequency) || !Number.isFinite(bin.amplitude)))
    throw new Error('The spectrum overflowed; use smaller sample magnitudes.')
  return spectrum
}

export function aliasedFrequency(frequency: number, sampleRate: number): number {
  const wrapped = ((frequency % sampleRate) + sampleRate) % sampleRate
  return wrapped > sampleRate / 2 ? sampleRate - wrapped : wrapped
}
