import { describe, expect, it } from 'vitest'
import { analyzeRationalResidues } from './residues'

describe('rational residue explorer', () => {
  it('finds the residue at a simple pole and evaluates a counterclockwise contour', () => {
    const result = analyzeRationalResidues('1/z', { re: 0, im: 0 }, 1.5)
    expect(result.poles).toHaveLength(1)
    expect(result.poles[0].order).toBe(1)
    expect(result.poles[0].residue.re).toBeCloseTo(1, 5)
    expect(result.poles[0].residue.im).toBeCloseTo(0, 5)
    expect(result.integral.re).toBeCloseTo(0, 5)
    expect(result.integral.im).toBeCloseTo(2 * Math.PI, 5)
  })

  it('detects a repeated pole and returns its zero residue', () => {
    const result = analyzeRationalResidues('1/(z-1)^2', { re: 1, im: 0 }, 0.8)
    expect(result.poles).toHaveLength(1)
    expect(result.poles[0].order).toBe(2)
    expect(result.poles[0].point.re).toBeCloseTo(1, 4)
    expect(result.poles[0].residue.re).toBeCloseTo(0, 4)
    expect(result.poles[0].residue.im).toBeCloseTo(0, 4)
    expect(result.integral.re).toBeCloseTo(0, 4)
    expect(result.integral.im).toBeCloseTo(0, 4)
  })

  it('computes the nonzero residue of a repeated pole from its local contour', () => {
    const result = analyzeRationalResidues('z/(z-1)^2', { re: 1, im: 0 }, 0.8)
    expect(result.poles[0].order).toBe(2)
    expect(result.poles[0].residue.re).toBeCloseTo(1, 4)
    expect(result.poles[0].residue.im).toBeCloseTo(0, 4)
    expect(result.integral.im).toBeCloseTo(2 * Math.PI, 4)
  })

  it('accepts negative integer powers and removes canceled denominator zeros', () => {
    const reciprocalPower = analyzeRationalResidues('z^-1', { re: 0, im: 0 }, 1)
    expect(reciprocalPower.poles).toHaveLength(1)
    expect(reciprocalPower.poles[0].residue.re).toBeCloseTo(1, 5)
    const canceled = analyzeRationalResidues('(z-1)/(z-1)', { re: 0, im: 0 }, 2)
    expect(canceled.poles).toHaveLength(0)
    expect(canceled.integral.re).toBeCloseTo(0, 5)
    expect(canceled.integral.im).toBeCloseTo(0, 5)
  })

  it('handles two simple complex poles and clockwise orientation', () => {
    const result = analyzeRationalResidues('1/(z^2+1)', { re: 0, im: 0 }, 1.5, 'cw')
    expect(result.poles).toHaveLength(2)
    expect(result.enclosed).toBe(2)
    expect(result.integral.re).toBeCloseTo(0, 4)
    expect(result.integral.im).toBeCloseTo(0, 4)
  })

  it('rejects non-rational expressions, excessive degree, and invalid contours', () => {
    expect(() => analyzeRationalResidues('sin(z)', { re: 0, im: 0 }, 1)).toThrow(/rational function/)
    expect(() => analyzeRationalResidues('1/(z^8+1)^2', { re: 0, im: 0 }, 1)).toThrow(/degree is limited/)
    expect(() => analyzeRationalResidues('1/z', { re: 0, im: 0 }, Number.NaN)).toThrow(/finite contour/)
    expect(() => analyzeRationalResidues('1/z', { re: 0, im: 0 }, 0)).toThrow(/finite contour/)
    expect(() => analyzeRationalResidues('1/(z-1)', { re: 0, im: 0 }, 1)).toThrow(/passes through a pole/)
  })
})
