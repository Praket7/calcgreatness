import type { Plot } from './plots'
import type { GraphSettings } from './types'
import { type View, toPixel, toWorld, spanX, spanY, niceStep, tickLabel } from './geometry'

export interface Segment {
  a: [number, number]
  b: [number, number]
  color: string
  rowId: string
}
type Point = [number, number]
export const MAX_IMPLICIT_CELLS_PER_FRAME = 250_000
export function implicitGridResolution(
  width: number,
  height: number,
  implicitPlots: number,
): { columns: number; rows: number } {
  if (width <= 0 || height <= 0) return { columns: 0, rows: 0 }
  const columns = Math.ceil(width / 7),
    rows = Math.ceil(height / 7)
  if (implicitPlots <= 0 || columns * rows * implicitPlots <= MAX_IMPLICIT_CELLS_PER_FRAME)
    return { columns, rows }
  const targetPerPlot = Math.max(1, Math.floor(MAX_IMPLICIT_CELLS_PER_FRAME / implicitPlots))
  const boundedColumns = Math.max(1, Math.floor(Math.sqrt((targetPerPlot * width) / height)))
  return { columns: boundedColumns, rows: Math.max(1, Math.floor(targetPerPlot / boundedColumns)) }
}
export function cellCrossings(points: Point[], values: number[]): Point[] {
  if (values.every((value) => value === 0)) return []
  const cross: Point[] = []
  const add = (point: Point) => {
    if (!cross.some(([x, y]) => x === point[0] && y === point[1])) cross.push(point)
  }
  for (let k = 0; k < 4; k++) {
    const l = (k + 1) % 4,
      a = values[k],
      b = values[l]
    if (a === 0 && b === 0) {
      add(points[k])
      add(points[l])
    } else if (a === 0) add(points[k])
    else if (b === 0) add(points[l])
    else if (a < 0 !== b < 0) {
      const t = a / (a - b)
      add([
        points[k][0] + t * (points[l][0] - points[k][0]),
        points[k][1] + t * (points[l][1] - points[k][1]),
      ])
    }
  }
  return cross
}
function grid(ctx: CanvasRenderingContext2D, v: View, settings: GraphSettings) {
  const { width: w, height: h, bounds: b } = v
  const sx = niceStep((spanX(b) * 65) / w),
    sy = niceStep((spanY(b) * 65) / h)
  const [ox, oy] = toPixel(v, 0, 0)
  function lines(stepX: number, stepY: number, color: string) {
    ctx.beginPath()
    ctx.strokeStyle = color
    ctx.lineWidth = 1
    const x0 = Math.ceil(b.xMin / stepX),
      x1 = Math.floor(b.xMax / stepX)
    const y0 = Math.ceil(b.yMin / stepY),
      y1 = Math.floor(b.yMax / stepY)
    if (x1 - x0 < 1000)
      for (let i = x0; i <= x1; i++) {
        const x = Math.round(toPixel(v, i * stepX, 0)[0]) + 0.5
        ctx.moveTo(x, 0)
        ctx.lineTo(x, h)
      }
    if (y1 - y0 < 1000)
      for (let i = y0; i <= y1; i++) {
        const y = Math.round(toPixel(v, 0, i * stepY)[1]) + 0.5
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
      }
    ctx.stroke()
  }
  if (settings.grid) {
    lines(sx / 5, sy / 5, '#f0f1f2')
    lines(sx, sy, '#d8dade')
  }
  if (settings.axes) {
    ctx.beginPath()
    ctx.strokeStyle = '#565b63'
    ctx.lineWidth = 1.5
    if (ox >= 0 && ox <= w) {
      ctx.moveTo(ox, 0)
      ctx.lineTo(ox, h)
    }
    if (oy >= 0 && oy <= h) {
      ctx.moveTo(0, oy)
      ctx.lineTo(w, oy)
    }
    ctx.stroke()
  }
  if (settings.numbers && (settings.axes || settings.grid)) {
    ctx.font = '13px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    ctx.fillStyle = '#454951'
    const labelY = Math.max(16, Math.min(h - 7, oy + 17))
    const labelX = Math.max(7, Math.min(w - 7, ox - 8))
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    const x0 = Math.ceil(b.xMin / sx),
      x1 = Math.floor(b.xMax / sx)
    if (x1 - x0 < 500)
      for (let i = x0; i <= x1; i++) {
        if (i === 0 && settings.axes) continue
        const x = toPixel(v, i * sx, 0)[0]
        if (x > 13 && x < w - 13) ctx.fillText(tickLabel(i * sx), x, labelY)
      }
    ctx.textAlign = ox < 40 ? 'left' : 'right'
    ctx.textBaseline = 'middle'
    const y0 = Math.ceil(b.yMin / sy),
      y1 = Math.floor(b.yMax / sy)
    if (y1 - y0 < 500)
      for (let i = y0; i <= y1; i++) {
        if (i === 0 && settings.axes) continue
        const y = toPixel(v, 0, i * sy)[1]
        if (y > 9 && y < h - 9) ctx.fillText(tickLabel(i * sy), ox < 40 ? Math.max(7, ox + 8) : labelX, y)
      }
    if (settings.axes && ox > 25 && ox < w - 10 && oy > 10 && oy < h - 18) {
      ctx.textAlign = 'right'
      ctx.textBaseline = 'top'
      ctx.fillText('0', ox - 7, oy + 5)
    }
  }
}
// Clip a triangle against the zero level set for shaded inequalities.
function fillTriangle(ctx: CanvasRenderingContext2D, points: Point[], values: number[], positive: boolean) {
  const out: Point[] = []
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3,
      a = points[i],
      b = points[j],
      va = values[i],
      vb = values[j]
    const ina = positive ? va >= 0 : va <= 0,
      inb = positive ? vb >= 0 : vb <= 0
    if (ina) out.push(a)
    if (ina !== inb) {
      const t = va / (va - vb)
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
    }
  }
  if (out.length < 3) return
  ctx.moveTo(...out[0])
  for (const p of out.slice(1)) ctx.lineTo(...p)
  ctx.closePath()
}
export function drawGraph(
  ctx: CanvasRenderingContext2D,
  v: View,
  plots: Plot[],
  settings: GraphSettings,
): Segment[] {
  const { width: w, height: h, bounds: b } = v,
    segments: Segment[] = []
  const implicitCount = plots.reduce((count, plot) => count + (plot.kind === 'implicit' ? 1 : 0), 0)
  const implicitResolution = implicitGridResolution(w, h, implicitCount)
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  grid(ctx, v, settings)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  ctx.clip()
  for (const plot of plots) {
    ctx.strokeStyle = plot.row.color
    ctx.fillStyle = plot.row.color
    ctx.lineWidth = 2.7
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.setLineDash([])
    const record = (a: Point, z: Point) =>
      segments.push({ a, b: z, color: plot.row.color, rowId: plot.row.id })
    if (plot.kind === 'points') {
      for (const [x, y] of plot.points) {
        const p = toPixel(v, x, y)
        if (p[0] < -6 || p[0] > w + 6 || p[1] < -6 || p[1] > h + 6) continue
        ctx.beginPath()
        ctx.arc(...p, 5, 0, Math.PI * 2)
        ctx.fill()
        record(p, p)
      }
      continue
    }
    if (plot.kind === 'vertical') {
      const x = toPixel(v, plot.x, 0)[0]
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
      record([x, 0], [x, h])
      continue
    }
    if (plot.kind === 'implicit') {
      const { columns: nx, rows: ny } = implicitResolution,
        stepX = w / nx,
        stepY = h / ny
      const vals: number[][] = []
      for (let j = 0; j <= ny; j++) {
        const line: number[] = []
        for (let i = 0; i <= nx; i++) {
          const [x, y] = toWorld(v, i * stepX, j * stepY)
          line.push(plot.fn(x, y))
        }
        vals.push(line)
      }
      const shaded = plot.relation !== '=' && plot.relation !== '!='
      if (shaded || plot.relation === '!=')
        ctx.setLineDash(
          plot.relation === '<' || plot.relation === '>' || plot.relation === '!=' ? [5, 4] : [],
        )
      const lines: [Point, Point][] = []
      if (shaded) ctx.beginPath()
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const p: Point[] = [
            [i * stepX, j * stepY],
            [(i + 1) * stepX, j * stepY],
            [(i + 1) * stepX, (j + 1) * stepY],
            [i * stepX, (j + 1) * stepY],
          ]
          const f = [vals[j][i], vals[j][i + 1], vals[j + 1][i + 1], vals[j + 1][i]]
          if (!f.every(Number.isFinite)) continue
          if (shaded) {
            const pos = plot.relation === '>' || plot.relation === '>='
            fillTriangle(ctx, [p[0], p[1], p[2]], [f[0], f[1], f[2]], pos)
            fillTriangle(ctx, [p[0], p[2], p[3]], [f[0], f[2], f[3]], pos)
          }
          const cross = cellCrossings(p, f)
          if (cross.length === 2) lines.push([cross[0], cross[1]])
          if (cross.length === 4) {
            const [cx, cy] = toWorld(v, (p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2)
            const center = plot.fn(cx, cy)
            if (!Number.isFinite(center)) continue
            if (center < 0 === f[0] < 0) lines.push([cross[0], cross[1]], [cross[2], cross[3]])
            else lines.push([cross[0], cross[3]], [cross[1], cross[2]])
          }
        }
      if (shaded) {
        ctx.globalAlpha = 0.16
        ctx.fill()
        ctx.globalAlpha = 1
      }
      ctx.beginPath()
      for (const [a, z] of lines) {
        ctx.moveTo(...a)
        ctx.lineTo(...z)
        record(a, z)
      }
      ctx.stroke()
      continue
    }
    ctx.beginPath()
    let previous: Point | null = null
    const count = plot.kind === 'explicit' ? Math.min(5000, Math.ceil(w * 1.5)) : 1600
    for (let i = 0; i <= count; i++) {
      let x: number, y: number
      if (plot.kind === 'explicit') {
        x = b.xMin + (spanX(b) * i) / count
        y = plot.fn(x)
        if (!plot.valid(x, y)) {
          previous = null
          continue
        }
      } else {
        const t = plot.min + ((plot.max - plot.min) * i) / count
        ;[x, y] = plot.fn(t)
      }
      const p = toPixel(v, x, y)
      if (
        !Number.isFinite(p[0]) ||
        !Number.isFinite(p[1]) ||
        Math.abs(p[0]) > w * 20 ||
        Math.abs(p[1]) > h * 20
      ) {
        previous = null
        continue
      }
      if (previous && Math.hypot(p[0] - previous[0], p[1] - previous[1]) < Math.max(w, h) * 0.35) {
        ctx.lineTo(...p)
        record(previous, p)
      } else ctx.moveTo(...p)
      previous = p
    }
    ctx.stroke()
    if (plot.kind === 'parametric') {
      const [x, y] = plot.fn(Math.max(plot.min, Math.min(plot.max, plot.parameter)))
      const p = toPixel(v, x, y)
      if (
        Number.isFinite(p[0]) &&
        Number.isFinite(p[1]) &&
        p[0] >= -8 &&
        p[0] <= w + 8 &&
        p[1] >= -8 &&
        p[1] <= h + 8
      ) {
        ctx.beginPath()
        ctx.arc(p[0], p[1], 5, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.arc(p[0], p[1], 8, 0, Math.PI * 2)
        ctx.strokeStyle = plot.row.color
        ctx.lineWidth = 1.5
        ctx.stroke()
        record(p, p)
      }
    }
  }
  ctx.restore()
  return segments
}
