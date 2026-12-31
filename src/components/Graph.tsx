import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Home, Minus, Plus, Settings2, X, Crosshair, Ruler, Trash2, Download } from 'lucide-react'
import { drawGraph, type Segment } from '../lib/draw'
import {
  fitAspect,
  nearestOnSegment,
  toPixel,
  toWorld,
  validBounds,
  viewWindowLabel,
  zoomAt,
  type View,
} from '../lib/geometry'
import type { Plot } from '../lib/plots'
import { DEFAULT_BOUNDS, type Bounds, type GraphAnnotations, type GraphSettings } from '../lib/types'
import { graphExportData, graphSvg, type GraphExportData } from '../lib/graphExport'

interface Props {
  plots: Plot[]
  bounds: Bounds
  settings: GraphSettings
  annotations: GraphAnnotations
  onBounds: (b: Bounds) => void
  onSettings: (s: GraphSettings) => void
  onAnnotations: (annotations: GraphAnnotations) => void
}
export interface GraphHandle {
  exportImage: (scale?: number) => void
  exportSvg: () => void
  exportSettings: () => void
  reset: () => void
}
type Trace = { px: number; py: number; x: number; y: number; color: string }
function pretty(n: number) {
  return String(Number(n.toPrecision(6))).replace('-', '−')
}

