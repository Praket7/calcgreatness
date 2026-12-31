import { describe, it, expect } from 'vitest'
import { labResult } from './scientificLab'
import { catalog } from './labCatalog'
const solve = (k: number, ...args: string[]) => labResult(k, args.length ? args : catalog[k][3].split('|'))
describe('Scientific lab', () => {
  it('evaluates every example and produces finite diagrams', () => {
    catalog.forEach((_, i) => {
      const r = solve(i)
      expect(r.value.length).toBeGreaterThan(0)
      expect(r.figure?.lines.flat(2).every(Number.isFinite) ?? true).toBe(true)
    })
  })
  it('handles negative exponents and shared factors', () => {
    expect(solve(0).value).toBe('11')
    expect(solve(0, '-2', '3', '5').value).toBe('2')
    expect(() => solve(0, '2', '-1', '4')).toThrow()
    expect(solve(1).value).toBe('23 (mod 105)')
    expect(solve(1, '2,4', '4,6').value).toBe('10 (mod 12)')
    expect(() => solve(1, '1,2', '4,6')).toThrow()
  })
  it('checks exact identities', () => {
    expect(solve(2).value).toBe('22 partitions')
    expect(solve(3).value).toBe('x^2 − 2x − 11')
    expect(solve(3, '1', '2', '9').value).toBe('x − 7')
    expect(solve(4).value).toBe('x^4 − x^2 + 1')
    expect(solve(5).value.endsWith('377, 610')).toBe(true)
  })
  it('agrees with known special values', () => {
    expect(+solve(6, '0', '1').value).toBeCloseTo(0.76519768656, 9)
    expect(+solve(7, '1.5707963267948966', '.5').value).toBeCloseTo(1.854074677, 8)
    expect(+solve(8, '-0.5').value).toBeCloseTo(-2 * Math.sqrt(Math.PI), 8)
    expect(() => solve(8, '-2')).toThrow()
    expect(+solve(9, '2', '0').value).toBe(-0.5)
    expect(+solve(10, '2', '1').value).toBe(2)
    expect(+solve(11, '2', '1', '0').value).toBe(3)
    expect(+solve(12).value).toBeCloseTo(2 * Math.log(2), 9)
    expect(+solve(13).value).toBeCloseTo(Math.PI ** 2 / 6, 8)
    expect(+solve(14).value).toBeCloseTo(Math.PI ** 2 / 12 - Math.log(2) ** 2 / 2, 9)
    expect(() => solve(14, '1', '1')).toThrow()
  })
  it('uses orientation and respects known flows', () => {
    expect(solve(15).figure!.lines[0][0]).toEqual([expect.closeTo(0, 10), expect.closeTo(2, 10)])
    expect(solve(16).value).toContain('≈ 1')
    expect(+solve(17).value).toBeCloseTo(2 * Math.PI, 4)
    expect(+solve(17, '2*x', '2*y', 't', 't', '1', '0').value).toBeCloseTo(-2)
    expect(solve(18).value).toBe('Flux ≈ 1')
    expect(solve(18).notes[0]).toContain('1.73205')
    expect(solve(18, 'u', 'v', '0', '0', '0', '1', '1,0', '0,1').value).toBe('Flux ≈ -1')
    expect(+solve(19).value.split('≈ ')[1]).toBeCloseTo(Math.exp(-6), 6)
    expect(() => solve(19, 'y', '1', '0', '1', '.1')).toThrow()
  })
})
describe('reference checks at the edges of the supported domains', () => {
  it('matches a known complete elliptic integral near the parameter limit', () => {
    expect(+solve(7, String(Math.PI / 2), '0.99').value).toBeCloseTo(3.695637362989874, 8)
  })
  it('checks small partition counts and weighted orthogonality', () => {
    for (const [i, count] of [1, 2, 3, 5, 7, 11, 15, 22, 30, 42].entries())
      expect(solve(2, String(i + 1), '1').notes).toHaveLength(count)
    for (const k of [10, 11])
      expect(Math.abs(Number(solve(k).notes[1].split('≈ ')[1].split(' ·')[0]))).toBeLessThan(1e-8)
  })
  it('rejects unsupported series and oversized inputs', () => {
    expect(() => solve(12, '1', '1', '2', '1.1')).toThrow()
    expect(() => solve(13, '1')).toThrow()
    expect(() => solve(4, '101')).toThrow()
    expect(() => solve(17, '1'.repeat(141), '1', 't', 't', '0', '1')).toThrow()
  })
  it('converges for forward and backward propagation', () => {
    const error = (tol: string) =>
      Math.abs(Number(solve(19, 'y', '0', '1', '4', tol).value.split('≈ ')[1]) - Math.exp(4))
    expect(error('1e-9')).toBeLessThan(error('0.01'))
    expect(+solve(19, 'y', '2', String(Math.exp(2)), '0', '1e-9').value.split('≈ ')[1]).toBeCloseTo(1, 7)
  })
})
