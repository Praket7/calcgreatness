import { FormattedInput } from './FormattedInput'
import { useState } from 'react'
import { Activity, Calculator } from 'lucide-react'
import { findRoot, type RootMethod, type RootResult } from '../lib/rootFinding'
import { evaluateInterval, isolateRoots, type Interval, type RootIsolation } from '../lib/interval'
import { formatValue } from '../lib/math'
import { Modal } from './Modal'

const methods: { id: RootMethod; label: string; description: string }[] = [
  { id: 'bisection', label: 'Bisection', description: 'Reliable when the interval brackets a sign change.' },
  { id: 'newton', label: 'Newton', description: 'Fast near a root; uses a numerical derivative.' },
  { id: 'secant', label: 'Secant', description: 'Uses two guesses without a derivative.' },
]
const initial = {
  expression: 'x^2 - 2',
  lower: '1',
  upper: '2',
  guess: '1',
  second: '2',
  tolerance: '0.000001',
  iterations: '40',
}

function ConvergencePlot({ result }: { result: RootResult }) {
  const plotted = result.steps.filter((step) => Number.isFinite(step.error))
  const values = plotted.map((step) => Math.max(step.error, Number.MIN_VALUE))
  if (!values.length) return <p className="root-plot-empty">The initial guess already meets the tolerance.</p>
  const width = 520,
    height = 168,
    left = 48,
    right = 14,
    top = 12,
    bottom = 28
  const logs = values.map(Math.log10),
    min = Math.min(...logs),
    max = Math.max(...logs)
  const span = Math.max(max - min, 1)
  const x = (i: number) =>
    left +
    (values.length === 1 ? (width - left - right) / 2 : (i * (width - left - right)) / (values.length - 1))
  const y = (v: number) => top + ((max - Math.log10(v)) / span) * (height - top - bottom)
  const points = values.map((value, i) => `${x(i)},${y(value)}`).join(' ')
  return (
    <svg
      className="root-convergence"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Convergence plot showing estimate error by iteration"
    >
      {[0, 0.5, 1].map((fraction, i) => (
        <g key={i}>
          <line
            x1={left}
            x2={width - right}
            y1={top + fraction * (height - top - bottom)}
            y2={top + fraction * (height - top - bottom)}
          />
          <text x={left - 7} y={top + fraction * (height - top - bottom) + 4} textAnchor="end">
            10^{formatValue(max - fraction * span)}
          </text>
        </g>
      ))}
      <polyline
        points={points}
        fill="none"
        stroke="#6254db"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {values.map((value, i) => (
        <circle key={i} cx={x(i)} cy={y(value)} r="3.2" fill="#6254db" />
      ))}
      <text x={left} y={height - 7}>
        iteration {plotted[0].iteration}
      </text>
      <text x={width - right} y={height - 7} textAnchor="end">
        iteration {plotted.at(-1)!.iteration}
      </text>
    </svg>
  )
}

