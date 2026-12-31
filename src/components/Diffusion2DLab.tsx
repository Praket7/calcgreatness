import { useMemo, useRef, useEffect, useState } from 'react'
import { Play } from 'lucide-react'
import {
  compareDiffusionRefinement,
  DEFAULT_DIFFUSION_2D,
  diffusion2DStability,
  type Diffusion2DConfig,
  type Diffusion2DResult,
} from '../lib/diffusion2d'

function Heatmap({ result }: { result: Diffusion2DResult }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const parent = element.parentElement
    if (!parent) return
    const paint = () => {
      const width = parent.clientWidth,
        height = parent.clientHeight
      if (!width || !height) return
      const scale = Math.min(window.devicePixelRatio || 1, 2)
      element.width = Math.round(width * scale)
      element.height = Math.round(height * scale)
      const ctx = element.getContext('2d')
      if (!ctx) return
      ctx.scale(scale, scale)
      const colors = ['#17334b', '#236f83', '#64aa9c', '#d9c86d', '#f5f2dc']
      const color = (value: number) => {
        const position = Math.max(0, Math.min(1, (value + 1) / 2)) * 4
        const index = Math.min(3, Math.floor(position)),
          mix = position - index
        const a = colors[index]
          .slice(1)
          .match(/../g)!
          .map((v) => parseInt(v, 16))
        const b = colors[index + 1]
          .slice(1)
          .match(/../g)!
          .map((v) => parseInt(v, 16))
        return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * mix)).join(',')})`
      }
      const margin = { left: 38, right: 10, top: 10, bottom: 26 }
      const plotW = width - margin.left - margin.right,
        plotH = height - margin.top - margin.bottom
      const cellW = plotW / result.x.length,
        cellH = plotH / result.y.length
      for (let j = 0; j < result.y.length; j++)
        for (let i = 0; i < result.x.length; i++) {
          ctx.fillStyle = color(result.values[j][i])
          ctx.fillRect(
            margin.left + i * cellW,
            margin.top + (result.y.length - 1 - j) * cellH,
            Math.ceil(cellW + 0.3),
            Math.ceil(cellH + 0.3),
          )
        }
      ctx.fillStyle = '#5e6d7b'
      ctx.font = '11px ui-monospace, monospace'
      ctx.fillText(`y = ${result.y.at(-1)!.toPrecision(3)}`, 3, margin.top + 10)
      ctx.fillText('y = 0', 3, margin.top + plotH)
      ctx.fillText('x = 0', margin.left, height - 7)
      ctx.fillText(`x = ${result.x.at(-1)!.toPrecision(3)}`, margin.left + plotW - 64, height - 7)
    }
    paint()
    const observer = new ResizeObserver(paint)
    observer.observe(parent)
    return () => observer.disconnect()
  }, [result])
  return (
    <div className="pde2-canvas">
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Two dimensional temperature field at time ${result.time.toPrecision(4)}. Dark blue is negative, cream is positive.`}
      />
    </div>
  )
}

