import { compileExpression, numeric } from './math'
import type { Evaluator, Scope } from './math'

export interface SurfaceDomain {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
}
export interface SurfacePoint {
  x: number
  y: number
  z: number
}
export interface ProjectedPoint {
  x: number
  y: number
  depth: number
}

export function validSurfaceDomain(domain: SurfaceDomain): boolean {
  return (
    Object.values(domain).every(Number.isFinite) &&
    domain.xMax > domain.xMin &&
    domain.yMax > domain.yMin &&
    domain.xMax - domain.xMin <= 1e6 &&
    domain.yMax - domain.yMin <= 1e6
  )
}

export function compileSurface(source: string): (x: number, y: number) => number {
  const evaluator: Evaluator = compileExpression(source)
  const scope: Scope = {}
  return (x, y) => {
    try {
      return numeric(evaluator({ ...scope, x, y }))
    } catch {
      return NaN
    }
  }
}

export function projectSurfacePoint(
  point: SurfacePoint,
  width: number,
  height: number,
  yaw: number,
  pitch: number,
  zoom: number,
): ProjectedPoint {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  const rx = point.x * cy - point.y * sy
  const ry = point.x * sy + point.y * cy
  const rz = point.z * cp - ry * sp
  const depth = point.z * sp + ry * cp
  const scale = Math.min(width, height) * 0.34 * zoom
  return { x: width / 2 + rx * scale, y: height * 0.55 - rz * scale, depth }
}

export function sampleSurface(
  fn: (x: number, y: number) => number,
  domain: SurfaceDomain,
  segments = 32,
): (SurfacePoint | null)[][] {
  const grid: (SurfacePoint | null)[][] = []
  for (let j = 0; j <= segments; j++) {
    const y = domain.yMin + ((domain.yMax - domain.yMin) * j) / segments
    const row: (SurfacePoint | null)[] = []
    for (let i = 0; i <= segments; i++) {
      const x = domain.xMin + ((domain.xMax - domain.xMin) * i) / segments
      const z = fn(x, y)
      row.push(Number.isFinite(z) && Math.abs(z) < 1e6 ? { x, y, z } : null)
    }
    grid.push(row)
  }
  return grid
}
