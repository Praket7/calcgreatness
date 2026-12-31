import { useEffect, useMemo, useRef, useState } from 'react'
import { Play, RotateCcw } from 'lucide-react'
import { Modal } from './Modal'
import { Diffusion2DLab } from './Diffusion2DLab'
import {
  solvePDE,
  stabilityInfo,
  type BoundaryCondition,
  type PDEConfig,
  type PDEKind,
  type PDEResult,
} from '../lib/pde'

const initial: PDEConfig = {
  kind: 'heat',
  boundary: 'fixed',
  length: 2,
  points: 41,
  duration: 1.2,
  timeStep: 0.02,
  coefficient: 0.05,
}
const colors = ['#172b4d', '#236b83', '#57a99c', '#e1c76b', '#f2f0d9']
function color(value: number) {
  const t = Math.max(0, Math.min(1, (value + 1) / 2)) * (colors.length - 1)
  const index = Math.min(colors.length - 2, Math.floor(t)),
    mix = t - index
  const a = colors[index]
      .slice(1)
      .match(/../g)!
      .map((v) => parseInt(v, 16)),
    b = colors[index + 1]
      .slice(1)
      .match(/../g)!
      .map((v) => parseInt(v, 16))
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * mix)).join(',')})`
}

function EvolutionCanvas({ result, frame }: { result: PDEResult; frame: number }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = canvas.current,
      parent = host.current
    if (!element || !parent) return
    const draw = () => {
      const width = parent.clientWidth,
        height = parent.clientHeight
      if (!width || !height) return
      const scale = Math.min(window.devicePixelRatio || 1, 2)
      element.width = Math.round(width * scale)
      element.height = Math.round(height * scale)
      const context = element.getContext('2d')
      if (!context) return
      context.scale(scale, scale)
      context.fillStyle = '#fff'
      context.fillRect(0, 0, width, height)
      const left = 38,
        top = 12,
        right = 12,
        bottom = 25,
        plotW = width - left - right,
        plotH = height - top - bottom
      const cellW = plotW / result.x.length,
        cellH = plotH / result.values.length
      for (let row = 0; row < result.values.length; row++)
        for (let col = 0; col < result.x.length; col++) {
          context.fillStyle = color(result.values[row][col])
          context.fillRect(
            left + col * cellW,
            top + (result.values.length - 1 - row) * cellH,
            Math.ceil(cellW + 0.4),
            Math.ceil(cellH + 0.4),
          )
        }
      const current = result.values[frame],
        y = (v: number) => top + plotH * (1 - (v + 1) / 2)
      context.strokeStyle = '#fff'
      context.lineWidth = 3
      context.beginPath()
      current.forEach((v, i) => {
        const px = left + (i / (current.length - 1)) * plotW
        i ? context.lineTo(px, y(v)) : context.moveTo(px, y(v))
      })
      context.stroke()
      context.strokeStyle = '#253a56'
      context.lineWidth = 1.4
      context.stroke()
      context.fillStyle = '#66748a'
      context.font = '11px ui-monospace, monospace'
      context.fillText('t', 8, top + 8)
      context.fillText(result.times[0].toFixed(1), 8, top + plotH)
      context.fillText(result.times.at(-1)!.toFixed(1), 8, top + 5)
      context.fillText('0', left, height - 6)
      context.fillText(result.x.at(-1)!.toFixed(1), left + plotW - 25, height - 6)
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(parent)
    return () => observer.disconnect()
  }, [result, frame])
  return (
    <div className="pde-canvas-wrap" ref={host}>
      <canvas
        ref={canvas}
        aria-label="Space and time heatmap. The white curve marks the selected time slice."
        role="img"
      />
    </div>
  )
}

export function PDEExplorer({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<'diffusion2d' | 'one-dimensional'>('diffusion2d')
  const [form, setForm] = useState(initial),
    [result, setResult] = useState<PDEResult | null>(() => solvePDE(initial)),
    [frame, setFrame] = useState(0),
    [error, setError] = useState('')
  const stability = useMemo(() => stabilityInfo(form), [form])
  const update = <K extends keyof PDEConfig>(key: K, value: PDEConfig[K]) =>
    setForm((current) => ({ ...current, [key]: value }))
  const run = () => {
    try {
      const next = solvePDE(form)
      setResult(next)
      setFrame(0)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not compute this evolution.')
    }
  }
  const kind = form.kind
  return (
    <Modal title="Partial differential equation explorer" onClose={onClose} extraWide>
      <nav className="pde-tabs" aria-label="PDE laboratory views">
        <button type="button" aria-pressed={view === 'diffusion2d'} onClick={() => setView('diffusion2d')}>
          2D diffusion lab
        </button>
        <button
          type="button"
          aria-pressed={view === 'one-dimensional'}
          onClick={() => setView('one-dimensional')}
        >
          1D heat and wave
        </button>
      </nav>
      {view === 'diffusion2d' ? (
        <Diffusion2DLab />
      ) : (
        <div className="pde-layout">
          <section className="pde-controls" aria-label="Equation settings">
            <div className="pde-switch" role="group" aria-label="Equation">
              {(['heat', 'wave'] as const).map((value) => (
                <button
                  key={value}
                  aria-pressed={kind === value}
                  className={kind === value ? 'active' : ''}
                  onClick={() => update('kind', value)}
                >
                  {value === 'heat' ? 'Heat' : 'Wave'}
                </button>
              ))}
            </div>
            <p className="pde-equation">{kind === 'heat' ? '∂u/∂t = α ∂²u/∂x²' : '∂²u/∂t² = c² ∂²u/∂x²'}</p>
            <label>
              Boundary conditions
              <select
                value={form.boundary}
                onChange={(e) => update('boundary', e.target.value as BoundaryCondition)}
              >
                <option value="fixed">Fixed ends · u = 0</option>
                <option value="insulated">Insulated ends · zero slope</option>
              </select>
            </label>
            <div className="pde-input-grid">
              <label>
                {kind === 'heat' ? 'Diffusivity α' : 'Wave speed c'}
                <input
                  type="number"
                  min="0.001"
                  step="any"
                  value={form.coefficient}
                  onChange={(e) => update('coefficient', Number(e.target.value))}
                />
              </label>
              <label>
                Rod length
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={form.length}
                  onChange={(e) => update('length', Number(e.target.value))}
                />
              </label>
              <label>
                Spatial points
                <input
                  type="number"
                  min="8"
                  max="160"
                  step="1"
                  value={form.points}
                  onChange={(e) => update('points', Number(e.target.value))}
                />
              </label>
              <label>
                Time step Δt
                <input
                  type="number"
                  min="0.0001"
                  step="any"
                  value={form.timeStep}
                  onChange={(e) => update('timeStep', Number(e.target.value))}
                />
              </label>
              <label>
                Duration
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={form.duration}
                  onChange={(e) => update('duration', Number(e.target.value))}
                />
              </label>
            </div>
            <div
              className={`pde-stability ${stability.stability <= stability.limit ? 'stable' : 'unstable'}`}
              role="status"
            >
              <strong>{stability.stability <= stability.limit ? 'Stable' : 'Unstable'}</strong>
              <span>
                Stability number {stability.stability.toFixed(3)} / {stability.limit}
              </span>
            </div>
            <button className="primary-button pde-run" onClick={run}>
              <Play size={15} /> Compute evolution
            </button>
            {error && (
              <p className="pde-error" role="alert">
                {error}
              </p>
            )}
            <p className="pde-note">
              Explicit finite differences · smooth initial displacement matched to the selected boundary. Keep
              the stability number at or below its limit.
            </p>
          </section>
          <section className="pde-visual" aria-label="Computed solution">
            <div className="pde-visual-heading">
              <div>
                <h3>Space–time evolution</h3>
                <p>Position x across the rod · time t from bottom to top</p>
              </div>
              <button
                className="icon-button"
                onClick={() => {
                  setForm(initial)
                  setResult(solvePDE(initial))
                  setFrame(0)
                  setError('')
                }}
                aria-label="Reset equation settings"
                title="Reset settings"
              >
                <RotateCcw size={17} />
              </button>
            </div>
            {result && (
              <>
                <EvolutionCanvas result={result} frame={frame} />
                <div className="pde-time-control">
                  <label htmlFor="pde-time">
                    Time slice <output>{result.times[frame].toFixed(3)}</output>
                  </label>
                  <input
                    id="pde-time"
                    type="range"
                    min="0"
                    max={result.times.length - 1}
                    value={frame}
                    onChange={(e) => setFrame(Number(e.target.value))}
                    aria-valuetext={`Time ${result.times[frame].toFixed(3)}`}
                  />
                </div>
                <div className="pde-legend">
                  <span>−1</span>
                  <i />
                  <span>0</span>
                  <i />
                  <span>+1</span>
                  <span className="pde-run-count">{result.times.length} saved time slices</span>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </Modal>
  )
}
