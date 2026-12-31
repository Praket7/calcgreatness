import { describe, expect, it } from 'vitest'
import { solveLinearRecurrence } from './linearRecurrence'

describe('exact linear recurrence solver', () => {
  it('finds repeated roots, expands the characteristic polynomial, and checks the generating function against iteration', () => {
    const result = solveLinearRecurrence('(x-1)^2', ['0', '1'], 8)
    expect(result.roots).toEqual([{ value: '1', multiplicity: 2 }])
    expect(result.characteristic).toEqual(['1', '-2', '1'])
    expect(result.terms).toEqual(['0', '1', '2', '3', '4', '5', '6', '7'])
    expect(result.generatingNumerator).toEqual(['0', '1'])
    expect(result.generatingFunctionMatches).toBe(true)
  })

  it('preserves rational initial values and supports distinct rational roots', () => {
    const result = solveLinearRecurrence('(x-1/2)*(x+1)', ['1/3', '1/6'], 5)
    expect(result.roots).toEqual([
      { value: '1/2', multiplicity: 1 },
      { value: '-1', multiplicity: 1 },
    ])
    expect(result.characteristic).toEqual(['1', '1/2', '-1/2'])
    expect(result.terms).toEqual(['1/3', '1/6', '1/12', '1/24', '1/48'])
    expect(result.generatingNumerator).toEqual(['1/3', '1/3'])
    expect(result.generatingFunctionMatches).toBe(true)
  })

  it('rejects malformed polynomials, wrong initial counts, and out-of-bound requests', () => {
    expect(() => solveLinearRecurrence('x^2-2*x+1', ['0', '1'], 4)).toThrow('Use factors like')
    expect(() => solveLinearRecurrence('(x-1)^2', ['1'], 4)).toThrow('exactly 2 initial values')
    expect(() => solveLinearRecurrence('(x-1)', ['1'], 101)).toThrow('from 1 to 100')
    expect(() => solveLinearRecurrence('(x-1)', ['1/0'], 2)).toThrow('denominator cannot be zero')
  })
})
