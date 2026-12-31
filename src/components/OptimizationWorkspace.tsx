import { FormattedInput } from './FormattedInput'
import { useMemo, useState } from 'react'
import { Activity, Play, RotateCcw } from 'lucide-react'
import { optimizeBounded, type OptimizationDirection, type OptimizationResult } from '../lib/optimization'
import { SPECIALIZED_DEFAULTS, useSpecializedState } from '../lib/specializedWorkspace'
import { compileExpression, numeric, type Evaluator } from '../lib/math'
import { MultivariableOptimization } from './MultivariableOptimization'

const presets = [
  { label: 'Parabola', expression: '(x - 2)^2 + 1', lower: -4, upper: 6 },
  { label: 'Cosine with slope', expression: 'cos(3*x) + 0.15*x', lower: -3, upper: 3 },
  { label: 'Quartic well', expression: '0.08*x^4 - 0.7*x^2 + 0.25*x', lower: -3, upper: 3 },
  { label: 'Gaussian peak', expression: 'exp(-x^2) + 0.1*x', lower: -3, upper: 3 },
]
const fmt = (value: number, digits = 5) =>
  Number.isFinite(value) ? Number(value.toPrecision(digits)).toString() : 'undefined'

function ObjectivePlot({
  expression,
  lower,
  upper,
  direction,
  result,
}: {
  expression: string
  lower: number
  upper: number
  direction: OptimizationDirection
  result: OptimizationResult | null
}) {
  const samples = useMemo(() => {
    try {
      const objective: Evaluator = compileExpression(expression, [], ['x'])
      const values = Array.from({ length: 121 }, (_, i) => {
        const x = lower + ((upper - lower) * i) / 120
        try {
          return { x, y: numeric(objective({ x })) }
        } catch {
          return { x, y: NaN }
        }
      })
      return values
    } catch {
      return []
    }
  }, [expression, lower, upper])
  const valid = samples.filter((p) => Number.isFinite(p.y))
  if (!valid.length)
    return (
      <p className="opt-empty" role="status">
        This expression has no finite values in the selected interval.
      </p>
    )
  const minY = Math.min(...valid.map((p) => p.y)),
    maxY = Math.max(...valid.map((p) => p.y))
  const spanY = maxY - minY || 1
  const left = 46,
    top = 20,
    width = 650,
    height = 280
  const xAt = (x: number) => left + ((x - lower) / (upper - lower)) * width
  const yAt = (y: number) => top + height - ((y - minY) / spanY) * height
  let drawing = false
  const path = samples
    .map((point) => {
      if (!Number.isFinite(point.y)) {
        drawing = false
        return ''
      }
      const command = drawing ? 'L' : 'M'
      drawing = true
      return `${command}${xAt(point.x).toFixed(2)},${yAt(point.y).toFixed(2)}`
    })
    .filter(Boolean)
    .join(' ')
  const optX = result ? xAt(result.x) : 0,
    optY = result ? yAt(result.value) : 0
  return (
    <svg
      className="opt-plot"
      viewBox="0 0 720 350"
      role="img"
      aria-label={`Plot of ${expression} from ${fmt(lower)} to ${fmt(upper)} with ${direction === 'minimize' ? 'minimum' : 'maximum'} shown`}
    >
      {[0, 0.25, 0.5, 0.75, 1].map((fraction, i) => (
        <g key={i}>
          <line
            x1={left}
            x2={left + width}
            y1={top + height * fraction}
            y2={top + height * fraction}
            className="opt-gridline"
          />
          <text x={left - 9} y={top + height * fraction + 4} textAnchor="end">
            {fmt(maxY - spanY * fraction, 3)}
          </text>
        </g>
      ))}
      <line x1={left} x2={left + width} y1={top + height} y2={top + height} className="opt-axis" />
      <path d={path} className="opt-function" />
      {result && (
        <>
          <line x1={optX} x2={optX} y1={top} y2={top + height} className="opt-result-guide" />
          <circle cx={optX} cy={optY} r="6" className="opt-result-point" />
          <text
            x={Math.max(left + 8, Math.min(left + width - 8, optX))}
            y={Math.max(top + 15, optY - 12)}
            textAnchor="middle"
            className="opt-point-label"
          >
            ({fmt(result.x)}, {fmt(result.value)})
          </text>
        </>
      )}
      <text x={left} y="327" textAnchor="middle">
        {fmt(lower, 4)}
      </text>
      <text x={left + width} y="327" textAnchor="middle">
        {fmt(upper, 4)}
      </text>
      <text x={left + width / 2} y="347" textAnchor="middle">
        x
      </text>
    </svg>
  )
}

