export interface Point2 {
  x: number
  y: number
}
export interface Triangle {
  a: Point2
  b: Point2
  c: Point2
}

/** Map a pointer in an SVG viewport to the centered, aspect-preserving 20×20 plot. */
export function geometryPointFromCanvas(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): Point2 {
  if (
    ![clientX, clientY, rect.left, rect.top, rect.width, rect.height].every(Number.isFinite) ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    throw new Error('The geometry plot has no measurable area.')
  }
  const scale = Math.min(rect.width / 600, rect.height / 480)
  const drawnWidth = 600 * scale
  const drawnHeight = 480 * scale
  const offsetX = (rect.width - drawnWidth) / 2
  const offsetY = (rect.height - drawnHeight) / 2
  const x = ((clientX - rect.left - offsetX) / drawnWidth) * 20 - 10
  const y = 10 - ((clientY - rect.top - offsetY) / drawnHeight) * 20
  return { x: Math.max(-10, Math.min(10, x)), y: Math.max(-10, Math.min(10, y)) }
}

const same = (a: Point2, b: Point2) => a.x === b.x && a.y === b.y
export function uniquePoints(points: Point2[]): Point2[] {
  const seen = new Set<string>()
  return points.filter(
    (p) =>
      Number.isFinite(p.x) &&
      Number.isFinite(p.y) &&
      !seen.has(`${p.x},${p.y}`) &&
      !!seen.add(`${p.x},${p.y}`),
  )
}
export function orientation(a: Point2, b: Point2, c: Point2): number {
  const value = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  const scale = Math.max(
    1,
    Math.abs(b.x - a.x),
    Math.abs(b.y - a.y),
    Math.abs(c.x - a.x),
    Math.abs(c.y - a.y),
  )
  return Math.abs(value) <= Number.EPSILON * 32 * scale * scale ? 0 : Math.sign(value)
}
export function convexHull(input: Point2[]): Point2[] {
  const points = uniquePoints(input).sort((a, b) => a.x - b.x || a.y - b.y)
  if (points.length <= 2) return points
  const lower: Point2[] = [],
    upper: Point2[] = []
  for (const p of points) {
    while (lower.length >= 2 && orientation(lower.at(-2)!, lower.at(-1)!, p) <= 0) lower.pop()
    lower.push(p)
  }
  for (const p of [...points].reverse()) {
    while (upper.length >= 2 && orientation(upper.at(-2)!, upper.at(-1)!, p) <= 0) upper.pop()
    upper.push(p)
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}
const onSegment = (p: Point2, a: Point2, b: Point2) =>
  orientation(a, b, p) === 0 &&
  p.x >= Math.min(a.x, b.x) - 1e-12 &&
  p.x <= Math.max(a.x, b.x) + 1e-12 &&
  p.y >= Math.min(a.y, b.y) - 1e-12 &&
  p.y <= Math.max(a.y, b.y) + 1e-12
export function segmentIntersections(a: Point2, b: Point2, c: Point2, d: Point2): Point2[] {
  const abx = b.x - a.x,
    aby = b.y - a.y,
    cdx = d.x - c.x,
    cdy = d.y - c.y,
    denom = abx * cdy - aby * cdx
  const cross = (x: number, y: number, u: number, v: number) => x * v - y * u
  const qx = c.x - a.x,
    qy = c.y - a.y
  if (
    Math.abs(denom) <=
    Number.EPSILON * 32 * Math.max(1, Math.abs(abx), Math.abs(aby), Math.abs(cdx), Math.abs(cdy)) ** 2
  ) {
    if (orientation(a, b, c) !== 0) return []
    return [a, b, c, d].filter(
      (p, i, all) => onSegment(p, a, b) && onSegment(p, c, d) && all.findIndex((q) => same(q, p)) === i,
    )
  }
  const t = cross(qx, qy, cdx, cdy) / denom,
    u = cross(qx, qy, abx, aby) / denom
  if (t < -1e-12 || t > 1 + 1e-12 || u < -1e-12 || u > 1 + 1e-12) return []
  return [{ x: a.x + t * abx, y: a.y + t * aby }]
}
export function polygonIntersections(first: Point2[], second: Point2[]): Point2[] {
  if (first.length < 2 || second.length < 2) return []
  const hits: Point2[] = []
  for (let i = 0; i < first.length; i++)
    for (let j = 0; j < second.length; j++) {
      for (const hit of segmentIntersections(
        first[i]!,
        first[(i + 1) % first.length]!,
        second[j]!,
        second[(j + 1) % second.length]!,
      ))
        if (!hits.some((p) => Math.hypot(p.x - hit.x, p.y - hit.y) < 1e-10)) hits.push(hit)
    }
  return hits.sort((a, b) => a.x - b.x || a.y - b.y)
}
function inCircle(p: Point2, a: Point2, b: Point2, c: Point2): boolean {
  const ax = a.x - p.x,
    ay = a.y - p.y,
    bx = b.x - p.x,
    by = b.y - p.y,
    cx = c.x - p.x,
    cy = c.y - p.y
  const det =
    (ax * ax + ay * ay) * (bx * cy - by * cx) -
    (bx * bx + by * by) * (ax * cy - ay * cx) +
    (cx * cx + cy * cy) * (ax * by - ay * bx)
  const sign = orientation(a, b, c)
  return sign * det > Number.EPSILON * 64 * Math.max(1, Math.abs(det))
}
export function triangulate(pointsInput: Point2[]): Triangle[] {
  const points = uniquePoints(pointsInput).sort((a, b) => a.x - b.x || a.y - b.y)
  if (points.length < 3 || points.every((p) => orientation(points[0]!, points[1]!, p) === 0)) return []
  const minX = Math.min(...points.map((p) => p.x)),
    maxX = Math.max(...points.map((p) => p.x)),
    minY = Math.min(...points.map((p) => p.y)),
    maxY = Math.max(...points.map((p) => p.y))
  const span = Math.max(maxX - minX, maxY - minY)
  if (!Number.isFinite(span) || span === 0) return []
  const mid = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }
  const all = [
    ...points,
    { x: mid.x - 32 * span, y: mid.y - 16 * span },
    { x: mid.x, y: mid.y + 32 * span },
    { x: mid.x + 32 * span, y: mid.y - 16 * span },
  ]
  const n = points.length
  let tris: [[number, number, number]] | [number, number, number][] = [[n, n + 1, n + 2]]
  for (let i = 0; i < n; i++) {
    const bad = tris.filter(([a, b, c]) => inCircle(all[i]!, all[a]!, all[b]!, all[c]!)),
      edges = new Map<string, [number, number, number]>()
    for (const [a, b, c] of bad)
      for (const [u, v] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        const key = u < v ? `${u}:${v}` : `${v}:${u}`,
          entry = edges.get(key)
        edges.set(key, [u, v, (entry?.[2] ?? 0) + 1])
      }
    tris = tris.filter((t) => !bad.includes(t))
    for (const [a, b, count] of edges.values())
      if (count === 1 && orientation(all[a]!, all[b]!, all[i]!) !== 0)
        tris.push(orientation(all[a]!, all[b]!, all[i]!) > 0 ? [a, b, i] : [b, a, i])
  }
  return tris
    .filter(([a, b, c]) => a < n && b < n && c < n)
    .map(([a, b, c]) => ({ a: all[a]!, b: all[b]!, c: all[c]! }))
}
