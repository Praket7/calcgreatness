import type { Bounds } from './types'
export interface View {
  bounds: Bounds
  width: number
  height: number
}
export const spanX = (b: Bounds) => b.xMax - b.xMin
export const spanY = (b: Bounds) => b.yMax - b.yMin
export function validBounds(b: Bounds): boolean {
  return (
    Object.values(b).every(Number.isFinite) &&
    spanX(b) >= 1e-9 &&
    spanY(b) >= 1e-9 &&
    spanX(b) <= 1e12 &&
    spanY(b) <= 1e12
  )
}
export function fitAspect(b: Bounds, width: number, height: number, enabled: boolean): Bounds {
  if (!enabled || width <= 0 || height <= 0) return b
  const cy = (b.yMin + b.yMax) / 2,
    half = (spanX(b) * height) / width / 2
  return { ...b, yMin: cy - half, yMax: cy + half }
}
export function toPixel(v: View, x: number, y: number): [number, number] {
  return [
    ((x - v.bounds.xMin) / spanX(v.bounds)) * v.width,
    ((v.bounds.yMax - y) / spanY(v.bounds)) * v.height,
  ]
}
export function toWorld(v: View, x: number, y: number): [number, number] {
  return [v.bounds.xMin + (x / v.width) * spanX(v.bounds), v.bounds.yMax - (y / v.height) * spanY(v.bounds)]
}
export function zoomAt(v: View, px: number, py: number, factor: number): Bounds {
  const [x, y] = toWorld(v, px, py),
    b = v.bounds
  return {
    xMin: x + (b.xMin - x) * factor,
    xMax: x + (b.xMax - x) * factor,
    yMin: y + (b.yMin - y) * factor,
    yMax: y + (b.yMax - y) * factor,
  }
}
export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1
  const power = 10 ** Math.floor(Math.log10(raw)),
    n = raw / power
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * power
}
export function tickLabel(n: number): string {
  if (Math.abs(n) < 1e-10) return '0'
  if (Math.abs(n) >= 1e6 || Math.abs(n) < 1e-4)
    return n.toExponential(1).replace(/^-/, '−').replace('e+', 'e')
  return String(Number(n.toPrecision(8))).replace('-', '−')
}
/** Short, finite coordinate window summary for the graph controls. */
export function viewWindowLabel(b: Bounds): string {
  if (!validBounds(b)) return 'View unavailable'
  const short = (n: number) => tickLabel(Number(n.toPrecision(5)))
  return `x ${short(b.xMin)} to ${short(b.xMax)} · y ${short(b.yMin)} to ${short(b.yMax)}`
}
export function nearestOnSegment(
  px: number,
  py: number,
  a: [number, number],
  b: [number, number],
): [number, number, number] {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    d = dx * dx + dy * dy
  const t = d ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / d)) : 0
  const x = a[0] + t * dx,
    y = a[1] + t * dy
  return [Math.hypot(px - x, py - y), x, y]
}
