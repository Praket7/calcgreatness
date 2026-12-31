import type { GraphAnnotations, GraphSettings, Bounds } from './types'
import type { Segment } from './draw'
import type { View } from './geometry'
import type { Plot } from './plots'

export interface GraphExportData {
  bounds: Bounds
  settings: GraphSettings
  annotations: GraphAnnotations
  expressions: string[]
}

export function graphExportData(data: GraphExportData) {
  return { format: 'calcgreatness-graph-export', version: 1, exportedAt: new Date().toISOString(), ...data }
}

export function graphSvg(
  view: View,
  segments: Segment[],
  plots: Plot[],
  settings: GraphSettings,
  annotations: GraphAnnotations,
  metadata: GraphExportData,
  raster?: string,
) {
  const esc = (value: string) =>
    value.replace(
      /[&<>"']/g,
      (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!,
    )
  const { width, height, bounds } = view
  const sx = (bounds.xMax - bounds.xMin) / width,
    sy = (bounds.yMax - bounds.yMin) / height
  const nice = (raw: number) => {
    const power = 10 ** Math.floor(Math.log10(raw))
    const n = raw / power
    return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * power
  }
  const stepX = nice(((bounds.xMax - bounds.xMin) * 65) / width),
    stepY = nice(((bounds.yMax - bounds.yMin) * 65) / height)
  const px = (x: number) => (x - bounds.xMin) / sx,
    py = (y: number) => height - (y - bounds.yMin) / sy
  const lines: string[] = []
  const addGrid = (step: number, min: number, max: number, axis: 'x' | 'y', color: string) => {
    const first = Math.ceil(min / step),
      last = Math.floor(max / step)
    if (last - first > 1000) return
    for (let i = first; i <= last; i++) {
      const value = i * step
      if (axis === 'x')
        lines.push(`<line x1="${px(value)}" y1="0" x2="${px(value)}" y2="${height}" stroke="${color}"/>`)
      else lines.push(`<line x1="0" y1="${py(value)}" x2="${width}" y2="${py(value)}" stroke="${color}"/>`)
    }
  }
  if (settings.grid) {
    addGrid(stepX / 5, bounds.xMin, bounds.xMax, 'x', '#f0f1f2')
    addGrid(stepY / 5, bounds.yMin, bounds.yMax, 'y', '#f0f1f2')
    addGrid(stepX, bounds.xMin, bounds.xMax, 'x', '#d8dade')
    addGrid(stepY, bounds.yMin, bounds.yMax, 'y', '#d8dade')
  }
  const axes = settings.axes
    ? `<path d="${bounds.xMin <= 0 && bounds.xMax >= 0 ? `M${px(0)} 0V${height}` : ''} ${bounds.yMin <= 0 && bounds.yMax >= 0 ? `M0 ${py(0)}H${width}` : ''}" stroke="#565b63" stroke-width="1.5" fill="none"/>`
    : ''
  const groups = new Map<string, string[]>()
  for (const segment of segments) {
    const commands = groups.get(segment.color) ?? []
    commands.push(`M${segment.a[0]} ${segment.a[1]}L${segment.b[0]} ${segment.b[1]}`)
    groups.set(segment.color, commands)
  }
  const paths = [...groups]
    .map(([color, commands]) => {
      const rows = plots.filter((plot) => plot.row.color === color)
      const dashed = rows.some((plot) => plot.kind === 'implicit' && ['<', '>', '!='].includes(plot.relation))
      return `<path d="${commands.join('')}" fill="none" stroke="${esc(color)}" stroke-width="2.7" stroke-dasharray="${dashed ? '5 4' : 'none'}" stroke-linecap="round" stroke-linejoin="round"/>`
    })
    .join('')
  const dots = segments
    .filter((segment) => segment.a[0] === segment.b[0] && segment.a[1] === segment.b[1])
    .map(
      (segment) => `<circle cx="${segment.a[0]}" cy="${segment.a[1]}" r="5" fill="${esc(segment.color)}"/>`,
    )
    .join('')
  const labels: string[] = []
  if (settings.numbers) {
    const labelY = Math.max(16, Math.min(height - 7, py(0) + 17)),
      labelX = Math.max(7, Math.min(width - 7, px(0) - 8))
    if (settings.grid || settings.axes) {
      for (let i = Math.ceil(bounds.xMin / stepX); i <= Math.floor(bounds.xMax / stepX) && i < 500; i++)
        if (!(i === 0 && settings.axes))
          labels.push(`<text x="${px(i * stepX)}" y="${labelY}" text-anchor="middle">${i * stepX}</text>`)
      for (let i = Math.ceil(bounds.yMin / stepY); i <= Math.floor(bounds.yMax / stepY) && i < 500; i++)
        if (!(i === 0 && settings.axes))
          labels.push(
            `<text x="${px(0) < 40 ? Math.max(7, px(0) + 8) : labelX}" y="${py(i * stepY)}" text-anchor="${px(0) < 40 ? 'start' : 'end'}" dominant-baseline="middle">${i * stepY}</text>`,
          )
    }
  }
  const annotationSvg =
    annotations.measurements
      .map((item) => {
        const a = annotations.points.find((p) => p.id === item.from),
          b = annotations.points.find((p) => p.id === item.to)
        if (!a || !b) return ''
        const x1 = px(a.x),
          y1 = py(a.y),
          x2 = px(b.x),
          y2 = py(b.y)
        return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#6254db" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 7}" class="annotation">${esc(item.name)}: ${Math.hypot(b.x - a.x, b.y - a.y)}</text>`
      })
      .join('') +
    annotations.points
      .map(
        (p) =>
          `<circle cx="${px(p.x)}" cy="${py(p.y)}" r="5" fill="white" stroke="#6254db" stroke-width="2.5"/><text x="${px(p.x) + 9}" y="${py(p.y) - 8}" class="annotation">${esc(p.name)}</text>`,
      )
      .join('')
  const hasInequality = plots.some(
    (plot) => plot.kind === 'implicit' && plot.relation !== '=' && plot.relation !== '!=',
  )
  const rasterLayer =
    hasInequality && raster ? `<image href="${raster}" width="${width}" height="${height}"/>` : ''
  const serialized = esc(JSON.stringify(graphExportData(metadata)))
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><metadata>${serialized}</metadata><rect width="100%" height="100%" fill="white"/>${rasterLayer}<g stroke-width="1">${lines.join('')}</g>${axes}<g fill="#454951" font-family="Inter,Arial,sans-serif" font-size="13">${labels.join('')}</g><g>${paths}${dots}</g><g class="annotation" fill="#303b52" stroke="white" stroke-width="4" paint-order="stroke" font-family="system-ui,sans-serif" font-size="12" font-weight="600">${annotationSvg}</g></svg>`
}
