import { usePlotWheel } from '../lib/usePlotWheel'
import { FormattedInput } from './FormattedInput'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Home, Minus, Plus } from 'lucide-react'
import { evaluateCalculus } from '../lib/calculus'
import { QuadratureWorkspace } from './QuadratureWorkspace'
import { compileSurface, projectSurfacePoint, sampleSurface } from '../lib/surface'
import { useSpecializedState } from '../lib/specializedWorkspace'
import { DerivativeTensorExplorer } from './DerivativeTensorExplorer'
import { SeriesWorkspace } from './SeriesWorkspace'
import { LimitExplorer } from './LimitExplorer'
import { RegionIntegrationWorkspace } from './RegionIntegrationWorkspace'
import { SymbolicIntegrationWorkspace } from './SymbolicIntegrationWorkspace'
import { AutomaticDifferentiationWorkbench } from './AutomaticDifferentiationWorkbench'

const pretty = (n: number) => (Number.isFinite(n) ? Number(n.toPrecision(5)).toString() : 'undefined')
const line = (
  ctx: CanvasRenderingContext2D,
  a: { x: number; y: number },
  b: { x: number; y: number },
  color: string,
  width = 1,
) => {
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

export function CalculusWorkspace() {
  const [tool, setTool] = useState<
    'gradient' | 'quadrature' | 'tensor' | 'series' | 'limits' | 'region' | 'integrate' | 'autodiff'
  >('gradient')
  const canvas = useRef<HTMLCanvasElement>(null)
  const [orbit, setOrbit] = useState({ yaw: -0.62, pitch: 0.86 })
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null)
  const [saved, setSaved] = useSpecializedState('calculus')
  const { expression, point, direction, step, zoom } = saved
  const setExpression = (expression: string) => setSaved((current) => ({ ...current, expression }))
  const setPoint = (update: typeof point | ((current: typeof point) => typeof point)) =>
    setSaved((current) => ({
      ...current,
      point: typeof update === 'function' ? update(current.point) : update,
    }))
  const setDirection = (update: typeof direction | ((current: typeof direction) => typeof direction)) =>
    setSaved((current) => ({
      ...current,
      direction: typeof update === 'function' ? update(current.direction) : update,
    }))
  const setStep = (step: number) => setSaved((current) => ({ ...current, step }))
  const setZoom = (update: number | ((current: number) => number)) =>
    setSaved((current) => ({
      ...current,
      zoom: typeof update === 'function' ? update(current.zoom) : update,
    }))
  usePlotWheel(
    canvas,
    (factor) => setZoom((z) => Math.max(0.5, Math.min(3, z * factor))),
    tool === 'gradient',
  )
  const [size, setSize] = useState({ width: 800, height: 600 })
  const [error, setError] = useState('')
  const result = useMemo(() => {
    try {
      return { value: evaluateCalculus(expression, point, direction, step), error: '' }
    } catch (e) {
      return { value: null, error: e instanceof Error ? e.message : 'Could not evaluate this function.' }
    }
  }, [expression, point, direction, step])
  const surface = useMemo(() => {
    try {
      return compileSurface(expression)
    } catch {
      return () => NaN
    }
  }, [expression])

  useEffect(() => {
    if (!canvas.current || tool !== 'gradient') return
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    )
    observer.observe(canvas.current)
    return () => observer.disconnect()
  }, [tool])

  useEffect(() => {
    const el = canvas.current,
      ctx = el?.getContext('2d')
    if (!el || !ctx || !result.value || !size.width || !size.height) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    el.width = Math.round(size.width * dpr)
    el.height = Math.round(size.height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size.width, size.height)
    const span = 4 / zoom,
      domain = { xMin: point.x - span, xMax: point.x + span, yMin: point.y - span, yMax: point.y + span }
    const zScale = Math.max(
      1,
      Math.abs(result.value.value),
      Math.abs(result.value.gradient.x * span),
      Math.abs(result.value.gradient.y * span),
    )
    const project = (x: number, y: number, z: number) =>
      projectSurfacePoint(
        { x: (x - point.x) / span, y: (y - point.y) / span, z: (z - result.value!.value) / zScale },
        size.width,
        size.height,
        orbit.yaw,
        orbit.pitch,
        0.93,
      )
    const grid = sampleSurface(surface, domain, size.width < 520 ? 16 : 24)
    const cells: { pts: { x: number; y: number }[]; depth: number; z: number }[] = []
    for (let j = 0; j < grid.length - 1; j++)
      for (let i = 0; i < grid[j].length - 1; i++) {
        const corners = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
        if (corners.some((p) => !p)) continue
        const ps = corners.map((p) => project(p!.x, p!.y, p!.z)),
          z = corners.reduce((s, p) => s + p!.z, 0) / 4
        cells.push({ pts: ps, depth: ps.reduce((s, p) => s + p.depth, 0) / 4, z })
      }
    cells.sort((a, b) => a.depth - b.depth)
    for (const cell of cells) {
      ctx.beginPath()
      ctx.moveTo(cell.pts[0].x, cell.pts[0].y)
      cell.pts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y))
      ctx.closePath()
      ctx.fillStyle = cell.z >= 0 ? 'rgba(91,81,204,.22)' : 'rgba(49,143,137,.22)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(80,83,132,.12)'
      ctx.lineWidth = 0.6
      ctx.stroke()
    }
    const half = span * 0.68,
      plane = [] as { x: number; y: number }[]
    for (const [x, y] of [
      [point.x - half, point.y - half],
      [point.x + half, point.y - half],
      [point.x + half, point.y + half],
      [point.x - half, point.y + half],
    ])
      plane.push(project(x, y, result.value.tangent(x, y)))
    ctx.beginPath()
    ctx.moveTo(plane[0].x, plane[0].y)
    plane.slice(1).forEach((p) => ctx.lineTo(p.x, p.y))
    ctx.closePath()
    ctx.fillStyle = 'rgba(234,135,49,.27)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(187,101,25,.74)'
    ctx.lineWidth = 1.4
    ctx.stroke()
    const origin = project(point.x, point.y, result.value.value)
    const gradientEnd = project(
      point.x + result.value.gradient.x * 0.55,
      point.y + result.value.gradient.y * 0.55,
      result.value.value,
    )
    const directionEnd = project(
      point.x + result.value.direction.x * 0.8,
      point.y + result.value.direction.y * 0.8,
      result.value.value,
    )
    line(ctx, origin, gradientEnd, '#5545c4', 3)
    line(ctx, origin, directionEnd, '#167d71', 2)
    ctx.beginPath()
    ctx.arc(origin.x, origin.y, 5, 0, Math.PI * 2)
    ctx.fillStyle = '#fff'
    ctx.fill()
    ctx.strokeStyle = '#26324c'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.font = '12px ui-sans-serif, system-ui'
    ctx.fillStyle = '#5545c4'
    ctx.fillText('∇f', gradientEnd.x + 5, gradientEnd.y - 5)
    ctx.fillStyle = '#167d71'
    ctx.fillText('u', directionEnd.x + 5, directionEnd.y - 5)
  }, [expression, point, direction, step, zoom, size, result, surface, orbit])

  const setCoordinate = (key: keyof typeof point, value: string) =>
    setPoint((p) => ({ ...p, [key]: value === '' ? NaN : Number(value) }))
  const setVector = (key: keyof typeof direction, value: string) =>
    setDirection((p) => ({ ...p, [key]: value === '' ? NaN : Number(value) }))
  return (
    <section className="calculus-workspace" aria-label="Calculus workspace">
      <nav className="calculus-tabs" aria-label="Calculus tools">
        <button
          type="button"
          className={tool === 'gradient' ? 'selected' : ''}
          aria-pressed={tool === 'gradient'}
          onClick={() => setTool('gradient')}
        >
          Gradient &amp; tangent plane
        </button>
        <button
          type="button"
          className={tool === 'quadrature' ? 'selected' : ''}
          aria-pressed={tool === 'quadrature'}
          onClick={() => setTool('quadrature')}
        >
          Quadrature
        </button>
        <button
          type="button"
          className={tool === 'tensor' ? 'selected' : ''}
          aria-pressed={tool === 'tensor'}
          onClick={() => setTool('tensor')}
        >
          Jacobian &amp; Hessian
        </button>
        <button
          type="button"
          className={tool === 'series' ? 'selected' : ''}
          aria-pressed={tool === 'series'}
          onClick={() => setTool('series')}
        >
          Taylor series
        </button>
        <button
          type="button"
          className={tool === 'limits' ? 'selected' : ''}
          aria-pressed={tool === 'limits'}
          onClick={() => setTool('limits')}
        >
          One-sided limits
        </button>
        <button
          type="button"
          className={tool === 'region' ? 'selected' : ''}
          aria-pressed={tool === 'region'}
          onClick={() => setTool('region')}
        >
          Region integration
        </button>
        <button
          type="button"
          className={tool === 'integrate' ? 'selected' : ''}
          aria-pressed={tool === 'integrate'}
          onClick={() => setTool('integrate')}
        >
          Symbolic integration
        </button>
        <button
          type="button"
          className={tool === 'autodiff' ? 'selected' : ''}
          aria-pressed={tool === 'autodiff'}
          onClick={() => setTool('autodiff')}
        >
          Automatic differentiation
        </button>
      </nav>
      {tool === 'autodiff' ? (
        <AutomaticDifferentiationWorkbench />
      ) : tool === 'integrate' ? (
        <SymbolicIntegrationWorkspace />
      ) : tool === 'region' ? (
        <RegionIntegrationWorkspace />
      ) : tool === 'limits' ? (
        <LimitExplorer />
      ) : tool === 'series' ? (
        <SeriesWorkspace />
      ) : tool === 'tensor' ? (
        <DerivativeTensorExplorer />
      ) : tool === 'quadrature' ? (
        <QuadratureWorkspace />
      ) : (
        <div className="calculus-main">
          <aside className="calculus-panel">
            <div className="calculus-heading">
              <div>
                <span className="eyebrow">MULTIVARIABLE CALCULUS</span>
                <h1>Gradient &amp; tangent plane</h1>
              </div>
              <span className="surface-badge">z = f(x, y)</span>
            </div>
            <label className="calculus-control">
              Function f(x, y)
              <FormattedInput
                value={expression}
                onChange={(e) => setExpression(e.target.value)}
                spellCheck={false}
              />
            </label>
            <div className="calculus-group">
              <strong>Point</strong>
              <div className="calculus-fields">
                {(['x', 'y'] as const).map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      aria-label={`Point ${k}`}
                      type="number"
                      step="any"
                      value={Number.isFinite(point[k]) ? point[k] : ''}
                      onChange={(e) => setCoordinate(k, e.target.value)}
                    />
                  </label>
                ))}
              </div>
            </div>
            <div className="calculus-group">
              <strong>Direction vector</strong>
              <div className="calculus-fields">
                {(['x', 'y'] as const).map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      aria-label={`Direction ${k}`}
                      type="number"
                      step="any"
                      value={Number.isFinite(direction[k]) ? direction[k] : ''}
                      onChange={(e) => setVector(k, e.target.value)}
                    />
                  </label>
                ))}
              </div>
              <p>Normalized automatically for Dᵤf.</p>
            </div>
            <label className="calculus-control">
              Finite-difference step
              <input
                type="number"
                min="0.0000001"
                max="1"
                step="any"
                value={step}
                onChange={(e) => setStep(Number(e.target.value))}
              />
            </label>
            {result.error && (
              <p className="calculus-error workspace-error" role="alert">
                {result.error}
              </p>
            )}
            {result.value && (
              <div className="calculus-results" aria-live="polite">
                <h2>
                  At ({pretty(point.x)}, {pretty(point.y)})
                </h2>
                <div>
                  <span>f(x, y)</span>
                  <code>{pretty(result.value.value)}</code>
                </div>
                <div>
                  <span>∇f</span>
                  <code>
                    ({pretty(result.value.gradient.x)}, {pretty(result.value.gradient.y)})
                  </code>
                </div>
                <div>
                  <span>Unit direction u</span>
                  <code>
                    ({pretty(result.value.direction.x)}, {pretty(result.value.direction.y)})
                  </code>
                </div>
                <div>
                  <span>Dᵤf</span>
                  <code>{pretty(result.value.directionalDerivative)}</code>
                </div>
                <div>
                  <span>Difference check</span>
                  <code>{pretty(result.value.check)}</code>
                </div>
                <div className="calculus-equation">
                  <span>Tangent plane</span>
                  <code>
                    z = {pretty(result.value.value)} + {pretty(result.value.gradient.x)}(x − {pretty(point.x)}
                    ) + {pretty(result.value.gradient.y)}(y − {pretty(point.y)})
                  </code>
                </div>
              </div>
            )}
            <p className="calculus-note">
              Central differences estimate the gradient. The directional derivative is checked independently
              along the normalized direction.
            </p>
          </aside>
          <div className="calculus-view">
            <canvas
              ref={canvas}
              className="calculus-canvas"
              role="application"
              tabIndex={0}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { x: e.clientX, y: e.clientY, ...orbit }
              }}
              onPointerMove={(e) => {
                const d = drag.current
                if (d)
                  setOrbit({
                    yaw: d.yaw + (e.clientX - d.x) * 0.008,
                    pitch: Math.max(0.12, Math.min(1.48, d.pitch + (e.clientY - d.y) * 0.008)),
                  })
              }}
              onPointerUp={() => {
                drag.current = null
              }}
              onPointerCancel={() => {
                drag.current = null
              }}
              onKeyDown={(e) => {
                if (
                  ['+', '=', '-', 'Home', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
                )
                  e.preventDefault()
                if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(3, z * 1.2))
                if (e.key === '-') setZoom((z) => Math.max(0.5, z / 1.2))
                if (e.key === 'Home') {
                  setZoom(1)
                  setOrbit({ yaw: -0.62, pitch: 0.86 })
                }
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
                  setOrbit((o) => ({ ...o, yaw: o.yaw + (e.key === 'ArrowLeft' ? -0.1 : 0.1) }))
                if (e.key === 'ArrowUp' || e.key === 'ArrowDown')
                  setOrbit((o) => ({
                    ...o,
                    pitch: Math.max(0.12, Math.min(1.48, o.pitch + (e.key === 'ArrowUp' ? -0.1 : 0.1))),
                  }))
              }}
              aria-label={`Interactive surface plot of ${expression}, tangent plane at ${pretty(point.x)}, ${pretty(point.y)}. Gradient arrow and direction arrow shown.`}
            />
            <div className="surface-tools">
              <div className="surface-zoom">
                <button aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, z * 1.2))}>
                  <Plus size={20} />
                </button>
                <button aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, z / 1.2))}>
                  <Minus size={20} />
                </button>
              </div>
              <button
                aria-label="Reset view"
                onClick={() => {
                  setZoom(1)
                  setOrbit({ yaw: -0.62, pitch: 0.86 })
                }}
              >
                <Home size={19} />
              </button>
            </div>
            <div className="calculus-legend">
              <span>
                <i className="calc-surface" />
                Surface
              </span>
              <span>
                <i className="calc-plane" />
                Tangent plane
              </span>
              <span>
                <i className="calc-gradient" />
                Gradient
              </span>
              <span>
                <i className="calc-direction" />
                Direction
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
