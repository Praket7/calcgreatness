import { describe, expect, it } from 'vitest'
import { simulateMarkovChain, stationaryDistribution, validateTransitionMatrix } from './markov'

describe('Markov chain workbench math', () => {
  it('validates a square stochastic matrix with finite, bounded rows', () => {
    expect(
      validateTransitionMatrix([
        [0.7, 0.3],
        [0.2, 0.8],
      ]),
    ).toEqual([])
    expect(
      validateTransitionMatrix([
        [0.4, 0.4],
        [0, 1],
      ])[0],
    ).toMatch(/sums to/)
    expect(
      validateTransitionMatrix([
        [1, 0, 0],
        [0, 1, 0],
      ])[0],
    ).toMatch(/contain 2 probabilities/)
    expect(
      validateTransitionMatrix([
        [1.2, -0.2],
        [0, 1],
      ])[0],
    ).toMatch(/from 0 to 1/)
    expect(
      validateTransitionMatrix([
        [Number.NaN, 0],
        [0, 1],
      ])[0],
    ).toMatch(/non-finite/)
  })

  it('solves a unique stationary distribution including periodic chains', () => {
    const distribution = stationaryDistribution([
      [0.7, 0.3],
      [0.2, 0.8],
    ])!
    expect(distribution[0]).toBeCloseTo(0.4)
    expect(distribution[1]).toBeCloseTo(0.6)
    expect(
      stationaryDistribution([
        [0, 1],
        [1, 0],
      ]),
    ).toEqual([0.5, 0.5])
    expect(
      stationaryDistribution([
        [1, 0],
        [0, 1],
      ]),
    ).toBeNull()
  })

  it('replays a seeded run exactly and records the initial state', () => {
    const matrix = [
      [0.7, 0.3],
      [0.2, 0.8],
    ]
    const first = simulateMarkovChain(matrix, 0, 100, 42)
    expect(simulateMarkovChain(matrix, 0, 100, 42)).toEqual(first)
    expect(first.states).toHaveLength(101)
    expect(first.counts.reduce((sum, count) => sum + count, 0)).toBe(101)
    expect(simulateMarkovChain(matrix, 1, 100, 42)).not.toEqual(first)
  })

  it('rejects invalid simulation inputs', () => {
    expect(() =>
      simulateMarkovChain(
        [
          [0.3, 0.3],
          [0, 1],
        ],
        0,
        10,
        2,
      ),
    ).toThrow(/sums to/)
    expect(() => simulateMarkovChain([[1]], 2, 10, 2)).toThrow(/starting state/)
    expect(() => simulateMarkovChain([[1]], 0, 0, 2)).toThrow(/Steps must/)
    expect(() => simulateMarkovChain([[1]], 0, 10, -1)).toThrow(/Seed must/)
  })
})
