import { FormattedInput } from './FormattedInput'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Crosshair, RotateCcw, ScanSearch } from 'lucide-react'
import {
  compileVectorField,
  findEquilibria,
  integrateStreamline,
  validFieldBounds,
  type Equilibrium,
  type FieldBounds,
  type VectorSeed,
} from '../lib/vectorField'
import { useSpecializedState } from '../lib/specializedWorkspace'

const pretty = (n: number) => String(Number(n.toPrecision(4)))
const COLORS = ['#6254db', '#d45c49', '#188a72', '#b35a96', '#3179ad']

export function VectorFieldWorkspace() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [saved, setSaved] = useSpecializedState('vectorField')
  const { horizontal, vertical, bounds, seeds, showLines, density } = saved
  const [draft, setDraft] = useState<FieldBounds>(() => ({ ...saved.bounds }))
  const setHorizontal = (value: string) => {
    setEquilibria(null)
    setSaved((current) => ({ ...current, horizontal: value }))
  }
  const setVertical = (value: string) => {
    setEquilibria(null)
    setSaved((current) => ({ ...current, vertical: value }))
  }
  const setBounds = (value: FieldBounds) => setSaved((current) => ({ ...current, bounds: value }))
  const setSeeds = (update: VectorSeed[] | ((current: VectorSeed[]) => VectorSeed[])) =>
    setSaved((current) => ({
      ...current,
      seeds: typeof update === 'function' ? update(current.seeds) : update,
    }))
  const setShowLines = (value: boolean) => setSaved((current) => ({ ...current, showLines: value }))
  const setDensity = (value: number) => setSaved((current) => ({ ...current, density: value }))
  const [error, setError] = useState('')
  const [equilibria, setEquilibria] = useState<Equilibrium[] | null>(null)
  const [size, setSize] = useState({ width: 800, height: 600 })
  const field = useMemo(() => {
    try {
      return { evaluate: compileVectorField(horizontal, vertical), error: '' }
    } catch (e) {
      return {
        evaluate: () => ({ x: NaN, y: NaN }),
        error: e instanceof Error ? e.message : 'Enter valid expressions for both components.',
      }
    }
  }, [horizontal, vertical])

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
    const px = (x: number) => ((x - bounds.xMin) / (bounds.xMax - bounds.xMin)) * size.width
    const py = (y: number) => size.height - ((y - bounds.yMin) / (bounds.yMax - bounds.yMin)) * size.height
    const cell = Math.max(8, Math.min(size.width, size.height) / density)
    ctx.lineWidth = 1
    ctx.strokeStyle = '#edf0f5'
    const xStep = (bounds.xMax - bounds.xMin) / Math.max(1, Math.round(size.width / cell))
    const yStep = (bounds.yMax - bounds.yMin) / Math.max(1, Math.round(size.height / cell))
    for (let x = Math.ceil(bounds.xMin / xStep) * xStep; x <= bounds.xMax; x += xStep) {
      ctx.beginPath()
      ctx.moveTo(px(x), 0)
      ctx.lineTo(px(x), size.height)
      ctx.stroke()
    }
    for (let y = Math.ceil(bounds.yMin / yStep) * yStep; y <= bounds.yMax; y += yStep) {
      ctx.beginPath()
      ctx.moveTo(0, py(y))
      ctx.lineTo(size.width, py(y))
      ctx.stroke()
    }
    if (bounds.xMin <= 0 && bounds.xMax >= 0) {
      ctx.strokeStyle = '#c9cfdb'
      ctx.beginPath()
      ctx.moveTo(px(0), 0)
      ctx.lineTo(px(0), size.height)
      ctx.stroke()
    }
    if (bounds.yMin <= 0 && bounds.yMax >= 0) {
      ctx.strokeStyle = '#c9cfdb'
      ctx.beginPath()
      ctx.moveTo(0, py(0))
      ctx.lineTo(size.width, py(0))
      ctx.stroke()
    }
    const columns = Math.max(3, Math.floor(size.width / cell)),
      rows = Math.max(3, Math.floor(size.height / cell))
    let peak = 0
    const arrows: { x: number; y: number; u: number; v: number; magnitude: number }[] = []
    for (let row = 0; row <= rows; row++)
      for (let column = 0; column <= columns; column++) {
        const x = bounds.xMin + ((bounds.xMax - bounds.xMin) * column) / columns
        const y = bounds.yMax - ((bounds.yMax - bounds.yMin) * row) / rows
        try {
          const value = field.evaluate(x, y),
            magnitude = Math.hypot(value.x, value.y)
          if (!Number.isFinite(magnitude) || magnitude < 1e-9) continue
          arrows.push({ x: px(x), y: py(y), u: value.x, v: -value.y, magnitude })
          peak = Math.max(peak, magnitude)
        } catch {
          /* Singularities have no arrow. */
        }
      }
    for (const arrow of arrows) {
      const length = 5 + 10 * Math.sqrt(arrow.magnitude / peak)
      const angle = Math.atan2(arrow.v, arrow.u),
        dx = (Math.cos(angle) * length) / 2,
        dy = (Math.sin(angle) * length) / 2
      ctx.strokeStyle = '#6860c6'
      ctx.fillStyle = '#6860c6'
      ctx.lineWidth = 1.35
      ctx.beginPath()
      ctx.moveTo(arrow.x - dx, arrow.y - dy)
      ctx.lineTo(arrow.x + dx, arrow.y + dy)
      ctx.stroke()
      const tip = angle,
        head = 3.2
      ctx.beginPath()
      ctx.moveTo(arrow.x + dx, arrow.y + dy)
      ctx.lineTo(arrow.x + dx - head * Math.cos(tip - 0.55), arrow.y + dy - head * Math.sin(tip - 0.55))
      ctx.lineTo(arrow.x + dx - head * Math.cos(tip + 0.55), arrow.y + dy - head * Math.sin(tip + 0.55))
      ctx.closePath()
      ctx.fill()
    }
    if (showLines)
      seeds.forEach((seed, index) => {
        const backward = integrateStreamline(field.evaluate, seed, bounds, -1)
        const forward = integrateStreamline(field.evaluate, seed, bounds, 1)
        const line = [...backward.slice(1).reverse(), ...forward]
        if (line.length < 2) return
        ctx.beginPath()
        ctx.moveTo(px(line[0].x), py(line[0].y))
        for (const point of line.slice(1)) ctx.lineTo(px(point.x), py(point.y))
        ctx.strokeStyle = COLORS[index % COLORS.length]
        ctx.lineWidth = 2
        ctx.stroke()
      })
    seeds.forEach((seed, index) => {
      ctx.beginPath()
      ctx.arc(px(seed.x), py(seed.y), 5, 0, Math.PI * 2)
      ctx.fillStyle = '#fff'
      ctx.fill()
      ctx.lineWidth = 2.5
      ctx.strokeStyle = COLORS[index % COLORS.length]
      ctx.stroke()
    })
    equilibria?.forEach((point, index) => {
      ctx.beginPath()
      ctx.arc(px(point.x), py(point.y), 7, 0, Math.PI * 2)
      ctx.fillStyle =
        point.kind === 'saddle'
          ? '#c14d42'
          : point.kind === 'non-hyperbolic' || point.kind === 'center'
            ? '#ad7510'
            : '#167b67'
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = '#fff'
      ctx.stroke()
      ctx.fillStyle = '#26334a'
      ctx.font = '600 11px ui-sans-serif, system-ui'
      ctx.fillText(`E${index + 1}`, px(point.x) + 10, py(point.y) - 8)
    })
  }, [bounds, density, equilibria, field, seeds, showLines, size])

  const change = (key: keyof FieldBounds, value: string) =>
    setDraft((prev) => ({ ...prev, [key]: value === '' ? NaN : Number(value) }))
  const apply = () => {
    if (!validFieldBounds(draft)) {
      setError('Enter finite, increasing bounds with spans under 1,000,000.')
      return
    }
    setBounds({ ...draft })
    setEquilibria(null)
    setError('')
    setSeeds((current) =>
      current.filter(
        (seed) =>
          seed.x >= draft.xMin && seed.x <= draft.xMax && seed.y >= draft.yMin && seed.y <= draft.yMax,
      ),
    )
  }
  const addSeed = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const seed = {
      x: bounds.xMin + ((event.clientX - rect.left) / rect.width) * (bounds.xMax - bounds.xMin),
      y: bounds.yMax - ((event.clientY - rect.top) / rect.height) * (bounds.yMax - bounds.yMin),
    }
    setSeeds((current) => (current.length >= 24 ? [...current.slice(1), seed] : [...current, seed]))
  }
  const analyze = () => {
    try {
      setEquilibria(findEquilibria(field.evaluate, bounds))
      setError('')
    } catch (cause) {
      setEquilibria(null)
      setError(cause instanceof Error ? cause.message : 'Could not analyze equilibria.')
    }
  }

  return (
    <section className="field-workspace" aria-label="Vector field workspace">
      <aside className="field-panel">
        <div className="surface-heading">
          <div>
            <span className="eyebrow">AUTONOMOUS ODE</span>
            <h1>Phase portrait</h1>
          </div>
          <span className="surface-badge">x′ = u · y′ = v</span>
        </div>
        <label className="surface-expression">
          Horizontal component u(x, y)
          <FormattedInput
            aria-label="Horizontal component u of x and y"
            value={horizontal}
            onChange={(e) => setHorizontal(e.target.value)}
            spellCheck={false}
          />
        </label>
        <label className="surface-expression">
          Vertical component v(x, y)
          <FormattedInput
            aria-label="Vertical component v of x and y"
            value={vertical}
            onChange={(e) => setVertical(e.target.value)}
            spellCheck={false}
          />
        </label>
        {field.error && (
          <p className="surface-error workspace-error" role="alert">
            {field.error}
          </p>
        )}
        <p className="surface-help">
          Use x, y, and calculator functions. Click the plot to add a streamline seed.
        </p>
        <div className="surface-domain-title">Viewing window</div>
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
          Apply bounds
        </button>
        <button className="surface-apply phase-analyze" onClick={analyze} disabled={!!field.error}>
          <ScanSearch size={15} /> Find equilibria
        </button>
        <label className="field-toggle">
          <input type="checkbox" checked={showLines} onChange={(e) => setShowLines(e.target.checked)} /> Show
          streamlines
        </label>
        <label className="field-density">
          Arrow spacing <span>{density}</span>
          <input
            type="range"
            min="9"
            max="23"
            value={density}
            onChange={(e) => setDensity(Number(e.target.value))}
          />
        </label>
        <div className="field-seeds">
          <div>
            <strong>Seeds</strong>
            <button
              className="field-reset"
              onClick={() => setSeeds([{ x: 2, y: 0 }])}
              aria-label="Reset seed points"
            >
              <RotateCcw size={14} /> Reset
            </button>
          </div>
          {seeds.length ? (
            <ul>
              {seeds.map((seed, index) => (
                <li key={`${index}-${seed.x}-${seed.y}`}>
                  <span className="field-seed-dot" style={{ background: COLORS[index % COLORS.length] }} />
                  <code>
                    ({pretty(seed.x)}, {pretty(seed.y)})
                  </code>
                  <button
                    aria-label={`Remove seed ${index + 1}`}
                    onClick={() => setSeeds((current) => current.filter((_, i) => i !== index))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>No seeds. Click the plot to add one.</p>
          )}
        </div>
        <section className="phase-equilibria" aria-label="Equilibrium stability analysis">
          <h2>Equilibria</h2>
          {equilibria === null ? (
            <p>Find equilibria to estimate fixed points and classify local stability.</p>
          ) : equilibria.length === 0 ? (
            <p>No equilibria found in this window. A finite numerical search cannot prove none exist.</p>
          ) : (
            <ol>
              {equilibria.map((point, index) => (
                <li key={`${point.x}-${point.y}`} data-kind={point.kind}>
                  <span>
                    <strong>
                      E{index + 1} · {point.kind}
                    </strong>
                    <code>
                      ({pretty(point.x)}, {pretty(point.y)})
                    </code>
                    <small>Eigenvalues {point.eigenvalues.join(', ')}</small>
                  </span>
                </li>
              ))}
            </ol>
          )}
          <p className="phase-limit">
            Classification uses a finite-difference Jacobian near each detected point. Non-hyperbolic cases
            need nonlinear analysis.
          </p>
        </section>
        <div className="field-note">
          <strong>Integration</strong>
          <span>
            Streamlines use fixed-step RK4 and stop at singularities, stationary points, or the window edge.
          </span>
        </div>
      </aside>
      <div className="field-view">
        <canvas
          ref={canvas}
          className="field-canvas"
          aria-label={`Vector field with u equals ${horizontal} and v equals ${vertical}. Click the plot or press Enter to add a seed at the center.`}
          onPointerDown={addSeed}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              const seed = { x: (bounds.xMin + bounds.xMax) / 2, y: (bounds.yMin + bounds.yMax) / 2 }
              setSeeds((current) => (current.length >= 24 ? [...current.slice(1), seed] : [...current, seed]))
            }
          }}
          tabIndex={0}
          role="application"
        />
        <div className="field-caption" role="status" aria-live="polite">
          Click to add a streamline seed · {seeds.length} / 24 ·{' '}
          {equilibria === null ? 'equilibria not analyzed' : `${equilibria.length} equilibria found`}
        </div>
        <div className="field-key" aria-hidden="true">
          <span>
            <i />
            Direction
          </span>
          <span>
            <b />
            Streamline
          </span>
          <span>
            <em />
            Seed
          </span>
        </div>
      </div>
    </section>
  )
}
