import { describe, expect, it } from 'vitest'
import { analyzeGraphSpectrum } from './graphSpectral'
import type { Network } from './graphTheory'

const network = (labels: string[], pairs: [number, number, number][]): Network => ({
  nodes: labels.map((label, index) => ({ id: label, label, x: index, y: 0 })),
  edges: pairs.map(([from, to, weight], index) => ({
    id: `e${index}`,
    from: labels[from]!,
    to: labels[to]!,
    weight,
  })),
})
const closeTo = (actual: number[], expected: number[]) =>
  actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index]!, 9))

describe('graph Laplacian spectrum', () => {
  it('computes the path graph combinatorial spectrum and unit eigenvectors', () => {
    const result = analyzeGraphSpectrum(
      network(
        ['A', 'B', 'C'],
        [
          [0, 1, 1],
          [1, 2, 1],
        ],
      ),
    )
    closeTo(
      result.modes.map((mode) => mode.value),
      [0, 1, 3],
    )
    expect(result.components).toEqual([['A', 'B', 'C']])
    result.modes.forEach((mode) =>
      expect(mode.vector.reduce((sum, value) => sum + value * value, 0)).toBeCloseTo(1, 10),
    )
  })

  it('counts disconnected pieces and isolated nodes as separate components and zero modes', () => {
    const result = analyzeGraphSpectrum(
      network(
        ['A', 'B', 'C', 'D'],
        [
          [0, 1, 2],
          [2, 3, 0],
        ],
      ),
    )
    expect(result.components).toEqual([['A', 'B'], ['C'], ['D']])
    expect(result.modes.filter((mode) => Math.abs(mode.value) < 1e-10)).toHaveLength(3)
    closeTo(
      result.modes.map((mode) => mode.value),
      [0, 0, 0, 4],
    )
  })

  it('computes the normalized spectrum with isolated vertices kept at zero', () => {
    const result = analyzeGraphSpectrum(network(['A', 'B', 'C'], [[0, 1, 7]]), 'normalized')
    closeTo(
      result.modes.map((mode) => mode.value),
      [0, 0, 2],
    )
    expect(result.components).toEqual([['A', 'B'], ['C']])
  })

  it('keeps tiny positive weights relative to their Laplacian scale', () => {
    const result = analyzeGraphSpectrum(network(['A', 'B'], [[0, 1, 1e-200]]))
    closeTo(
      result.modes.map((mode) => mode.value / 1e-200),
      [0, 2],
    )
    expect(result.components).toEqual([['A', 'B']])
  })

  it('rejects malformed, negative, parallel, self, and overflowing connections', () => {
    const base = network(['A', 'B'], [[0, 1, 1]])
    expect(() => analyzeGraphSpectrum({ nodes: [], edges: [] })).toThrow(/at least one node/)
    expect(() => analyzeGraphSpectrum({ ...base, edges: [{ ...base.edges[0]!, weight: -1 }] })).toThrow(
      /non-negative/,
    )
    expect(() => analyzeGraphSpectrum({ ...base, edges: [{ ...base.edges[0]!, to: 'missing' }] })).toThrow(
      /join nodes/,
    )
    expect(() =>
      analyzeGraphSpectrum({ ...base, edges: [...base.edges, { ...base.edges[0]!, id: 'duplicate' }] }),
    ).toThrow(/Parallel/)
    expect(() => analyzeGraphSpectrum({ ...base, edges: [{ ...base.edges[0]!, to: 'A' }] })).toThrow(
      /Self-connections/,
    )
    const overflowing = network(
      ['A', 'B', 'C'],
      [
        [0, 1, Number.MAX_VALUE],
        [1, 2, Number.MAX_VALUE],
      ],
    )
    expect(() => analyzeGraphSpectrum(overflowing)).toThrow(/too large/)
    expect(() => analyzeGraphSpectrum(network(['A', 'B'], [[0, 1, Number.MAX_VALUE]]))).toThrow(
      /finite-precision/,
    )
  })

  it('enforces the documented node limit', () => {
    const large = network(
      Array.from({ length: 81 }, (_, index) => `n${index}`),
      [],
    )
    expect(() => analyzeGraphSpectrum(large)).toThrow(/up to 80 nodes/)
  })
})
