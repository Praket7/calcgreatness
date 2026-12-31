import { FormattedInput } from './FormattedInput'
import { useState } from 'react'
import { Activity, Waypoints } from 'lucide-react'
import { continueRoot, type ContinuationResult } from '../lib/continuation'
import { formatValue } from '../lib/math'
import { Modal } from './Modal'

const defaults = {
  expression: 'x^2 - a',
  parameter: 'a',
  start: '1',
  end: '4',
  initialX: '1',
  tolerance: '0.000001',
  step: '0.12',
  maxSteps: '120',
}

function BranchPlot({ result }: { result: ContinuationResult }) {
  const points = result.points
  if (points.length < 2)
    return <p className="continuation-empty">Run continuation to see the tracked branch.</p>
  const width = 620,
    height = 240,
    pad = 30
  const xs = points.map((point) => point.parameter),
    ys = points.map((point) => point.x)
  const xMin = Math.min(...xs),
    xMax = Math.max(...xs),
    yMin = Math.min(...ys),
    yMax = Math.max(...ys)
  const xSpan = xMax - xMin || 1,
    ySpan = yMax - yMin || 1
  const px = (value: number) => pad + ((value - xMin) / xSpan) * (width - 2 * pad)
  const py = (value: number) => height - pad - ((value - yMin) / ySpan) * (height - 2 * pad)
  return (
    <svg
      className="continuation-plot"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Tracked solution branch, unknown x plotted against parameter"
    >
      <line x1={pad} x2={width - pad} y1={height - pad} y2={height - pad} />
      <line x1={pad} x2={pad} y1={pad} y2={height - pad} />
      <polyline points={points.map((point) => `${px(point.parameter)},${py(point.x)}`).join(' ')} />
      {points.map((point) => (
        <circle key={point.step} cx={px(point.parameter)} cy={py(point.x)} r="2.2" />
      ))}
      <text x={width - pad} y={height - 7} textAnchor="end">
        parameter
      </text>
      <text x={pad + 5} y={pad + 10}>
        x
      </text>
    </svg>
  )
}

export function ContinuationWorkbench({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState(defaults)
  const [result, setResult] = useState<ContinuationResult | null>(null)
  const [error, setError] = useState('')
  const update = (key: keyof typeof defaults, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    setError('')
  }
  const run = () => {
    setResult(null)
    setError('')
    try {
      const number = (label: string, value: string) => {
        if (!value.trim() || !Number.isFinite(Number(value)))
          throw new Error(`${label} must be a finite number.`)
        return Number(value)
      }
      setResult(
        continueRoot({
          expression: form.expression,
          parameter: form.parameter,
          startParameter: number('Start parameter', form.start),
          endParameter: number('Target parameter', form.end),
          initialX: number('Initial x', form.initialX),
          tolerance: number('Tolerance', form.tolerance),
          initialStep: number('Arc step', form.step),
          maxSteps: number('Maximum steps', form.maxSteps),
        }),
      )
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message.split('\n')[0] : 'Could not track this solution branch.',
      )
    }
  }
  const last = result?.points.at(-1)
  return (
    <Modal title="Continuation solver" onClose={onClose} wide>
      <div className="continuation-workbench">
        <p className="continuation-intro">
          Follow one root of <code>F(x, parameter) = 0</code> as the parameter changes. Start x selects the
          branch.
        </p>
        <label className="continuation-expression">
          Equation F(x, parameter)
          <FormattedInput
            aria-label="Equation F of x and parameter"
            value={form.expression}
            onChange={(event) => update('expression', event.target.value)}
            spellCheck={false}
          />
        </label>
        <div className="continuation-fields">
          <label>
            Parameter
            <input
              aria-label="Parameter name"
              value={form.parameter}
              onChange={(event) => update('parameter', event.target.value)}
              spellCheck={false}
            />
          </label>
          <label>
            Start parameter
            <input
              aria-label="Start parameter"
              type="number"
              step="any"
              value={form.start}
              onChange={(event) => update('start', event.target.value)}
            />
          </label>
          <label>
            Target parameter
            <input
              aria-label="Target parameter"
              type="number"
              step="any"
              value={form.end}
              onChange={(event) => update('end', event.target.value)}
            />
          </label>
          <label>
            Starting x
            <input
              aria-label="Starting x"
              type="number"
              step="any"
              value={form.initialX}
              onChange={(event) => update('initialX', event.target.value)}
            />
          </label>
          <label>
            Tolerance
            <input
              aria-label="Tolerance"
              type="number"
              min="0"
              step="any"
              value={form.tolerance}
              onChange={(event) => update('tolerance', event.target.value)}
            />
          </label>
          <label>
            Arc step
            <input
              aria-label="Initial arc step"
              type="number"
              min="0"
              step="any"
              value={form.step}
              onChange={(event) => update('step', event.target.value)}
            />
          </label>
          <label>
            Max steps
            <input
              aria-label="Maximum continuation steps"
              type="number"
              min="1"
              max="1000"
              step="1"
              value={form.maxSteps}
              onChange={(event) => update('maxSteps', event.target.value)}
            />
          </label>
        </div>
        <p className="continuation-help">
          Example: <code>x^2 - a</code> with parameter <code>a</code>. The arc step controls distance along
          the branch and adapts after correction.
        </p>
        <button className="primary-button continuation-run" onClick={run}>
          <Waypoints size={16} /> Track branch
        </button>
        {error && (
          <div className="lab-error" role="alert">
            {error}
          </div>
        )}
        {result && (
          <section className="continuation-result" aria-label="Continuation results">
            <div className="continuation-summary" role="status">
              <strong
                className={result.reachedTarget ? 'continuation-status' : 'continuation-status incomplete'}
              >
                {result.reachedTarget ? 'Target reached' : 'Stopped before target'}
              </strong>
              <span>{result.points.length - 1} accepted steps</span>
              <span>{result.rejectedSteps} rejected steps</span>
              <span>
                Arc step {formatValue(result.minStep)}–{formatValue(result.maxStep)}
              </span>
              {last && <span>Final residual {formatValue(last.residual)}</span>}
            </div>
            <div className="continuation-visual">
              <div>
                <h3>Tracked branch</h3>
                <p>x against parameter</p>
                <BranchPlot result={result} />
              </div>
              <div className="continuation-table-wrap">
                <table className="continuation-table">
                  <caption>Corrector diagnostics</caption>
                  <thead>
                    <tr>
                      <th scope="col">Step</th>
                      <th scope="col">Parameter</th>
                      <th scope="col">x</th>
                      <th scope="col">Residual</th>
                      <th scope="col">Newton</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.points.map((point) => (
                      <tr key={point.step}>
                        <th scope="row">{point.step}</th>
                        <td>{formatValue(point.parameter)}</td>
                        <td>{formatValue(point.x)}</td>
                        <td>{formatValue(point.residual)}</td>
                        <td>{point.correctionIterations}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            {!result.reachedTarget && (
              <p className="continuation-limit" role="status">
                <Activity size={15} /> The branch did not reach the target within the step budget or became
                numerically difficult. Try a smaller arc step or a closer target.
              </p>
            )}
          </section>
        )}
        <p className="continuation-note">
          Pseudo-arclength continuation can follow folds, but finite-difference derivatives and a single local
          branch do not prove uniqueness or detect every bifurcation. Singular points may stop tracking.
        </p>
      </div>
    </Modal>
  )
}
