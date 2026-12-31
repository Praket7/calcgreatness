import { describe, expect, it } from 'vitest'
import { integrateSymbolically } from './symbolicIntegration'
import { compileExpression } from './math'

function verifies(source: string) {
  const result = integrateSymbolically(source)
  const original = compileExpression(source, [], ['x'])
  const derived = compileExpression(result.derivative, [], ['x'])
  for (const x of [-1.7, -0.63, 0.41, 1.29, 2.3]) {
    const a = Number(original({ x })),
      b = Number(derived({ x }))
    if (Number.isFinite(a) && Number.isFinite(b)) expect(b).toBeCloseTo(a, 7)
  }
  return result
}

describe('symbolic integration', () => {
  it('integrates polynomial terms and verifies by differentiating', () => {
    const result = verifies('3*x^2 + 2*x + 1')
    expect(result.antiderivative).toContain('x)^3')
    expect(result.derivative).toBeTruthy()
  })

  it('integrates supported functions of linear expressions', () => {
    expect(verifies('sin(2*x + 1)').antiderivative).toContain('-cos')
    expect(verifies('exp(3*x)').antiderivative).toContain('exp(3 * x)')
  })

  it('reports exclusions for logarithmic antiderivatives', () => {
    const result = verifies('1/x')
    expect(result.antiderivative).toContain('log(abs(x))')
    expect(result.assumptions).toContain('x ≠ 0')
  })

  it('rejects unsupported products, functions, symbols, and empty input', () => {
    expect(() => integrateSymbolically('x*sin(x)')).toThrow(/outside this integration subset/)
    expect(() => integrateSymbolically('tan(x)')).toThrow(/Supported functions/)
    expect(() => integrateSymbolically('x+y')).toThrow(/undefined/)
    expect(() => integrateSymbolically('   ')).toThrow(/at most 512 characters/)
  })

  it('requires x and rejects non-finite or oversized inputs', () => {
    expect(() => integrateSymbolically('5')).toThrow(/Use x/)
    expect(() => integrateSymbolically('x'.repeat(513))).toThrow(/512 characters/)
  })
})
