import { describe, expect, it } from 'vitest'
import { exploreLimit } from './limits'

describe('one-sided limit explorer', () => {
  it('cancels a rational hole and reports the removable limit exactly', () => {
    const result = exploreLimit('(x^2 - 1) / (x - 1)', 1)
    expect(result.classification).toBe('Removable discontinuity')
    expect(result.left).toMatchObject({ kind: 'finite', value: 2, display: '2', exact: true })
    expect(result.right).toMatchObject({ kind: 'finite', value: 2, display: '2', exact: true })
    expect(result.reasoning.join(' ')).toContain('cancel 1 factor')
  })

  it('identifies both signs of a simple rational pole', () => {
    const result = exploreLimit('1 / (x - 2)', 2)
    expect(result.classification).toBe('Pole')
    expect(result.left).toMatchObject({ kind: 'infinite', sign: -1, exact: true })
    expect(result.right).toMatchObject({ kind: 'infinite', sign: 1, exact: true })
  })

  it('recognizes negative integer powers as rational poles', () => {
    const result = exploreLimit('x^-1', 0)
    expect(result.classification).toBe('Pole')
    expect(result.left).toMatchObject({ kind: 'infinite', sign: -1, exact: true })
    expect(result.right).toMatchObject({ kind: 'infinite', sign: 1, exact: true })
  })

  it('estimates an elementary finite limit and labels it numerical', () => {
    const result = exploreLimit('sin(x) / x', 0)
    expect(result.left.kind).toBe('finite')
    expect(result.right.kind).toBe('finite')
    expect(result.left).toMatchObject({ exact: false, value: expect.closeTo(1, 5) })
    expect(result.classification).toBe('Estimated removable discontinuity')
  })

  it('does not claim a limit for an oscillatory expression', () => {
    const result = exploreLimit('sin(1 / x)', 0)
    expect(result.classification).toBe('Not determined')
    expect(result.left.kind).toBe('inconclusive')
    expect(result.right.kind).toBe('inconclusive')
  })

  it('rejects unsupported variables and non-finite approach points', () => {
    expect(() => exploreLimit('x + y', 0)).toThrow('Variable “y” is not supported')
    expect(() => exploreLimit('x', Infinity)).toThrow('finite number')
  })
})
