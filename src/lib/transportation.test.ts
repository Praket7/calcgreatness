import { describe, expect, it } from 'vitest'
import { solveTransportation, type TransportationProblem } from './transportation'

const balanced: TransportationProblem = {
  balance: 'auto',
  supply: [20, 30],
  demand: [10, 25, 15],
  costs: [
    [8, 6, 10],
    [9, 12, 13],
  ],
}

describe('transportation optimization', () => {
  it('finds a feasible minimum-cost shipment plan and certifies reduced costs', () => {
    const result = solveTransportation(balanced)
    expect(result.totalCost).toBe(465)
    expect(result.shipments).toEqual([
      [0, 20, 0],
      [10, 5, 15],
    ])
    expect(result.shipments.map((row) => row.reduce((a, b) => a + b, 0))).toEqual([20, 30])
    expect(result.reducedCosts.flat().every((cost) => cost >= -1e-9)).toBe(true)
    expect(result.optimal).toBe(true)
  })

  it('adds a dummy destination when supply exceeds demand', () => {
    const result = solveTransportation({ ...balanced, supply: [25, 30], demand: [10, 25, 15] })
    expect(result.added).toEqual({ type: 'destination', amount: 5 })
    expect(result.balancedDemand).toEqual([10, 25, 15, 5])
    expect(result.shipments[0][3] + result.shipments[1][3]).toBe(5)
    expect(result.optimal).toBe(true)
  })

  it('adds a dummy source when demand exceeds supply', () => {
    const result = solveTransportation({ ...balanced, supply: [10, 20], demand: [10, 25, 15] })
    expect(result.added).toEqual({ type: 'source', amount: 20 })
    expect(result.balancedSupply).toEqual([10, 20, 20])
    expect(result.shipments[2]).toEqual([0, 5, 15])
  })

  it('supports signed route costs and fractional quantities', () => {
    const result = solveTransportation({
      balance: 'require',
      supply: [1.5, 0.5],
      demand: [1, 1],
      costs: [
        [-4, 3],
        [2, -1],
      ],
    })
    expect(result.totalCost).toBe(-3)
    expect(result.optimal).toBe(true)
  })

  it('can reject unbalanced totals and invalid numeric or matrix input', () => {
    expect(() => solveTransportation({ ...balanced, balance: 'require', supply: [1, 1] })).toThrow(
      /unbalanced/i,
    )
    expect(() => solveTransportation({ ...balanced, supply: [-1, 51] })).toThrow(/non-negative/)
    expect(() => solveTransportation({ ...balanced, demand: [10, Infinity, 30] })).toThrow(/finite/)
    expect(() => solveTransportation({ ...balanced, costs: [[1], [2]] })).toThrow(/one cost/)
    expect(() =>
      solveTransportation({
        ...balanced,
        costs: [
          [1, NaN, 3],
          [4, 5, 6],
        ],
      }),
    ).toThrow(/finite/)
    expect(() =>
      solveTransportation({
        ...balanced,
        supply: Array(31).fill(1),
        costs: Array.from({ length: 31 }, () => [1]),
        demand: [31],
      }),
    ).toThrow(/30/)
  })

  it('handles all-zero flow and confirms empty routes have nonnegative reduced cost', () => {
    const result = solveTransportation({
      balance: 'require',
      supply: [0, 0],
      demand: [0, 0],
      costs: [
        [-2, 3],
        [4, 1],
      ],
    })
    expect(result.totalCost).toBe(0)
    expect(result.augmentations).toBe(0)
    expect(result.optimal).toBe(true)
  })

  it('preserves very small but finite quantities', () => {
    const result = solveTransportation({ balance: 'require', supply: [1e-12], demand: [1e-12], costs: [[7]] })
    expect(result.shipments[0][0]).toBeCloseTo(1e-12)
    expect(result.totalCost).toBeCloseTo(7e-12)
  })
})