function BoundedOptimizationWorkspace() {
  const [saved, setSaved] = useSpecializedState('optimization')
  const { expression, direction, lower, upper, tolerance, maxIterations } = saved
  const constraintsText = saved.constraints ?? ''
  const update = (patch: Partial<typeof saved>) => setSaved((current) => ({ ...current, ...patch }))
  const setExpression = (expression: string) => update({ expression })
  const setDirection = (direction: OptimizationDirection) => update({ direction })
  const setLower = (lower: number) => update({ lower })
  const setUpper = (upper: number) => update({ upper })
  const setTolerance = (tolerance: number) => update({ tolerance })
  const setMaxIterations = (maxIterations: number) => update({ maxIterations })
  const setConstraints = (constraints: string) => update({ constraints })
  const [result, setResult] = useState<OptimizationResult | null>(null)
  const [error, setError] = useState('')
  const choosePreset = (label: string) => {
    const preset = presets.find((item) => item.label === label)
    if (preset) {
      setExpression(preset.expression)
      setLower(preset.lower)
      setUpper(preset.upper)
      setResult(null)
      setError('')
    }
  }
  const run = () => {
    try {
      setResult(
        optimizeBounded(expression, Number(lower), Number(upper), {
          direction,
          tolerance: Number(tolerance),
          maxIterations: Number(maxIterations),
          constraints: constraintsText
            .split('\n')
            .map((value) => value.trim())
            .filter(Boolean),
        }),
      )
      setError('')
    } catch (cause) {
      setResult(null)
      setError(cause instanceof Error ? cause.message : 'Could not run this optimization.')
    }
  }
  const reset = () => {
    setSaved({ ...SPECIALIZED_DEFAULTS.optimization })
    setResult(null)
    setError('')
  }
  const widths = result?.iterations.map((step) => step.width) ?? []
  const widthPath = widths
    .map(
      (value, index) =>
        `${widths.length < 2 ? 0 : (index / (widths.length - 1)) * 300},${88 - (value / (widths[0] || 1)) * 68}`,
    )
    .join(' ')
  return (
    <section className="optimization-workspace" aria-labelledby="optimization-title">
      <header className="optimization-heading">
        <div>
          <p className="optimization-kicker">NUMERICAL METHODS</p>
          <h1 id="optimization-title">Optimization</h1>
          <p>Find a minimum or maximum inside a bounded interval.</p>
        </div>
        <button className="secondary-button opt-reset" type="button" onClick={reset}>
          <RotateCcw size={15} /> Reset
        </button>
      </header>
      <div className="optimization-layout">
        <section className="optimization-controls" aria-label="Optimization settings">
          <label className="opt-control">
            Objective function
            <select
              value={presets.find((preset) => preset.expression === expression)?.label ?? 'Custom'}
              onChange={(event) => choosePreset(event.target.value)}
            >
              <option>Custom</option>
              {presets.map((preset) => (
                <option key={preset.label}>{preset.label}</option>
              ))}
            </select>
          </label>
          <label className="opt-control">
            f(x)
            <FormattedInput
              aria-label="Objective function f of x"
              spellCheck={false}
              value={expression}
              onChange={(event) => {
                setExpression(event.target.value)
                setResult(null)
              }}
            />
          </label>
          <fieldset className="opt-direction">
            <legend>Search for</legend>
            <div>
              <button
                type="button"
                aria-pressed={direction === 'minimize'}
                className={direction === 'minimize' ? 'chosen' : ''}
                onClick={() => {
                  setDirection('minimize')
                  setResult(null)
                }}
              >
                Minimum
              </button>
              <button
                type="button"
                aria-pressed={direction === 'maximize'}
                className={direction === 'maximize' ? 'chosen' : ''}
                onClick={() => {
                  setDirection('maximize')
                  setResult(null)
                }}
              >
                Maximum
              </button>
            </div>
          </fieldset>
          <fieldset className="opt-bounds">
            <legend>Search interval</legend>
            <div>
              <label>
                Lower bound
                <input
                  aria-label="Lower bound"
                  type="number"
                  step="any"
                  value={lower}
                  onChange={(event) => {
                    setLower(Number(event.target.value))
                    setResult(null)
                  }}
                />
              </label>
              <span aria-hidden="true">to</span>
              <label>
                Upper bound
                <input
                  aria-label="Upper bound"
                  type="number"
                  step="any"
                  value={upper}
                  onChange={(event) => {
                    setUpper(Number(event.target.value))
                    setResult(null)
                  }}
                />
              </label>
            </div>
          </fieldset>
          <label className="opt-control">
            Constraints
            <textarea
              aria-label="Constraints"
              rows={3}
              placeholder={'x >= -1\nx <= 3'}
              value={constraintsText}
              onChange={(event) => {
                setConstraints(event.target.value)
                setResult(null)
              }}
            />
            <span className="opt-help">One constant-bound constraint per line: x ≤ c, x ≥ c, or x = c.</span>
          </label>
          <div className="opt-advanced">
            <label className="opt-control">
              Width tolerance
              <input
                type="number"
                min="0.00000001"
                step="any"
                value={tolerance}
                onChange={(event) => {
                  setTolerance(Number(event.target.value))
                  setResult(null)
                }}
              />
            </label>
            <label className="opt-control">
              Iteration limit
              <input
                type="number"
                min="1"
                max="10000"
                step="1"
                value={maxIterations}
                onChange={(event) => {
                  setMaxIterations(Number(event.target.value))
                  setResult(null)
                }}
              />
            </label>
          </div>
          <button className="primary-button opt-run" type="button" onClick={run}>
            <Play size={16} fill="currentColor" /> Run optimization
          </button>
          {error && (
            <p className="opt-error workspace-error" role="alert">
              {error}
            </p>
          )}
          <p className="opt-note">
            Golden-section search narrows a unimodal objective. Check the plot and interval before
            interpreting a result.
          </p>
        </section>
        <div className="optimization-results">
          <section className="opt-panel opt-chart-panel">
            <div className="opt-panel-heading">
              <div>
                <h2>Objective</h2>
                <p>
                  {expression} · x ∈ [{fmt(lower)}, {fmt(upper)}]
                </p>
              </div>
              <span className="opt-method">GOLDEN SECTION</span>
            </div>
            <ObjectivePlot
              expression={expression}
              lower={lower}
              upper={upper}
              direction={direction}
              result={result}
            />
          </section>
          <section className="opt-panel opt-diagnostics">
            <div className="opt-panel-heading">
              <div>
                <h2>Convergence</h2>
                <p>Interval width by iteration</p>
              </div>
              {result && (
                <span className={result.converged ? 'opt-status' : 'opt-status incomplete'}>
                  {result.converged ? 'Converged' : 'Iteration limit'}
                </span>
              )}
            </div>
            {result ? (
              <>
                <div className="opt-summary">
                  <div>
                    <span>{direction === 'minimize' ? 'Minimum estimate' : 'Maximum estimate'}</span>
                    <strong>{fmt(result.value)}</strong>
                  </div>
                  <div>
                    <span>x at estimate</span>
                    <strong>{fmt(result.x)}</strong>
                  </div>
                  <div>
                    <span>Iterations</span>
                    <strong>{result.iterations.length}</strong>
                  </div>
                  <div>
                    <span>Final interval width</span>
                    <strong>{fmt(result.finalWidth, 4)}</strong>
                  </div>
                </div>
                <p className="opt-feasibility" role="status">
                  <strong>Feasible:</strong> x ∈ [{fmt(result.feasibleInterval[0])},{' '}
                  {fmt(result.feasibleInterval[1])}]
                  {result.constraints.length
                    ? ` · ${result.constraints.filter((item) => item.satisfied).length}/${result.constraints.length} constraints satisfied`
                    : ' · no extra constraints'}
                </p>
                {result.iterations.length > 0 && (
                  <svg
                    className="opt-convergence"
                    viewBox="0 0 300 104"
                    role="img"
                    aria-label={`Interval width decreased from ${fmt(result.initialWidth)} to ${fmt(result.finalWidth)}`}
                  >
                    <line x1="0" x2="300" y1="88" y2="88" />
                    <polyline points={widthPath} />
                    <text x="0" y="102">
                      1
                    </text>
                    <text x="300" y="102" textAnchor="end">
                      {result.iterations.length} iterations
                    </text>
                  </svg>
                )}
                <p className="opt-diagnostic-copy">
                  <Activity size={14} />
                  {result.reason === 'feasible-point'
                    ? 'The constraints leave one feasible point; the objective was evaluated there.'
                    : result.converged
                      ? `Interval width reached the ${fmt(tolerance)} tolerance.`
                      : `Stopped at the ${result.iterations.length}-iteration limit before reaching ${fmt(tolerance)}.`}
                </p>
              </>
            ) : (
              <p className="opt-empty">Run the search to see the estimate and convergence diagnostics.</p>
            )}
          </section>
          {result && (
            <section className="opt-panel opt-history">
              <div className="opt-panel-heading">
                <div>
                  <h2>Iteration history</h2>
                  <p>Current bracket and best sampled value at each step</p>
                </div>
              </div>
              <div className="opt-history-scroll" tabIndex={0} aria-label="Scrollable iteration history">
                <table>
                  <caption className="sr-only">Golden-section iteration history</caption>
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Lower</th>
                      <th scope="col">Upper</th>
                      <th scope="col">Best x</th>
                      <th scope="col">f(x)</th>
                      <th scope="col">Width</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.iterations.map((step) => (
                      <tr key={step.iteration}>
                        <th scope="row">{step.iteration}</th>
                        <td>{fmt(step.lower, 4)}</td>
                        <td>{fmt(step.upper, 4)}</td>
                        <td>{fmt(step.bestX, 5)}</td>
                        <td>{fmt(step.bestValue, 5)}</td>
                        <td>{fmt(step.width, 4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>
    </section>
  )
}

export function OptimizationWorkspace() {
  const [mode, setMode] = useState<'landscape' | 'bounded'>('landscape')
  return (
    <div className="optimization-shell">
      <nav className="optimization-mode" aria-label="Optimization mode">
        <button
          type="button"
          aria-current={mode === 'landscape' ? 'page' : undefined}
          className={mode === 'landscape' ? 'selected' : ''}
          onClick={() => setMode('landscape')}
        >
          2D landscape
        </button>
        <button
          type="button"
          aria-current={mode === 'bounded' ? 'page' : undefined}
          className={mode === 'bounded' ? 'selected' : ''}
          onClick={() => setMode('bounded')}
        >
          1D bounded search
        </button>
      </nav>
      {mode === 'landscape' ? <MultivariableOptimization /> : <BoundedOptimizationWorkspace />}
    </div>
  )
}
