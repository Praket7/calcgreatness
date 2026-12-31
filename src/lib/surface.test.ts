import { describe, expect, it } from 'vitest'
import { compileSurface, projectSurfacePoint, sampleSurface, validSurfaceDomain } from './surface'

describe('3D surface evaluation', () => {
  it('evaluates supported expressions with x and y values', () => {
    expect(compileSurface('x^2 + 2*y')(3, 4)).toBe(17)
    expect(compileSurface('sin(pi/2)')(0, 0)).toBeCloseTo(1)
  })

  it('uses the restricted expression compiler and safely marks invalid samples', () => {
    expect(() => compileSurface('process.exit()')).toThrow()
    expect(compileSurface('unknown+x')(2, 3)).toBeNaN()
    expect(compileSurface('1/(x-y)')(2, 2)).toBeNaN()
  })

  it('accepts only finite increasing domains with bounded spans', () => {
    expect(validSurfaceDomain({ xMin: -5, xMax: 5, yMin: -3, yMax: 3 })).toBe(true)
    expect(validSurfaceDomain({ xMin: 2, xMax: 2, yMin: -1, yMax: 1 })).toBe(false)
    expect(validSurfaceDomain({ xMin: 0, xMax: Infinity, yMin: 0, yMax: 1 })).toBe(false)
    expect(validSurfaceDomain({ xMin: -1e7, xMax: 1e7, yMin: 0, yMax: 1 })).toBe(false)
  })

  it('samples a rectangular grid and represents singularities as gaps', () => {
    const grid = sampleSurface((x, y) => 1 / (x - y), { xMin: 0, xMax: 1, yMin: 0, yMax: 1 }, 2)
    expect(grid).toHaveLength(3)
    expect(grid[0][0]).toBeNull()
    expect(grid[0][2]).toEqual({ x: 1, y: 0, z: 1 })
  })

  it('projects the origin to the camera center and responds to orbit angles', () => {
    expect(projectSurfacePoint({ x: 0, y: 0, z: 0 }, 400, 300, 0, 0, 1)).toMatchObject({ x: 200, y: 165 })
    expect(projectSurfacePoint({ x: 1, y: 0, z: 0 }, 400, 300, 0, 0, 1).x).not.toBe(
      projectSurfacePoint({ x: 1, y: 0, z: 0 }, 400, 300, Math.PI / 2, 0, 1).x,
    )
  })
})
