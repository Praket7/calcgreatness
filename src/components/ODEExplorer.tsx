import { FormattedInput } from './FormattedInput'
import { useState } from 'react'
import { Calculator } from 'lucide-react'
import { formatValue } from '../lib/math'
import { solveIVP, type ODESample } from '../lib/ode'
import { solveConstantCoefficientODE } from '../lib/symbolicOde'
import { Modal } from './Modal'

const initial = { expression: 'y', t0: '0', y0: '1', tEnd: '2', steps: '100' }
function ODEPlot({ samples }: { samples: ODESample[] }) {
  const width = 640,
    height = 280,
    pad = { left: 48, right: 18, top: 18, bottom: 34 }
  const ts = samples.map((p) => p.t),
    ys = samples.map((p) => p.y)
  const tMin = Math.min(...ts),
    tMax = Math.max(...ts),
    yMin = Math.min(...ys),
    yMax = Math.max(...ys)
  const tPad = (tMax - tMin) * 0.04 || 1,
    yPad = (yMax - yMin) * 0.12 || Math.max(Math.abs(yMin) * 0.12, 0.5)
  const left = tMin - tPad,
    right = tMax + tPad,
    bottom = yMin - yPad,
    top = yMax + yPad
  const x = (t: number) => pad.left + ((t - left) / (right - left)) * (width - pad.left - pad.right)
  const y = (v: number) =>
    height - pad.bottom - ((v - bottom) / (top - bottom)) * (height - pad.top - pad.bottom)
  const path = samples
    .map((point, i) => `${i ? 'L' : 'M'}${x(point.t).toFixed(2)},${y(point.y).toFixed(2)}`)
    .join(' ')
  return (
    <svg
      className="ode-plot"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Numerical solution plot from t ${formatValue(tMin)} to ${formatValue(tMax)}. Initial y ${formatValue(ys[0])}, final y ${formatValue(ys[ys.length - 1])}.`}
    >
      <rect
        x={pad.left}
        y={pad.top}
        width={width - pad.left - pad.right}
        height={height - pad.top - pad.bottom}
        fill="#fcfcfe"
        stroke="#e5e8f0"
      />
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f} className="ode-grid">
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={pad.top + f * (height - pad.top - pad.bottom)}
            y2={pad.top + f * (height - pad.top - pad.bottom)}
          />
          <line
            y1={pad.top}
            y2={height - pad.bottom}
            x1={pad.left + f * (width - pad.left - pad.right)}
            x2={pad.left + f * (width - pad.left - pad.right)}
          />
        </g>
      ))}
      <path
        d={path}
        fill="none"
        stroke="#6658d3"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={x(ts[0])} cy={y(ys[0])} r="4" fill="#6658d3" />
      <circle cx={x(ts[ts.length - 1])} cy={y(ys[ys.length - 1])} r="4" fill="#6658d3" />
      <text x={pad.left} y={height - 9}>
        t = {formatValue(tMin)}
      </text>
      <text x={width - pad.right} y={height - 9} textAnchor="end">
        t = {formatValue(tMax)}
      </text>
      <text x={pad.left - 8} y={pad.top + 4} textAnchor="end">
        {formatValue(yMax)}
      </text>
      <text x={pad.left - 8} y={height - pad.bottom + 4} textAnchor="end">
        {formatValue(yMin)}
      </text>
    </svg>
  )
}

export function ODEExplorer({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState(initial),
    [samples, setSamples] = useState<ODESample[] | null>(null),
    [error, setError] = useState('')
  const [mode, setMode] = useState<'symbolic' | 'numerical'>('symbolic')
  const [symbolic, setSymbolic] = useState({ a: '1', b: '0', c: '1', t0: '0', y0: '1', v0: '0', tEnd: '6' })
  const [symbolicResult, setSymbolicResult] = useState<ReturnType<typeof solveConstantCoefficientODE> | null>(
    null,
  )
  const update = (key: keyof typeof initial, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    setError('')
  }
  const updateSymbolic = (key: keyof typeof symbolic, value: string) => {
    setSymbolic((current) => ({ ...current, [key]: value }))
    setError('')
    setSymbolicResult(null)
    setSamples(null)
  }
  const chooseMode = (next: 'symbolic' | 'numerical') => {
    setMode(next)
    setError('')
    setSymbolicResult(null)
    setSamples(null)
  }
  const solveSymbolic = () => {
    setError('')
    setSymbolicResult(null)
    setSamples(null)
    try {
      const number = (name: string, value: string) => {
        if (!value.trim() || !Number.isFinite(Number(value)))
          throw new Error(`${name} must be a finite number.`)
        return Number(value)
      }
      const result = solveConstantCoefficientODE({
        a: number('a', symbolic.a),
        b: number('b', symbolic.b),
        c: number('c', symbolic.c),
        t0: number('Initial t', symbolic.t0),
        y0: number('Initial y', symbolic.y0),
        v0: number('Initial y′', symbolic.v0),
        tEnd: number('Final t', symbolic.tEnd),
      })
      setSymbolicResult(result)
      setSamples(
        Array.from({ length: 121 }, (_, i) => {
          const t = Number(symbolic.t0) + ((Number(symbolic.tEnd) - Number(symbolic.t0)) * i) / 120
          return { t, y: result.evaluate(t) }
        }),
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to solve this equation.')
    }
  }
  const run = () => {
    setError('')
    setSamples(null)
    try {
      const number = (name: string, value: string) => {
        if (!value.trim() || !Number.isFinite(Number(value)))
          throw new Error(`${name} must be a finite number.`)
        return Number(value)
      }
      setSamples(
        solveIVP({
          expression: form.expression,
          t0: number('Initial t', form.t0),
          y0: number('Initial y', form.y0),
          tEnd: number('Final t', form.tEnd),
          steps: number('Step count', form.steps),
        }),
      )
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message.split('\n')[0] : 'Unable to solve this initial value problem.',
      )
    }
  }
  return (
    <Modal title="Differential equation explorer" onClose={onClose} wide>
      <div className="ode-body">
        <div className="root-mode-switch" role="group" aria-label="Equation solver">
          <button type="button" aria-pressed={mode === 'symbolic'} onClick={() => chooseMode('symbolic')}>
            Symbolic linear ODE
          </button>
          <button type="button" aria-pressed={mode === 'numerical'} onClick={() => chooseMode('numerical')}>
            Numerical IVP
          </button>
        </div>
        {mode === 'symbolic' ? (
          <>
            <p className="ode-intro">
              Solve <code>a y″ + b y′ + c y = 0</code> exactly for constant real coefficients. Set{' '}
              <code>a = 0</code> for a first-order equation.
            </p>
            <div className="ode-fields ode-symbolic-coefficients">
              {(
                [
                  ['a', 'Coefficient a'],
                  ['b', 'Coefficient b'],
                  ['c', 'Coefficient c'],
                  ['t0', 'Initial t'],
                  ['y0', 'y(t₀)'],
                  ['v0', 'y′(t₀)'],
                  ['tEnd', 'Plot through t'],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    aria-label={label}
                    type="number"
                    step="any"
                    value={symbolic[key]}
                    onChange={(e) => updateSymbolic(key, e.target.value)}
                  />
                </label>
              ))}
            </div>
            <p className="ode-hint">
              Second order needs both initial values. For first order only y(t₀) is used. Nonhomogeneous
              forcing, variable coefficients, nonlinear equations and symbolic parameters are outside this
              solver.
            </p>
            <button className="primary-button ode-run" onClick={solveSymbolic}>
              <Calculator size={16} /> Solve symbolically
            </button>
          </>
        ) : (
          <>
            <p className="ode-intro">
              Approximate <code>y′ = f(t, y)</code> with fixed-step fourth-order Runge–Kutta.
            </p>
            <label className="ode-expression">
              Derivative <span>f(t, y)</span>
              <FormattedInput
                aria-label="Derivative f(t, y)"
                value={form.expression}
                onChange={(e) => update('expression', e.target.value)}
                spellCheck={false}
              />
            </label>
            <div className="ode-fields">
              {(
                [
                  ['t0', 'Initial t'],
                  ['y0', 'Initial y'],
                  ['tEnd', 'Final t'],
                  ['steps', 'Steps'],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    type="number"
                    step={key === 'steps' ? '1' : 'any'}
                    value={form[key]}
                    onChange={(e) => update(key, e.target.value)}
                  />
                </label>
              ))}
            </div>
            <p className="ode-hint">
              Expressions can use <code>t</code>, <code>y</code>, constants, and supported math functions. The
              interval may run forward or backward; steps must be an integer from 1 to 10,000.
            </p>
            <button className="primary-button ode-run" onClick={run}>
              <Calculator size={16} /> Solve and plot
            </button>
          </>
        )}
        {error && (
          <div className="lab-error" role="alert">
            {error}
          </div>
        )}
        {symbolicResult && mode === 'symbolic' && (
          <section className="ode-symbolic-result" aria-label="Symbolic solution">
            <p className="ode-solution-label">Solution satisfying the initial conditions</p>
            <output className="ode-formula" aria-live="polite">
              y(t) = {symbolicResult.formula}
            </output>
            <div className="nonlinear-diagnostics" role="status">
              <span>
                <strong>Order:</strong> {symbolicResult.order}
              </span>
              <span>
                <strong>Substitution residual:</strong> max |a y″ + b y′ + c y| ={' '}
                {formatValue(symbolicResult.maxSubstitutionResidual)}
              </span>
              <span>
                <strong>Initial value check:</strong> {formatValue(symbolicResult.initialValueResidual)}
              </span>
              {symbolicResult.initialSlopeResidual !== null && (
                <span>
                  <strong>Initial slope check:</strong> {formatValue(symbolicResult.initialSlopeResidual)}
                </span>
              )}
            </div>
            <p className="ode-hint">
              The residual is evaluated numerically at 65 points across the displayed interval; it is not a
              formal proof or a floating-point error bound.
            </p>
          </section>
        )}
        {samples && (
          <section
            className="ode-result"
            aria-label={
              symbolicResult && mode === 'symbolic' ? 'Symbolic solution plot' : 'Numerical solution'
            }
          >
            <div className="ode-summary" role="status">
              <span>y({formatValue(samples.at(-1)!.t)})</span>
              <strong>{formatValue(samples.at(-1)!.y)}</strong>
              <small>{samples.length} computed points</small>
            </div>
            <ODEPlot samples={samples} />
          </section>
        )}
      </div>
    </Modal>
  )
}
