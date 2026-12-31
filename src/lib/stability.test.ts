import { describe, expect, it } from 'vitest'
import { amplificationMagnitude, runStabilityReference } from './stability'

describe('stability functions', () => {
  it('matches the expected real-axis stability boundaries', () => {
    expect(amplificationMagnitude('euler', { re: -2, im: 0 })).toBe(1)
    expect(amplificationMagnitude('euler', { re: -2.01, im: 0 })).toBeGreaterThan(1)
    expect(amplificationMagnitude('backward-euler', { re: -100, im: 0 })).toBeLessThan(1)
    expect(amplificationMagnitude('trapezoidal', { re: 0, im: 20 })).toBeCloseTo(1, 12)
  })

  it('tracks exact decay and distinguishes stable from unstable steps', () => {
    const stable = runStabilityReference('euler', 'decay', 0.1, 1, 10)
    expect(stable.stable).toBe(true)
    expect(stable.samples).toHaveLength(11)
    expect(stable.samples[0]).toEqual({ t: 0, exact: 1, numerical: 1 })
    expect(stable.samples.at(-1)?.exact).toBeCloseTo(Math.exp(-1))
    expect(stable.samples.at(-1)?.numerical).toBeCloseTo(0.9 ** 10)
    expect(runStabilityReference('euler', 'decay', 2.1, 1, 4).stable).toBe(false)
  })

  it('uses oscillator phase and validates numeric inputs', () => {
    const oscillator = runStabilityReference('trapezoidal', 'oscillator', 0.1, 2, 5)
    expect(oscillator.z).toEqual({ re: 0, im: 0.2 })
    expect(oscillator.samples.at(-1)?.exact).toBeCloseTo(Math.cos(1))
    expect(() => runStabilityReference('rk4', 'decay', 0, 1, 5)).toThrow(/greater than zero/)
    expect(() => runStabilityReference('rk4', 'decay', 1, 1, 0)).toThrow(/integer step count/)
    expect(() => runStabilityReference('euler', 'decay', 10, 1, 500)).toThrow(/trajectory overflowed/)
  })
})
