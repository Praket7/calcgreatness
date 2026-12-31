import { describe, expect, it } from 'vitest'
import {
  evaluatePolynomial,
  parseConstraint,
  parsePolynomial,
  sampleFeasibleRegion,
  solveUnivariate,
} from './constraintExplorer'

describe('polynomial constraint explorer', () => {
  it('parses and evaluates bounded polynomial arithmetic', () => {
    expect(evaluatePolynomial(parsePolynomial('(x - 1)^2 + y^2'), 3, 2)).toBe(8)
    expect(() => parsePolynomial('sin(x)')).toThrow(/Unsupported character/)
    expect(() => parsePolynomial('x^7')).toThrow(/whole numbers/)
    expect(() => parsePolynomial('x*y', 'x')).toThrow(/Only x/)
  })

  it('validates comparison syntax and finite bounded numbers', () => {
    expect(parseConstraint('x^2 + y^2 <= 9')).toMatchObject({ relation: '<=', bound: 9 })
    expect(() => parseConstraint('x^2 + y^2')).toThrow(/comparison/)
    expect(() => parseConstraint('x > Infinity')).toThrow(/finite number/)
  })

  it('samples only points satisfying every region condition', () => {
    const cells = sampleFeasibleRegion(
      [parseConstraint('x^2+y^2 <= 1'), parseConstraint('x >= 0')],
      { xMin: -2, xMax: 2, yMin: -2, yMax: 2 },
      20,
      20,
    )
    expect(cells.inside).toBeGreaterThan(0)
    expect(cells.inside).toBeLessThan(200)
    expect(cells.cells).toHaveLength(400)
    expect(() => sampleFeasibleRegion([], { xMin: 2, xMax: 1, yMin: -1, yMax: 1 })).toThrow(/increasing/)
  })

  it('returns exact interval forms for linear and quadratic inequalities', () => {
    expect(solveUnivariate([parseConstraint('x^2 - 2 <= 0')], -5, 5).intervals).toEqual([
      '((0 − √(8))/2, (0 + √(8))/2)',
    ])
    expect(solveUnivariate([parseConstraint('(x - 1)^2 <= 0')], -5, 5).intervals).toEqual(['[1, 1]'])
    expect(solveUnivariate([parseConstraint('x^2 + 1 < 0')], -5, 5).intervals).toEqual(['∅'])
    expect(() => solveUnivariate([parseConstraint('x^3 < 0')])).toThrow(/degree 0, 1, or 2/)
  })

  it('intersects multiple conditions and preserves open or closed endpoints', () => {
    const result = solveUnivariate([parseConstraint('x >= 0'), parseConstraint('x < 2')], -4, 4)
    expect(result.intervals).toEqual(['[0, 2)'])
  })
})
