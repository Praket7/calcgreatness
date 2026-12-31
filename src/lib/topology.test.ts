import { describe, expect, it } from 'vitest'
import { analyzeSimplicialComplex, rankMod2 } from './topology'

describe('simplicial complex analysis over F2', () => {
  it('computes an unfilled triangle circle', () => {
    const result = analyzeSimplicialComplex('A B\nB C\nA C')
    expect(result.simplices.map((items) => items.length)).toEqual([3, 3])
    expect(result.bettiNumbers).toEqual([1, 1])
    expect(result.eulerCharacteristic).toBe(0)
    expect(result.boundaries[0].rank).toBe(2)
  })

  it('computes the filled triangle disk', () => {
    const result = analyzeSimplicialComplex('A B C')
    expect(result.simplices.map((items) => items.length)).toEqual([3, 3, 1])
    expect(result.bettiNumbers).toEqual([1, 0, 0])
    expect(result.eulerCharacteristic).toBe(1)
  })

  it('counts disconnected components and closes each facet under faces', () => {
    const result = analyzeSimplicialComplex('A B\nC D')
    expect(result.bettiNumbers).toEqual([2, 0])
    expect(result.vertexCount).toBe(4)
    expect(result.simplices[0].map((simplex) => simplex[0])).toEqual(['A', 'B', 'C', 'D'])
  })

  it('rejects duplicate vertices, over-dimensional simplices, and too many vertices', () => {
    expect(() => analyzeSimplicialComplex('A A')).toThrow(/repeats/)
    expect(() => analyzeSimplicialComplex('A B C D E')).toThrow(/dimension 3/)
    expect(() => analyzeSimplicialComplex('A\nB\nC\nD\nE\nF\nG\nH\nI\nJ\nK')).toThrow(/10 distinct/)
  })

  it('computes binary matrix rank with row swaps and dependent rows', () => {
    expect(
      rankMod2([
        [0, 1, 1],
        [1, 0, 1],
        [1, 1, 0],
      ]),
    ).toBe(2)
    expect(
      rankMod2([
        [1, 0],
        [1, 0],
        [0, 0],
      ]),
    ).toBe(1)
  })

  it('satisfies boundary composed with boundary equals zero', () => {
    const result = analyzeSimplicialComplex('A B C\nA B D\nA C D\nB C D')
    const [d1, d2] = result.boundaries
    for (let row = 0; row < d1.values.length; row += 1) {
      for (let column = 0; column < d2.values[0].length; column += 1) {
        const composition = d1.values[row].reduce(
          (sum, value, middle) => sum ^ (value & d2.values[middle][column]),
          0,
        )
        expect(composition).toBe(0)
      }
    }
    expect(result.bettiNumbers).toEqual([1, 0, 1])
  })
})
