import { describe, expect, it } from 'vitest'
import { solveAdaptiveBVP, type ScalarBVP } from './adaptiveBvp'

const poisson: ScalarBVP = {
  diffusion: '1',
  reaction: '0',
  forcing: '2',
  left: 0,
  right: 1,
  leftValue: 0,
  rightValue: 0,
  initialElements: 4,
  refinementRounds: 4,
}

describe('adaptive scalar boundary value solver', () => {
  it('solves a Dirichlet Poisson problem and honors both endpoint values', () => {
    const result = solveAdaptiveBVP({ ...poisson, leftValue: 1, rightValue: 2 }).meshes[0]
    expect(result.nodes[0]).toEqual({ x: 0, value: 1 })
    expect(result.nodes.at(-1)).toEqual({ x: 1, value: 2 })
    expect(result.nodes[2].value).toBeCloseTo(1.75, 10)
    expect(Number.isFinite(result.estimatedError)).toBe(true)
  })

  it('reproduces the quadratic solution at nodes and estimates decreasing error', () => {
    const { meshes } = solveAdaptiveBVP(poisson)
    for (const node of meshes[0].nodes) expect(node.value).toBeCloseTo(node.x * (1 - node.x), 10)
    expect(meshes.length).toBeGreaterThan(1)
    expect(meshes.at(-1)!.estimatedError).toBeLessThan(meshes[0].estimatedError)
    expect(meshes.at(-1)!.elements).toBeGreaterThan(meshes[0].elements)
  })

  it('supports variable positive diffusion, reaction and non-unit domains', () => {
    const result = solveAdaptiveBVP({
      ...poisson,
      diffusion: '1+x',
      reaction: '1',
      forcing: '0',
      left: 2,
      right: 3,
      leftValue: 0,
      rightValue: 1,
      initialElements: 8,
      refinementRounds: 2,
    }).meshes.at(-1)!
    expect(result.nodes[0].x).toBe(2)
    expect(result.nodes.at(-1)!.x).toBe(3)
    expect(result.nodes[0].value).toBe(0)
    expect(result.nodes.at(-1)!.value).toBe(1)
    expect(result.nodes.every((node) => Number.isFinite(node.value))).toBe(true)
  })

  it('rejects invalid ranges, mesh sizes, expressions and nonpositive diffusion', () => {
    expect(() => solveAdaptiveBVP({ ...poisson, right: 0 })).toThrow(/right endpoint/)
    expect(() => solveAdaptiveBVP({ ...poisson, initialElements: 1 })).toThrow(/2 to 128/)
    expect(() => solveAdaptiveBVP({ ...poisson, refinementRounds: 0 })).toThrow(/1 to 7/)
    expect(() => solveAdaptiveBVP({ ...poisson, diffusion: 'unknown(x)' })).toThrow(/not supported/)
    expect(() => solveAdaptiveBVP({ ...poisson, diffusion: '-1' })).toThrow(
      /must be positive at the quadrature points/,
    )
    expect(() => solveAdaptiveBVP({ ...poisson, forcing: 'sqrt(x-2)' })).toThrow(/not finite/)
  })

  it('rejects refinement that can exceed the element budget', () => {
    expect(() => solveAdaptiveBVP({ ...poisson, initialElements: 128, refinementRounds: 4 })).toThrow(
      /1024-element limit/,
    )
  })
})