export function Diffusion2DLab() {
  const [form, setForm] = useState<Diffusion2DConfig>(DEFAULT_DIFFUSION_2D)
  const [result, setResult] = useState<Diffusion2DResult>(
    () => compareDiffusionRefinement(DEFAULT_DIFFUSION_2D).fine,
  )
  const [comparison, setComparison] = useState(() => compareDiffusionRefinement(DEFAULT_DIFFUSION_2D))
  const [error, setError] = useState('')
  const stability = useMemo(() => diffusion2DStability(form), [form])
  const update = <K extends keyof Diffusion2DConfig>(key: K, value: Diffusion2DConfig[K]) =>
    setForm((current) => ({ ...current, [key]: value }))
  const run = () => {
    try {
      const next = compareDiffusionRefinement(form)
      setComparison(next)
      setResult(next.fine)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not compute this diffusion field.')
    }
  }
  const number = (
    key: Exclude<keyof Diffusion2DConfig, 'boundary'>,
    label: string,
    min: number,
    step: number | 'any',
    max?: number,
  ) => (
    <label key={key}>
      {label}
      <input
        type="number"
        value={form[key]}
        min={min}
        max={max}
        step={step}
        onChange={(event) =>
          update(key, event.currentTarget.value === '' ? Number.NaN : Number(event.currentTarget.value))
        }
      />
    </label>
  )
  const stable = Number.isFinite(stability.stability) && stability.stability <= stability.limit
  return (
    <section className="pde2-lab" aria-label="Two dimensional diffusion laboratory">
      <div className="pde2-main">
        <section className="pde2-controls" aria-labelledby="pde2-settings-title">
          <div>
            <h2 id="pde2-settings-title">Diffusion setup</h2>
            <p>Explicit finite differences on a rectangular grid.</p>
          </div>
          <div
            className="pde2-equation"
            aria-label="Heat equation: partial u over partial t equals alpha times the two dimensional Laplacian of u"
          >
            ∂u/∂t = α ∇²u
          </div>
          <label>
            Edge condition
            <select
              value={form.boundary}
              onChange={(event) => update('boundary', event.target.value as Diffusion2DConfig['boundary'])}
            >
              <option value="fixed">Fixed temperature · u = 0</option>
              <option value="insulated">Insulated · zero normal slope</option>
            </select>
          </label>
          <div className="pde2-inputs">
            {number('diffusivity', 'Diffusivity α', 0.000001, 'any')}
            {number('width', 'Width Lₓ', 0.000001, 'any')}
            {number('height', 'Height Lᵧ', 0.000001, 'any')}
            {number('columns', 'Grid points x', 5, 1, 121)}
            {number('rows', 'Grid points y', 5, 1, 121)}
            {number('timeStep', 'Time step Δt', 0.000001, 'any')}
            {number('duration', 'Duration T', 0.000001, 'any')}
          </div>
          <div
            className={`pde2-stability ${stable ? 'stable' : 'unstable'}`}
            role="status"
            aria-live="polite"
          >
            <strong>{stable ? 'Stable time step' : 'Unstable time step'}</strong>
            <span>
              rₓ + rᵧ ={' '}
              {Number.isFinite(stability.stability) ? stability.stability.toPrecision(4) : 'not finite'} ·
              limit 0.5
            </span>
            <small>rₓ = αΔt/Δx²; rᵧ = αΔt/Δy²</small>
          </div>
          <button className="pde2-run" type="button" onClick={run}>
            <Play size={15} aria-hidden="true" /> Compute and compare grids
          </button>
          {error && (
            <p className="pde2-error" role="alert">
              {error}
            </p>
          )}
          <p className="pde2-hint">
            Use the same Δt and final time on both grids. A smaller grid spacing should reduce spatial error
            when both steps remain stable.
          </p>
        </section>
        <section className="pde2-output" aria-labelledby="pde2-result-title">
          <header>
            <div>
              <h2 id="pde2-result-title">Temperature field</h2>
              <p>Current fine grid · time {result.time.toPrecision(4)}</p>
            </div>
            <div className="pde2-scale" aria-label="Color scale from negative one to positive one">
              <span>−1</span>
              <i />
              <span>0</span>
              <i />
              <span>+1</span>
            </div>
          </header>
          <Heatmap result={result} />
          <div className="pde2-stats" aria-live="polite">
            <div>
              <span>RMS error</span>
              <strong>{result.rmsError.toExponential(3)}</strong>
            </div>
            <div>
              <span>Maximum error</span>
              <strong>{result.maxError.toExponential(3)}</strong>
            </div>
            <div>
              <span>Fine grid</span>
              <strong>
                {result.x.length} × {result.y.length}
              </strong>
            </div>
          </div>
          <section className="pde2-refinement" aria-labelledby="pde2-refinement-title">
            <h3 id="pde2-refinement-title">Grid refinement</h3>
            <p>Against the exact continuous eigenmode at the same final time.</p>
            <div className="pde2-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Grid</th>
                    <th scope="col">RMS error</th>
                    <th scope="col">Max error</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">
                      Coarse · {comparison.coarse.x.length} × {comparison.coarse.y.length}
                    </th>
                    <td>{comparison.coarse.rmsError.toExponential(3)}</td>
                    <td>{comparison.coarse.maxError.toExponential(3)}</td>
                  </tr>
                  <tr>
                    <th scope="row">
                      Fine · {comparison.fine.x.length} × {comparison.fine.y.length}
                    </th>
                    <td>{comparison.fine.rmsError.toExponential(3)}</td>
                    <td>{comparison.fine.maxError.toExponential(3)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="pde2-order">
              Observed refinement order:{' '}
              {comparison.observedOrder === null ? 'unavailable' : comparison.observedOrder.toFixed(2)}
            </p>
          </section>
        </section>
      </div>
      <details className="pde2-explanation">
        <summary>How to read the error</summary>
        <p>
          The exact reference is u(x,y,t) = φ(x)φ(y)e<sup>−απ²(1/Lₓ²+1/Lᵧ²)t</sup>. φ is sine for fixed edges
          and cosine for insulated edges. RMS and maximum error compare every grid point with that continuous
          solution. The explicit five-point stencil has second-order spatial error and first-order time error;
          refinement here changes space while keeping Δt fixed, so the observed order can flatten when time
          error dominates. The initial field is a single matching eigenmode, not a general initial-condition
          editor.
        </p>
      </details>
    </section>
  )
}
