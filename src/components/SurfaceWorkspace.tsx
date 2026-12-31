import { usePlotWheel } from '../lib/usePlotWheel'
import { FormattedInput } from './FormattedInput'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Home, Minus, Plus, RotateCcw } from 'lucide-react'
import {
  compileSurface,
  projectSurfacePoint,
  sampleSurface,
  validSurfaceDomain,
  type SurfaceDomain,
  type SurfacePoint,
} from '../lib/surface'
import { useSpecializedState } from '../lib/specializedWorkspace'

const pretty = (n: number) => String(Number(n.toPrecision(4)))

export function SurfaceWorkspace() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [saved, setSaved] = useSpecializedState('surface')
  const [draft, setDraft] = useState<SurfaceDomain>(() => ({ ...saved.domain }))
  const expression = saved.expression,
    domain = saved.domain,
    camera = saved.camera
  const [error, setError] = useState('')
  const [size, setSize] = useState({ width: 800, height: 600 })
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null)
  const surface = useMemo(() => {
    try {
      return { fn: compileSurface(expression), error: '' }
    } catch (e) {
      return { fn: () => NaN, error: e instanceof Error ? e.message : 'Invalid expression.' }
    }
  }, [expression])

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const el = canvas.current,
      ctx = el?.getContext('2d')
    if (!el || !ctx || !size.width || !size.height) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    el.width = Math.round(size.width * dpr)
    el.height = Math.round(size.height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size.width, size.height)
    const centerX = (domain.xMin + domain.xMax) / 2,
      centerY = (domain.yMin + domain.yMax) / 2
    const unit = Math.max(domain.xMax - domain.xMin, domain.yMax - domain.yMin) / 2
    const grid = sampleSurface(surface.fn, domain, size.width < 520 ? 22 : 34)
    const project = (p: SurfacePoint) =>
      projectSurfacePoint(
        { x: (p.x - centerX) / unit, y: (p.y - centerY) / unit, z: p.z / unit },
        size.width,
        size.height,
        camera.yaw,
        camera.pitch,
        camera.zoom,
      )
    const cells: { points: ReturnType<typeof project>[]; depth: number; z: number }[] = []
    for (let j = 0; j < grid.length - 1; j++)
      for (let i = 0; i < grid[j].length - 1; i++) {
        const corners = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
        if (corners.some((p) => !p)) continue
        const points = corners.map((p) => project(p!)),
          z = corners.reduce((sum, p) => sum + p!.z, 0) / 4
        cells.push({ points, depth: points.reduce((sum, p) => sum + p.depth, 0) / 4, z })
      }
    cells.sort((a, b) => a.depth - b.depth)
    for (const cell of cells) {
      const hue = 252 - Math.max(-1, Math.min(1, cell.z / unit)) * 72
      ctx.beginPath()
      ctx.moveTo(cell.points[0].x, cell.points[0].y)
      for (const p of cell.points.slice(1)) ctx.lineTo(p.x, p.y)
      ctx.closePath()
      ctx.fillStyle = `hsla(${hue}, 68%, 66%, .68)`
      ctx.fill()
      ctx.strokeStyle = 'rgba(81, 75, 153, .32)'
      ctx.lineWidth = 0.7
      ctx.stroke()
    }
    const axes: [SurfacePoint, SurfacePoint, string, string][] = [
      [{ x: domain.xMin, y: 0, z: 0 }, { x: domain.xMax, y: 0, z: 0 }, '#d04c4c', 'x'],
      [{ x: 0, y: domain.yMin, z: 0 }, { x: 0, y: domain.yMax, z: 0 }, '#3c9a68', 'y'],
      [{ x: 0, y: 0, z: -unit * 0.65 }, { x: 0, y: 0, z: unit * 0.65 }, '#4669c8', 'z'],
    ]
    ctx.font = '12px ui-sans-serif, system-ui'
    ctx.lineWidth = 2
    for (const [a, b, color, label] of axes) {
      const p = project(a),
        q = project(b)
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(q.x, q.y)
      ctx.strokeStyle = color
      ctx.stroke()
      ctx.fillStyle = color
      ctx.fillText(label, q.x + 5, q.y - 5)
    }
  }, [camera, domain, size, surface])

  const change = (key: keyof SurfaceDomain, value: string) =>
    setDraft((prev) => ({ ...prev, [key]: value === '' ? NaN : Number(value) }))
  const apply = () => {
    if (!validSurfaceDomain(draft)) {
      setError('Use finite increasing bounds, with each span at most 1,000,000.')
      return
    }
    setDomain(draft)
    setError('')
  }
  const setExpression = (value: string) => setSaved((current) => ({ ...current, expression: value }))
  const setDomain = (value: SurfaceDomain) => setSaved((current) => ({ ...current, domain: value }))
  const setCamera = (update: (current: typeof camera) => typeof camera) =>
    setSaved((current) => ({ ...current, camera: update(current.camera) }))
  const zoomBy = (factor: number) =>
    setCamera((c) => ({ ...c, zoom: Math.max(0.25, Math.min(4, c.zoom * factor)) }))
  usePlotWheel(canvas, (factor) => zoomBy(factor))
  return (
    <section className="surface-workspace" aria-label="3D surface graph workspace">
      <aside className="surface-panel">
        <div className="surface-heading">
          <div>
            <span className="eyebrow">3D GRAPHING</span>
            <h1>Surface plot</h1>
          </div>
          <span className="surface-badge">z = f(x, y)</span>
        </div>
        <label className="surface-expression">
          Surface expression
          <FormattedInput
            value={expression}
            onChange={(e) => setExpression(e.target.value)}
            spellCheck={false}
            aria-describedby="surface-help"
          />
        </label>
        {surface.error && (
          <p className="surface-error workspace-error" role="alert">
            {surface.error}
          </p>
        )}
        <p id="surface-help" className="surface-help">
          Use x and y with the supported calculator functions. Undefined or non-finite samples leave gaps.
        </p>
        <div className="surface-domain-title">XY domain</div>
        <div className="surface-domain-grid">
          {(['xMin', 'xMax', 'yMin', 'yMax'] as const).map((key) => (
            <label key={key}>
              {key}
              <input
                type="number"
                step="any"
                value={Number.isFinite(draft[key]) ? draft[key] : ''}
                onChange={(e) => change(key, e.target.value)}
              />
            </label>
          ))}
        </div>
        {error && (
          <p className="surface-error workspace-error" role="alert">
            {error}
          </p>
        )}
        <button className="surface-apply" onClick={apply}>
          Apply domain
        </button>
        <div className="surface-instructions">
          <strong>View controls</strong>
          <span>Drag to orbit</span>
          <span>Scroll or use + / − to zoom</span>
          <span>Press Home to reset the camera</span>
        </div>
        <div className="surface-limit">
          <strong>Surface graph notes</strong>
          <span>
            One explicit real-valued surface is plotted. The mesh uses finite samples and can miss narrow
            features or discontinuities.
          </span>
        </div>
      </aside>
      <div className="surface-view">
        <canvas
          ref={canvas}
          className="surface-canvas"
          aria-label={`3D surface of z equals ${expression}. Drag to orbit; scroll to zoom.`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { x: e.clientX, y: e.clientY, yaw: camera.yaw, pitch: camera.pitch }
          }}
          onPointerMove={(e) => {
            if (drag.current) {
              const d = drag.current
              setCamera((c) => ({
                ...c,
                yaw: d.yaw + (e.clientX - d.x) * 0.008,
                pitch: Math.max(0.12, Math.min(1.48, d.pitch + (e.clientY - d.y) * 0.008)),
              }))
            }
          }}
          onPointerUp={() => {
            drag.current = null
          }}
          onPointerCancel={() => {
            drag.current = null
          }}
          onKeyDown={(e) => {
            if (e.key === 'Home') setCamera(() => ({ yaw: -0.62, pitch: 0.86, zoom: 1 }))
            if (e.key === '+' || e.key === '=') zoomBy(1.2)
            if (e.key === '-') zoomBy(1 / 1.2)
          }}
          tabIndex={0}
          role="application"
        />
        <div className="surface-tools">
          <div className="surface-zoom">
            <button aria-label="Zoom in" title="Zoom in" onClick={() => zoomBy(1.2)}>
              <Plus size={20} />
            </button>
            <button aria-label="Zoom out" title="Zoom out" onClick={() => zoomBy(1 / 1.2)}>
              <Minus size={20} />
            </button>
          </div>
          <button
            aria-label="Reset camera"
            title="Reset camera"
            onClick={() => setCamera(() => ({ yaw: -0.62, pitch: 0.86, zoom: 1 }))}
          >
            <Home size={19} />
          </button>
          <button
            aria-label="Reset domain"
            title="Reset domain"
            onClick={() => {
              const initial = { xMin: -5, xMax: 5, yMin: -5, yMax: 5 }
              setDomain(initial)
              setDraft(initial)
              setError('')
            }}
          >
            <RotateCcw size={17} />
          </button>
        </div>
        <div className="surface-caption">
          x: {pretty(domain.xMin)} to {pretty(domain.xMax)} &nbsp;·&nbsp; y: {pretty(domain.yMin)} to{' '}
          {pretty(domain.yMax)}
        </div>
      </div>
    </section>
  )
}
