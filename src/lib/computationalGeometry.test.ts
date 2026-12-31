import { describe, expect, it } from 'vitest'
import {
  convexHull,
  geometryPointFromCanvas,
  polygonIntersections,
  segmentIntersections,
  triangulate,
} from './computationalGeometry'

describe('computational geometry degeneracies', () => {
  it('maps pointer coordinates through centered aspect-preserving plot bounds', () => {
    const squareViewport = { left: 0, top: 0, width: 480, height: 480 }
    expect(geometryPointFromCanvas(240, 240, squareViewport)).toEqual({ x: 0, y: 0 })
    expect(geometryPointFromCanvas(240, 48, squareViewport)).toEqual({ x: 0, y: 10 })
    expect(geometryPointFromCanvas(0, 240, squareViewport)).toEqual({ x: -10, y: 0 })
    expect(geometryPointFromCanvas(480, 240, squareViewport)).toEqual({ x: 10, y: 0 })
    expect(geometryPointFromCanvas(240, 432, squareViewport)).toEqual({ x: 0, y: -10 })
  })
  it('deduplicates points and returns only extreme collinear hull points', () => {
    expect(
      convexHull([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
      ]),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 2, y: 0 },
    ])
    expect(convexHull([{ x: 1, y: 1 }])).toEqual([{ x: 1, y: 1 }])
  })
  it('finds proper, endpoint, and overlapping segment intersections once', () => {
    expect(segmentIntersections({ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }, { x: 2, y: 0 })).toEqual([
      { x: 1, y: 1 },
    ])
    expect(segmentIntersections({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 })).toEqual([
      { x: 1, y: 0 },
    ])
    expect(segmentIntersections({ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 })).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ])
  })
  it('finds polygon edge intersections without duplicate vertices', () => {
    expect(
      polygonIntersections(
        [
          { x: 0, y: 0 },
          { x: 2, y: 0 },
          { x: 2, y: 2 },
          { x: 0, y: 2 },
        ],
        [
          { x: 1, y: -1 },
          { x: 3, y: -1 },
          { x: 3, y: 1 },
          { x: 1, y: 1 },
        ],
      ),
    ).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 1 },
    ])
  })
  it('triangulates non-collinear points and safely rejects collinear input', () => {
    expect(
      triangulate([
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 0, y: 2 },
        { x: 1, y: 1 },
      ]),
    ).toHaveLength(2)
    expect(
      triangulate([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
      ]),
    ).toEqual([])
    expect(
      triangulate([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
        { x: 0, y: 0 },
      ]),
    ).toHaveLength(2)
  })
})