export function RootFindingWorkbench({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<'methods' | 'interval'>('methods')
  const [method, setMethod] = useState<RootMethod>('bisection')
  const [form, setForm] = useState(initial)
  const [result, setResult] = useState<RootResult | null>(null)
  const [error, setError] = useState('')
  const update = (key: keyof typeof initial, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    setError('')
  }
  const run = () => {
    setError('')
    setResult(null)
    try {
      const number = (label: string, value: string) => {
        if (!value.trim() || !Number.isFinite(Number(value)))
          throw new Error(`${label} must be a finite number.`)
        return Number(value)
      }
      setResult(
        findRoot({
          expression: form.expression,
          method,
          ...(method === 'bisection'
            ? { lower: number('Lower bound', form.lower), upper: number('Upper bound', form.upper) }
            : { initial: number('Initial guess', form.guess) }),
          ...(method === 'secant' ? { second: number('Second guess', form.second) } : {}),
          tolerance: number('Tolerance', form.tolerance),
          maxIterations: number('Maximum iterations', form.iterations),
        }),
      )
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message.split('\n')[0] : 'Unable to find a root with these settings.',
      )
    }
  }
  const completedIterations = result?.steps.filter((step) => step.iteration > 0).length ?? 0
  return (
    <Modal title="Root finding" onClose={onClose} wide>
      <div className="root-mode-switch" role="group" aria-label="Root analysis mode">
        <button type="button" aria-pressed={mode === 'methods'} onClick={() => setMode('methods')}>
          Numerical methods
        </button>
        <button type="button" aria-pressed={mode === 'interval'} onClick={() => setMode('interval')}>
          Interval analysis
        </button>
      </div>
      {mode === 'interval' ? (
        <IntervalAnalysis />
      ) : (
        <>
          <div className="root-workbench">
            <label className="root-expression">
              Function f(x)
              <input
                aria-label="Function f(x)"
                value={form.expression}
                onChange={(e) => update('expression', e.target.value)}
                spellCheck={false}
              />
            </label>
            <div className="root-methods" role="group" aria-label="Root finding method">
              {methods.map((item) => (
                <button
                  type="button"
                  aria-pressed={method === item.id}
                  className={method === item.id ? 'root-method selected' : 'root-method'}
                  key={item.id}
                  onClick={() => {
                    setMethod(item.id)
                    setResult(null)
                    setError('')
                  }}
                >
                  <strong>{item.label}</strong>
                  <span>{item.description}</span>
                </button>
              ))}
            </div>
            <div className="root-fields">
              {method === 'bisection' ? (
                <>
                  <label>
                    Lower bound
                    <input
                      aria-label="Lower bound"
                      type="number"
                      step="any"
                      value={form.lower}
                      onChange={(e) => update('lower', e.target.value)}
                    />
                  </label>
                  <label>
                    Upper bound
                    <input
                      aria-label="Upper bound"
                      type="number"
                      step="any"
                      value={form.upper}
                      onChange={(e) => update('upper', e.target.value)}
                    />
                  </label>
                </>
              ) : (
                <label>
                  Initial guess
                  <input
                    aria-label="Initial guess"
                    type="number"
                    step="any"
                    value={form.guess}
                    onChange={(e) => update('guess', e.target.value)}
                  />
                </label>
              )}
              {method === 'secant' && (
                <label>
                  Second guess
                  <input
                    aria-label="Second guess"
                    type="number"
                    step="any"
                    value={form.second}
                    onChange={(e) => update('second', e.target.value)}
                  />
                </label>
              )}
              <label>
                Tolerance
                <input
                  aria-label="Tolerance"
                  type="number"
                  min="0"
                  step="any"
                  value={form.tolerance}
                  onChange={(e) => update('tolerance', e.target.value)}
                />
              </label>
              <label>
                Max iterations
                <input
                  aria-label="Maximum iterations"
                  type="number"
                  min="1"
                  max="100"
                  step="1"
                  value={form.iterations}
                  onChange={(e) => update('iterations', e.target.value)}
                />
              </label>
            </div>
            <button className="primary-button root-run" onClick={run}>
              <Calculator size={16} /> Find root
            </button>
            {error && (
              <div className="lab-error" role="alert">
                {error}
              </div>
            )}
            {result && (
              <section className="root-result" aria-label="Root finding results">
                <div className="root-summary" role="status">
                  <span>Estimate</span>
                  <strong>{formatValue(result.root)}</strong>
                  <span>Residual</span>
                  <strong>{formatValue(result.residual)}</strong>
                  <span className={result.converged ? 'root-status' : 'root-status incomplete'}>
                    {result.converged
                      ? `Converged in ${completedIterations} steps`
                      : `Stopped after ${completedIterations} steps`}
                  </span>
                </div>
                <div className="root-result-grid">
                  <section className="root-plot-panel">
                    <h3>Step error</h3>
                    <p>Absolute change in x, on a log scale.</p>
                    <ConvergencePlot result={result} />
                  </section>
                  <div className="root-table-wrap">
                    <table className="root-table">
                      <caption>Iteration details</caption>
                      <thead>
                        <tr>
                          <th scope="col">Step</th>
                          <th scope="col">x</th>
                          <th scope="col">f(x)</th>
                          <th scope="col">Error</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.steps.map((step) => (
                          <tr key={step.iteration}>
                            <th scope="row">{step.iteration}</th>
                            <td>{formatValue(step.x)}</td>
                            <td>{formatValue(step.fx)}</td>
                            <td>{Number.isFinite(step.error) ? formatValue(step.error) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                {!result.converged && (
                  <p className="root-limit" role="status">
                    <Activity size={15} /> Tolerance was not reached. Increase the iteration limit or try a
                    different starting value.
                  </p>
                )}
              </section>
            )}
            <p className="root-note">
              Newton uses a central difference estimate for f′(x). A small residual or step size is a
              numerical stopping signal, not a proof that a root exists.
            </p>
          </div>
        </>
      )}
    </Modal>
  )
}

function IntervalAnalysis() {
  const [expression, setExpression] = useState('x^2 - 2')
  const [lower, setLower] = useState('1')
  const [upper, setUpper] = useState('2')
  const [tolerance, setTolerance] = useState('0.001')
  const [range, setRange] = useState<Interval | null>(null)
  const [roots, setRoots] = useState<RootIsolation | null>(null)
  const [error, setError] = useState('')
  const run = (action: 'range' | 'roots') => {
    setError('')
    setRange(null)
    setRoots(null)
    try {
      const number = (label: string, value: string) => {
        if (!value.trim() || !Number.isFinite(Number(value)))
          throw new Error(`${label} must be a finite number.`)
        return Number(value)
      }
      const bounds = { lower: number('Lower bound', lower), upper: number('Upper bound', upper) }
      if (bounds.lower >= bounds.upper) throw new Error('Lower bound must be less than upper bound.')
      if (action === 'range') setRange(evaluateInterval(expression, bounds))
      else setRoots(isolateRoots(expression, bounds, number('Width tolerance', tolerance)))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to evaluate this interval.')
    }
  }
  return (
    <div className="root-workbench interval-workbench">
      <p className="interval-intro">
        Compute conservative function bounds or find small intervals that may contain zeros.
      </p>
      <label className="root-expression">
        Function f(x)
        <FormattedInput
          aria-label="Interval function f(x)"
          value={expression}
          onChange={(e) => setExpression(e.target.value)}
          spellCheck={false}
        />
      </label>
      <div className="root-fields interval-fields">
        <label>
          Lower bound
          <input
            aria-label="Interval lower bound"
            type="number"
            step="any"
            value={lower}
            onChange={(e) => setLower(e.target.value)}
          />
        </label>
        <label>
          Upper bound
          <input
            aria-label="Interval upper bound"
            type="number"
            step="any"
            value={upper}
            onChange={(e) => setUpper(e.target.value)}
          />
        </label>
        <label>
          Root interval width
          <input
            aria-label="Root interval width tolerance"
            type="number"
            min="0"
            step="any"
            value={tolerance}
            onChange={(e) => setTolerance(e.target.value)}
          />
        </label>
      </div>
      <div className="interval-actions">
        <button type="button" className="primary-button" onClick={() => run('range')}>
          Evaluate range
        </button>
        <button type="button" className="secondary-button" onClick={() => run('roots')}>
          Isolate possible roots
        </button>
      </div>
      {error && (
        <div className="lab-error" role="alert">
          {error}
        </div>
      )}
      {range && (
        <section className="interval-result" aria-label="Interval evaluation result" aria-live="polite">
          <h3>Enclosure of f(x)</h3>
          <p>
            [{formatValue(range.lower)}, {formatValue(range.upper)}]
          </p>
          <span>
            Every value of f(x) over the input interval is enclosed by these bounds, subject to floating-point
            arithmetic.
          </span>
        </section>
      )}
      {roots && (
        <section className="interval-result" aria-label="Root isolation result" aria-live="polite">
          <h3>Possible root intervals</h3>
          {roots.intervals.length ? (
            <ul className="interval-root-list">
              {roots.intervals.map((root, index) => (
                <li key={index}>
                  [{formatValue(root.lower)}, {formatValue(root.upper)}]
                </li>
              ))}
            </ul>
          ) : (
            <p>No zero is possible in the requested interval.</p>
          )}
          <span>
            {roots.complete
              ? `Checked ${roots.examined} intervals. Each listed interval has width at most the requested tolerance.`
              : `Stopped after ${roots.examined} intervals; remaining regions were not checked. Increase the interval limit in the API or use a wider tolerance.`}
          </span>
          <span>
            These are possible-root enclosures from interval exclusion. They do not prove a root exists, and
            dependency overestimation can leave extra intervals.
          </span>
        </section>
      )}
      <p className="root-note">
        Supported: x, pi, e, +, −, ×, ÷, integer constant powers, sin, cos, exp, log, sqrt, and abs.
        Trigonometric bounds assume radians. Arithmetic uses IEEE 754 outward rounding; JavaScript
        transcendental functions have implementation-dependent rounding. Unsupported forms and intervals
        crossing function singularities are rejected.
      </p>
    </div>
  )
}
