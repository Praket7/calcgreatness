import { describe, expect, it } from 'vitest'
import { differentiateExpression } from './automaticDifferentiation'

describe('automatic differentiation', () => {
  it('matches forward, reverse, and finite differences for a nonlinear expression', () => {
    const result = differentiateExpression('sin(x) * x^2 + exp(x)', 0.7, 1e-5)
    const expected = Math.cos(0.7) * 0.7 ** 2 + 2 * 0.7 * Math.sin(0.7) + Math.exp(0.7)
    expect(result.value).toBeCloseTo(Math.sin(0.7) * 0.7 ** 2 + Math.exp(0.7), 12)
    expect(result.forward).toBeCloseTo(expected, 10)
    expect(result.reverse).toBeCloseTo(expected, 10)
    expect(result.finiteDifference).toBeCloseTo(expected, 8)
    expect(result.graph.at(-1)?.adjoint).toBe(1)
  })
  it('accumulates reverse contributions when the input is shared in the DAG', () => {
    const result = differentiateExpression('x*x + x', 3)
    expect(result.forward).toBeCloseTo(7)
    expect(result.reverse).toBeCloseTo(7)
    expect(result.graph.filter((node) => node.operation === 'input')).toHaveLength(3)
  })
  it('supports constant powers and common unary functions', () => {
    expect(differentiateExpression('sqrt(x) + log(x) + abs(x)', 4).forward).toBeCloseTo(1.5)
    expect(differentiateExpression('ln(x) + pi + e', 2).forward).toBeCloseTo(0.5)
    expect(differentiateExpression('x^0', 0).forward).toBe(0)
  })
  it('rejects invalid input, unsupported symbols, and nondifferentiable or invalid domains', () => {
    expect(() => differentiateExpression('', 1)).toThrow(/Enter a function/)
    expect(() => differentiateExpression('x+y', 1)).toThrow(/Unsupported variable/)
    expect(() => differentiateExpression('abs(x)', 0)).toThrow(/not finite/)
    expect(() => differentiateExpression('sqrt(x)', 0)).toThrow(/not finite/)
    expect(() => differentiateExpression('x', 1, 0)).toThrow(/step/)
  })
})