export const Graph = forwardRef<GraphHandle, Props>(function Graph(
  { plots, bounds, settings, annotations, onBounds, onSettings, onAnnotations },
  ref,
) {
  const host = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  const segments = useRef<Segment[]>([])
  const [size, setSize] = useState({ width: 800, height: 600 })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportScale, setExportScale] = useState(3)
  const [trace, setTrace] = useState<Trace | null>(null)
  const [pinned, setPinned] = useState<Trace | null>(null)
  const [announcement, setAnnouncement] = useState('Graph ready.')
  const [dragging, setDragging] = useState(false)
  const [draft, setDraft] = useState<Bounds>(bounds)
  const [boundsError, setBoundsError] = useState('')
  const [annotationsOpen, setAnnotationsOpen] = useState(false)
  const [annotating, setAnnotating] = useState(false)
  const [pointName, setPointName] = useState('')
  const [measurementName, setMeasurementName] = useState('Distance')
  const [fromPoint, setFromPoint] = useState('')
  const [toPoint, setToPoint] = useState('')
  const drag = useRef<{ x: number; y: number; view: View; moved: boolean } | null>(null)
  const pointers = useRef(new Map<number, [number, number]>())
  const pinch = useRef<{ distance: number; view: View } | null>(null)
  const effective = useMemo(
    () => fitAspect(bounds, size.width, size.height, settings.aspect),
    [bounds, size, settings.aspect],
  )
  const view = useMemo(() => ({ ...size, bounds: effective }), [size, effective])
  const latest = useRef({ view, onBounds })
  latest.current = { view, onBounds }
  const reset = useCallback(() => {
    onBounds({ ...DEFAULT_BOUNDS })
    setPinned(null)
    setTrace(null)
  }, [onBounds])
  const exportData = (): GraphExportData => ({
    bounds: effective,
    settings,
    annotations,
    expressions: plots.map((plot) => plot.row.expr),
  })
  const saveBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob),
      link = document.createElement('a')
    link.download = filename
    link.href = url
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const renderExportCanvas = (scale: number) => {
    const output = document.createElement('canvas'),
      width = Math.max(1, Math.round(size.width * scale)),
      height = Math.max(1, Math.round(size.height * scale))
    output.width = width
    output.height = height
    const ctx = output.getContext('2d')
    if (!ctx) return null
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    const exportView = { ...view, width: width / scale, height: height / scale }
    drawGraph(ctx, exportView, plots, settings)
    ctx.save()
    for (const item of annotations.measurements) {
      const from = annotations.points.find((point) => point.id === item.from),
        to = annotations.points.find((point) => point.id === item.to)
      if (!from || !to) continue
      const [x1, y1] = toPixel(exportView, from.x, from.y),
        [x2, y2] = toPixel(exportView, to.x, to.y)
      ctx.beginPath()
      ctx.setLineDash([5, 4])
      ctx.strokeStyle = '#6254db'
      ctx.lineWidth = 1.5
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.font = '600 11px ui-monospace, monospace'
      ctx.textAlign = 'center'
      ctx.lineWidth = 4
      ctx.strokeStyle = '#fff'
      ctx.fillStyle = '#303b52'
      const label = `${item.name}: ${pretty(Math.hypot(to.x - from.x, to.y - from.y))}`
      ctx.strokeText(label, (x1 + x2) / 2, (y1 + y2) / 2 - 7)
      ctx.fillText(label, (x1 + x2) / 2, (y1 + y2) / 2 - 7)
    }
    for (const point of annotations.points) {
      const [x, y] = toPixel(exportView, point.x, point.y)
      ctx.beginPath()
      ctx.arc(x, y, 5, 0, Math.PI * 2)
      ctx.fillStyle = '#fff'
      ctx.fill()
      ctx.strokeStyle = '#6254db'
      ctx.lineWidth = 2.5
      ctx.stroke()
      ctx.font = '600 12px system-ui,sans-serif'
      ctx.lineWidth = 4
      ctx.strokeStyle = '#fff'
      ctx.fillStyle = '#303b52'
      ctx.strokeText(point.name, x + 9, y - 8)
      ctx.fillText(point.name, x + 9, y - 8)
    }
    ctx.restore()
    return output
  }
  const downloadImage = (scale = 1) => {
    const output = renderExportCanvas(scale)
    if (!output) return
    output.toBlob((blob) => {
      if (blob) saveBlob(blob, `calcgreatness-graph-${scale}x.png`)
    }, 'image/png')
  }
  const downloadSvg = () => {
    const exportView = { ...view, width: size.width, height: size.height },
      output = renderExportCanvas(1),
      helper = document.createElement('canvas')
    helper.width = size.width
    helper.height = size.height
    const ctx = helper.getContext('2d')
    const segments = ctx ? drawGraph(ctx, exportView, plots, settings) : []
    saveBlob(
      new Blob(
        [
          graphSvg(
            exportView,
            segments,
            plots,
            settings,
            annotations,
            exportData(),
            output?.toDataURL('image/png'),
          ),
        ],
        { type: 'image/svg+xml;charset=utf-8' },
      ),
      'calcgreatness-graph.svg',
    )
  }
  const downloadSettings = () =>
    saveBlob(
      new Blob([JSON.stringify(graphExportData(exportData()), null, 2)], { type: 'application/json' }),
      'calcgreatness-graph-settings.json',
    )
  useImperativeHandle(
    ref,
    () => ({
      reset,
      exportImage: downloadImage,
      exportSvg: downloadSvg,
      exportSettings: downloadSettings,
    }),
    [reset, downloadImage, downloadSvg, downloadSettings],
  )
  useEffect(() => {
    if (!host.current) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setSize({ width, height })
    })
    observer.observe(host.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!settingsOpen && !annotationsOpen && !exportOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setSettingsOpen(false)
      setAnnotationsOpen(false)
      setExportOpen(false)
      setAnnotating(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [settingsOpen, annotationsOpen, exportOpen])
  useEffect(() => {
    const el = canvas.current,
      ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const frame = requestAnimationFrame(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      el.width = Math.round(size.width * dpr)
      el.height = Math.round(size.height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      segments.current = drawGraph(ctx, view, plots, settings)
      setTrace(null)
      setPinned(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [view, plots, settings, size])
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect(),
        v = latest.current.view
      const factor = Math.exp(Math.max(-0.6, Math.min(0.6, e.deltaY * 0.0015)))
      const b = zoomAt(v, e.clientX - r.left, e.clientY - r.top, factor)
      if (validBounds(b)) latest.current.onBounds(b)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  const nearest = (x: number, y: number): Trace | null => {
    let best = 14,
      hit: Trace | null = null
    for (const seg of segments.current) {
      const [d, px, py] = nearestOnSegment(x, y, seg.a, seg.b)
      if (d < best) {
        best = d
        const [wx, wy] = toWorld(view, px, py)
        hit = { px, py, x: wx, y: wy, color: seg.color }
      }
    }
    return hit
  }
  const zoom = (factor: number) => {
    const b = zoomAt(view, view.width / 2, view.height / 2, factor)
    if (validBounds(b)) onBounds(b)
  }
  const panTo = (b: Bounds) => {
    if (validBounds(b)) onBounds(b)
  }
  const addAnnotation = (x: number, y: number) => {
    if (annotations.points.length >= 100) {
      setAnnouncement('The graph can contain at most 100 annotated points.')
      return
    }
    const name = pointName.trim() || `Point ${annotations.points.length + 1}`
    const point = { id: crypto.randomUUID(), name: name.slice(0, 60), x, y }
    onAnnotations({ ...annotations, points: [...annotations.points, point] })
    setPointName('')
    setAnnotating(false)
    setAnnouncement(`${point.name} added at x ${pretty(x)}, y ${pretty(y)}.`)
  }
  const updatePoint = (id: string, name: string) =>
    onAnnotations({
      ...annotations,
      points: annotations.points.map((point) => (point.id === id ? { ...point, name } : point)),
    })
  const removePoint = (id: string) => {
    onAnnotations({
      points: annotations.points.filter((point) => point.id !== id),
      measurements: annotations.measurements.filter((item) => item.from !== id && item.to !== id),
    })
    if (fromPoint === id) setFromPoint('')
    if (toPoint === id) setToPoint('')
  }
  const addMeasurement = () => {
    if (!fromPoint || !toPoint || fromPoint === toPoint || annotations.measurements.length >= 100) return
    const item = {
      id: crypto.randomUUID(),
      name: measurementName.trim().slice(0, 60) || 'Distance',
      from: fromPoint,
      to: toPoint,
    }
    onAnnotations({ ...annotations, measurements: [...annotations.measurements, item] })
  }
  const position = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const distance = () => {
    const p = [...pointers.current.values()]
    return p.length >= 2 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0
  }
  const shown = pinned || trace
  const graphLabel = `Interactive coordinate graph. Current window: x ${pretty(effective.xMin)} to ${pretty(effective.xMax)}, y ${pretty(effective.yMin)} to ${pretty(effective.yMax)}. Focus the graph and use arrow keys to pan, plus or equals to zoom in, minus to zoom out, and Home to reset. Click the graph or press Enter or Space to inspect the curve nearest the graph center.`
  const windowLabel = viewWindowLabel(effective)
  return (
    <div className="graph-host" ref={host}>
      <canvas
        ref={canvas}
        className={dragging ? 'graph-canvas dragging' : 'graph-canvas'}
        tabIndex={0}
        role="application"
        aria-label={graphLabel}
        onPointerDown={(e) => {
          const p = position(e)
          pointers.current.set(e.pointerId, p)
          e.currentTarget.setPointerCapture(e.pointerId)
          if (pointers.current.size === 2) {
            pinch.current = { distance: distance(), view }
            drag.current = null
            return
          }
          drag.current = { x: p[0], y: p[1], view, moved: false }
          setDragging(true)
        }}
        onPointerMove={(e) => {
          const [x, y] = position(e)
          if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, [x, y])
          if (pinch.current && pointers.current.size >= 2) {
            const p = [...pointers.current.values()],
              dist = distance()
            if (dist > 0 && pinch.current.distance > 0) {
              const b = zoomAt(
                pinch.current.view,
                (p[0][0] + p[1][0]) / 2,
                (p[0][1] + p[1][1]) / 2,
                pinch.current.distance / dist,
              )
              if (validBounds(b)) onBounds(b)
            }
            return
          }
          const d = drag.current
          if (d) {
            const dx = x - d.x,
              dy = y - d.y
            if (Math.hypot(dx, dy) > 3) d.moved = true
            if (d.moved) {
              const b = d.view.bounds,
                sx = (dx / d.view.width) * (b.xMax - b.xMin),
                sy = (dy / d.view.height) * (b.yMax - b.yMin)
              panTo({ xMin: b.xMin - sx, xMax: b.xMax - sx, yMin: b.yMin + sy, yMax: b.yMax + sy })
            }
          } else if (!pinned) setTrace(nearest(x, y))
        }}
        onPointerUp={(e) => {
          const p = position(e),
            d = drag.current
          if (d && !d.moved && !pinch.current && annotating) {
            const [x, y] = toWorld(view, ...p)
            addAnnotation(x, y)
          } else if (d && !d.moved && !pinch.current) {
            const hit = nearest(...p)
            setPinned((old) => (old ? null : hit))
            setAnnouncement(
              hit
                ? `Selected graph point: x ${pretty(hit.x)}, y ${pretty(hit.y)}.`
                : 'Point inspection cleared.',
            )
          }
          const wasPinching = !!pinch.current
          pointers.current.delete(e.pointerId)
          pinch.current = null
          if (wasPinching && pointers.current.size === 1) {
            const [x, y] = [...pointers.current.values()][0]
            drag.current = { x, y, view: latest.current.view, moved: false }
            setDragging(true)
            return
          }
          drag.current = null
          setDragging(false)
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId)
          drag.current = null
          pinch.current = null
          setDragging(false)
        }}
        onPointerLeave={() => setTrace(null)}
        onKeyDown={(e) => {
          const key = e.key,
            b = view.bounds,
            dx = (b.xMax - b.xMin) * 0.1,
            dy = (b.yMax - b.yMin) * 0.1
          if (
            ['+', '=', '-', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'Enter', ' '].includes(
              key,
            )
          )
            e.preventDefault()
          if (key === 'Enter' || key === ' ') {
            if (annotating) {
              const [x, y] = toWorld(view, view.width / 2, view.height / 2)
              addAnnotation(x, y)
              return
            }
            const hit = nearest(view.width / 2, view.height / 2)
            setPinned(hit)
            setTrace(null)
            setAnnouncement(
              hit
                ? `Selected graph point: x ${pretty(hit.x)}, y ${pretty(hit.y)}.`
                : 'No graph point near the center. Point inspection cleared.',
            )
          }
          if (key === '+' || key === '=') {
            zoom(0.8)
            setAnnouncement('Zoomed in.')
          }
          if (key === '-') {
            zoom(1.25)
            setAnnouncement('Zoomed out.')
          }
          if (key === 'Home') {
            reset()
            setAnnouncement('Default graph view restored.')
          }
          if (key === 'Home' || key === '+' || key === '=' || key === '-' || key.startsWith('Arrow')) {
            setPinned(null)
            setTrace(null)
          }
          if (key.startsWith('Arrow')) {
            const x = key === 'ArrowLeft' ? -dx : key === 'ArrowRight' ? dx : 0
            const y = key === 'ArrowDown' ? -dy : key === 'ArrowUp' ? dy : 0
            panTo({ xMin: b.xMin + x, xMax: b.xMax + x, yMin: b.yMin + y, yMax: b.yMax + y })
            setAnnouncement(
              `Panned graph. Window: x ${pretty(b.xMin + x)} to ${pretty(b.xMax + x)}, y ${pretty(b.yMin + y)} to ${pretty(b.yMax + y)}.`,
            )
          }
        }}
      />
      <div
        className="sr-only"
        role="status"
        aria-label="Graph navigation"
        aria-live="polite"
        aria-atomic="true"
      >
        {announcement}
      </div>
      <svg className="annotation-layer" viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
        {annotations.measurements.map((item) => {
          const from = annotations.points.find((point) => point.id === item.from),
            to = annotations.points.find((point) => point.id === item.to)
          if (!from || !to) return null
          const [x1, y1] = toPixel(view, from.x, from.y),
            [x2, y2] = toPixel(view, to.x, to.y)
          return (
            <g key={item.id}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} className="annotation-measure-line" />
              <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 7} className="annotation-measure-label">
                {item.name}: {pretty(Math.hypot(to.x - from.x, to.y - from.y))}
              </text>
            </g>
          )
        })}
        {annotations.points.map((point, index) => {
          const [x, y] = toPixel(view, point.x, point.y)
          return (
            <g key={point.id}>
              <circle cx={x} cy={y} r="5" className="annotation-point" />
              <text x={x + 9} y={y - 8} className="annotation-point-label">
                {point.name}
              </text>
            </g>
          )
        })}
      </svg>
      <div className="graph-controls">
        <button
          className={annotationsOpen ? 'graph-control active' : 'graph-control'}
          title="Graph annotations"
          aria-label="Graph annotations"
          aria-expanded={annotationsOpen}
          onClick={() => {
            setAnnotationsOpen((value) => !value)
            setSettingsOpen(false)
          }}
        >
          <Ruler size={20} />
        </button>
        <button
          className={settingsOpen ? 'graph-control active' : 'graph-control'}
          title="Graph settings"
          aria-label="Graph settings"
          aria-expanded={settingsOpen}
          onClick={() => {
            setSettingsOpen(!settingsOpen)
            setDraft(effective)
            setBoundsError('')
          }}
        >
          <Settings2 size={21} />
        </button>
        <button
          className={exportOpen ? 'graph-control active' : 'graph-control'}
          title="Export graph"
          aria-label="Export graph"
          aria-expanded={exportOpen}
          onClick={() => {
            setExportOpen((value) => !value)
            setSettingsOpen(false)
            setAnnotationsOpen(false)
          }}
        >
          <Download size={19} />
        </button>
        <div className="zoom-controls">
          <button className="graph-control" title="Zoom in" aria-label="Zoom in" onClick={() => zoom(0.8)}>
            <Plus size={22} />
          </button>
          <button className="graph-control" title="Zoom out" aria-label="Zoom out" onClick={() => zoom(1.25)}>
            <Minus size={22} />
          </button>
          <button className="graph-control" title="Default view" aria-label="Default view" onClick={reset}>
            <Home size={20} />
          </button>
        </div>
      </div>
      <div className="graph-view-readout" aria-live="off" aria-label={`Visible graph window: ${windowLabel}`}>
        <span className="graph-view-dot" aria-hidden="true" />
        <span>{windowLabel}</span>
      </div>
      {exportOpen && (
        <section className="settings-popover export-popover" aria-label="Export graph">
          <div className="popover-title">
            <strong>Export graph</strong>
            <button
              className="icon-button"
              aria-label="Close export settings"
              onClick={() => setExportOpen(false)}
            >
              <X size={17} />
            </button>
          </div>
          <label className="export-resolution">
            PNG resolution
            <select value={exportScale} onChange={(e) => setExportScale(Number(e.target.value))}>
              <option value={1}>1× · on-screen size</option>
              <option value={2}>2× · high resolution</option>
              <option value={3}>3× · print ready</option>
              <option value={4}>4× · maximum detail</option>
            </select>
          </label>
          <button className="small-primary" onClick={() => downloadImage(exportScale)}>
            Download PNG
          </button>
          <button className="small-secondary" onClick={downloadSvg}>
            Download SVG
          </button>
          <button className="small-secondary" onClick={downloadSettings}>
            Download settings JSON
          </button>
          <p className="export-note">
            Exports preserve the current window, graph options, equations, and annotations. Inequality fills
            in SVG use a raster layer.
          </p>
        </section>
      )}
      {annotationsOpen && (
        <section className="annotations-popover" aria-label="Graph annotations">
          <div className="popover-title">
            <strong>Annotations</strong>
            <button
              className="icon-button"
              aria-label="Close annotations"
              onClick={() => {
                setAnnotationsOpen(false)
                setAnnotating(false)
              }}
            >
              <X size={17} />
            </button>
          </div>
          <p className="annotation-help">Add named points, then measure between any two.</p>
          <div className="annotation-add-row">
            <input
              aria-label="New point name"
              placeholder={`Point ${annotations.points.length + 1}`}
              maxLength={60}
              value={pointName}
              onChange={(e) => setPointName(e.target.value)}
            />
            <button
              disabled={annotations.points.length >= 100}
              className={annotating ? 'small-primary annotation-active' : 'small-primary'}
              onClick={() => setAnnotating((value) => !value)}
            >
              {annotating ? 'Click graph…' : 'Add point'}
            </button>
          </div>
          {annotations.points.length > 0 && (
            <ul className="annotation-point-list">
              {annotations.points.map((point) => (
                <li key={point.id}>
                  <input
                    aria-label={`Label for point ${point.name}`}
                    maxLength={60}
                    value={point.name}
                    onChange={(e) => updatePoint(point.id, e.target.value)}
                  />
                  <span>
                    ({pretty(point.x)}, {pretty(point.y)})
                  </span>
                  <button
                    className="icon-button"
                    aria-label={`Remove ${point.name}`}
                    onClick={() => removePoint(point.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="annotation-measure-form">
            <strong>Measure distance</strong>
            <input
              aria-label="Measurement label"
              maxLength={60}
              value={measurementName}
              onChange={(e) => setMeasurementName(e.target.value)}
            />
            <div>
              <select
                aria-label="First point"
                value={fromPoint}
                onChange={(e) => setFromPoint(e.target.value)}
              >
                <option value="">First point</option>
                {annotations.points.map((point) => (
                  <option key={point.id} value={point.id}>
                    {point.name}
                  </option>
                ))}
              </select>
              <select aria-label="Second point" value={toPoint} onChange={(e) => setToPoint(e.target.value)}>
                <option value="">Second point</option>
                {annotations.points.map((point) => (
                  <option key={point.id} value={point.id}>
                    {point.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              className="small-primary"
              disabled={
                annotations.points.length < 2 ||
                annotations.measurements.length >= 100 ||
                !annotations.points.some((point) => point.id === fromPoint) ||
                !annotations.points.some((point) => point.id === toPoint) ||
                fromPoint === toPoint
              }
              onClick={addMeasurement}
            >
              Add measurement
            </button>
          </div>
          {annotations.measurements.length > 0 && (
            <ul className="annotation-measure-list">
              {annotations.measurements.map((item) => {
                const from = annotations.points.find((point) => point.id === item.from),
                  to = annotations.points.find((point) => point.id === item.to)
                return (
                  <li key={item.id}>
                    <span>
                      {item.name}: {from && to ? pretty(Math.hypot(to.x - from.x, to.y - from.y)) : '—'}
                    </span>
                    <button
                      className="icon-button"
                      aria-label={`Remove measurement ${item.name}`}
                      onClick={() =>
                        onAnnotations({
                          ...annotations,
                          measurements: annotations.measurements.filter(
                            (measurement) => measurement.id !== item.id,
                          ),
                        })
                      }
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      {settingsOpen && (
        <section className="settings-popover" aria-label="Graph settings">
          <div className="popover-title">
            <strong>Graph settings</strong>
            <button
              className="icon-button"
              aria-label="Close settings"
              onClick={() => setSettingsOpen(false)}
            >
              <X size={17} />
            </button>
          </div>
          <div className="setting-toggles">
            {(
              [
                ['grid', 'Grid'],
                ['axes', 'Axes'],
                ['numbers', 'Numbers'],
                ['aspect', 'Square axes'],
                ['degrees', 'Degrees'],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={settings[key]}
                  onChange={(e) => onSettings({ ...settings, [key]: e.target.checked })}
                />
                {label}
              </label>
            ))}
          </div>
          <div className="bounds-title">
            <Crosshair size={15} /> Viewing window
          </div>
          <div className="bounds-grid">
            {(['xMin', 'xMax', 'yMin', 'yMax'] as const).map((k) => (
              <label key={k}>
                {k}
                <input
                  type="number"
                  step="any"
                  value={Number.isFinite(draft[k]) ? Number(draft[k].toPrecision(7)) : ''}
                  onChange={(e) => setDraft({ ...draft, [k]: e.target.valueAsNumber })}
                />
              </label>
            ))}
          </div>
          {boundsError && (
            <p className="error-text" role="alert">
              {boundsError}
            </p>
          )}
          <button
            className="small-primary"
            onClick={() => {
              if (!validBounds(draft)) {
                setBoundsError('Enter finite, increasing bounds.')
                return
              }
              onSettings({ ...settings, aspect: false })
              onBounds(draft)
              setSettingsOpen(false)
            }}
          >
            Apply bounds
          </button>
        </section>
      )}
      {shown && (
        <div
          className="trace-label"
          style={{
            left: Math.min(Math.max(shown.px, 55), size.width - 55),
            top: Math.max(30, shown.py - 12),
            borderColor: shown.color,
          }}
        >
          ({pretty(shown.x)}, {pretty(shown.y)})
        </div>
      )}
    </div>
  )
})
