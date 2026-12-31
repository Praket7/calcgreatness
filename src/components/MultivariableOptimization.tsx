import { FormattedInput } from './FormattedInput'
import { useMemo, useState } from 'react'
import { Play, RotateCcw } from 'lucide-react'
import {
  contourSegments,
  minimize2D,
  type DescentMethod,
  type MultivariableResult,
} from '../lib/multivariableOptimization'

const presets = [
  {
    name: 'Quadratic bowl',
    expression: '(x - 1)^2 + 2*(y + 2)^2',
    start: [4, 3],
    minimum: [1, -2, 0],
    bounds: [-5, 5],
  },
  {
    name: 'Rosenbrock valley',
    expression: '100*(y - x^2)^2 + (1 - x)^2',
    start: [-1.2, 1],
    minimum: [1, 1, 0],
    bounds: [-2, 2],
  },
  {
    name: 'Himmelblau',
    expression: '(x^2 + y - 11)^2 + (x + y^2 - 7)^2',
    start: [3, 2],
    minimum: [3, 2, 0],
    bounds: [-6, 6],
  },
  { name: 'Custom', expression: '(x - 1)^2 + (y + 1)^2', start: [3, 3], minimum: null, bounds: [-5, 5] },
]
const number = (value: number, digits = 4) =>
  Number.isFinite(value) ? Number(value.toPrecision(digits)).toString() : 'undefined'
type Preset = (typeof presets)[number]

function Landscape({
  expression,
  bounds,
  result,
}: {
  expression: string
  bounds: [number, number]
  result: MultivariableResult | null
}) {
  const contours = useMemo(() => {
    try {
      return contourSegments(expression, bounds)
    } catch {
      return []
    }
  }, [expression, bounds])
  const at = (value: number) => 24 + ((value - bounds[0]) / (bounds[1] - bounds[0])) * 512
  const path = (points: [number, number][]) =>
    points.map(([x, y], i) => `${i ? 'L' : 'M'}${at(x).toFixed(1)},${536 - (at(y) - 24)}`).join(' ')
  return (
    <svg
      className="landscape-plot"
      viewBox="0 0 560 560"
      role="img"
      aria-label={`Contour map of ${expression}${result ? ` with a ${result.iterations} step descent path` : ''}`}
    >
      <rect x="24" y="24" width="512" height="512" className="landscape-background" />
      {[0, 0.25, 0.5, 0.75, 1].map((fraction, i) => {
        const coordinate = bounds[0] + (bounds[1] - bounds[0]) * fraction
        const pixel = 24 + fraction * 512
        return (
          <g key={i}>
            <line x1={pixel} x2={pixel} y1="24" y2="536" className="landscape-grid" />
            <line
              x1="24"
              x2="536"
              y1={536 - fraction * 512}
              y2={536 - fraction * 512}
              className="landscape-grid"
            />
            <text x={pixel} y="553" textAnchor="middle">
              {number(coordinate, 3)}
            </text>
            <text x="18" y={540 - fraction * 512} textAnchor="end">
              {number(coordinate, 3)}
            </text>
          </g>
        )
      })}
      {contours.map((segment, index) => (
        <path key={`${index}-${segment.level}`} d={path(segment.points)} className="landscape-contour" />
      ))}
      {result && (
        <>
          <path
            d={path(result.path.map((point) => [point.x, point.y] as [number, number]))}
            className="landscape-descent"
          />
          <circle
            cx={at(result.path[0].x)}
            cy={536 - (at(result.path[0].y) - 24)}
            r="5"
            className="landscape-start"
          />
          <circle
            cx={at(result.path.at(-1)!.x)}
            cy={536 - (at(result.path.at(-1)!.y) - 24)}
            r="6"
            className="landscape-end"
          />
        </>
      )}
      <text x="530" y="520" textAnchor="end" className="landscape-axis-label">
        x
      </text>
      <text x="30" y="42" className="landscape-axis-label">
        y
      </text>
    </svg>
  )
}

export function MultivariableOptimization() {
  const [presetName, setPresetName] = useState('Quadratic bowl')
  const [expression, setExpression] = useState(presets[0].expression)
  const [startX, setStartX] = useState(4),
    [startY, setStartY] = useState(3)
  const [bounds, setBounds] = useState<[number, number]>([-5, 5])
  const [method, setMethod] = useState<DescentMethod>('adam')
  const [learningRate, setLearningRate] = useState(0.08),
    [tolerance, setTolerance] = useState(0.0001),
    [limit, setLimit] = useState(500)
  const [result, setResult] = useState<MultivariableResult | null>(null),
    [error, setError] = useState('')
  const [known, setKnown] = useState<Preset['minimum']>(presets[0].minimum)
  const choose = (name: string) => {
    const item = presets.find((preset) => preset.name === name)!
    setPresetName(name)
    setExpression(item.expression)
    setStartX(item.start[0])
    setStartY(item.start[1])
    setBounds(item.bounds as [number, number])
    setKnown(item.minimum)
    setResult(null)
    setError('')
  }
  const run = () => {
    try {
      if (!bounds.every(Number.isFinite) || bounds[0] >= bounds[1])
        throw new Error('Enter finite plot bounds with minimum less than maximum.')
      if (startX < bounds[0] || startX > bounds[1] || startY < bounds[0] || startY > bounds[1])
        throw new Error('Place the starting point inside the plotted x and y bounds.')
      setResult(
        minimize2D(
          expression,
          { x: Number(startX), y: Number(startY) },
          {
            method,
            learningRate: Number(learningRate),
            tolerance: Number(tolerance),
            maxIterations: Number(limit),
          },
        ),
      )
      setError('')
    } catch (cause) {
      setResult(null)
      setError(cause instanceof Error ? cause.message : 'Could not run descent.')
    }
  }
  const reset = () => {
    choose('Quadratic bowl')
    setMethod('adam')
    setLearningRate(0.08)
    setTolerance(0.0001)
    setLimit(500)
  }
  const status = result?.converged
    ? 'Gradient tolerance met'
    : result?.reason === 'diverged'
      ? 'Diverged'
      : result
        ? 'Iteration limit'
        : ''
  const knownDistance =
    result && known ? Math.hypot(result.path.at(-1)!.x - known[0], result.path.at(-1)!.y - known[1]) : null
  return (
    <section className="optimization-workspace landscape-workspace" aria-labelledby="optimization-title">
      <header className="optimization-heading">
        <div>
          <p className="optimization-kicker">NUMERICAL METHODS · TWO VARIABLES</p>
          <h1 id="optimization-title">Optimization landscape</h1>
          <p>Follow a local descent path across objective contours.</p>
        </div>
        <button className="secondary-button opt-reset" type="button" onClick={reset}>
          <RotateCcw size={15} /> Reset
        </button>
      </header>
      <div className="landscape-layout">
        <section className="landscape-controls" aria-label="Gradient descent settings">
          <label className="opt-control">
            Example
            <select value={presetName} onChange={(event) => choose(event.target.value)}>
              {presets.map((item) => (
                <option key={item.name}>{item.name}</option>
              ))}
            </select>
          </label>
          <label className="opt-control">
            Objective f(x, y)
            <FormattedInput
              spellCheck={false}
              value={expression}
              onChange={(event) => {
                setPresetName('Custom')
                setKnown(null)
                setExpression(event.target.value)
                setResult(null)
              }}
            />
          </label>
          <div className="landscape-pair">
            <label className="opt-control">
              Start x
              <input
                aria-label="Starting x coordinate"
                type="number"
                step="any"
                value={startX}
                onChange={(event) => {
                  setStartX(Number(event.target.value))
                  setResult(null)
                }}
              />
            </label>
            <label className="opt-control">
              Start y
              <input
                aria-label="Starting y coordinate"
                type="number"
                step="any"
                value={startY}
                onChange={(event) => {
                  setStartY(Number(event.target.value))
                  setResult(null)
                }}
              />
            </label>
          </div>
          <div className="landscape-pair">
            <label className="opt-control">
              Plot min
              <input
                aria-label="Plot lower bound"
                type="number"
                step="any"
                value={bounds[0]}
                onChange={(event) => {
                  setBounds([Number(event.target.value), bounds[1]])
                  setResult(null)
                }}
              />
            </label>
            <label className="opt-control">
              Plot max
              <input
                aria-label="Plot upper bound"
                type="number"
                step="any"
                value={bounds[1]}
                onChange={(event) => {
                  setBounds([bounds[0], Number(event.target.value)])
                  setResult(null)
                }}
              />
            </label>
          </div>
          <label className="opt-control">
            Descent method
            <select
              value={method}
              onChange={(event) => {
                setMethod(event.target.value as DescentMethod)
                setResult(null)
              }}
            >
              <option value="gradient">Gradient descent</option>
              <option value="momentum">Momentum</option>
              <option value="adam">Adam</option>
            </select>
          </label>
          <div className="landscape-pair">
            <label className="opt-control">
              Learning rate
              <input
                type="number"
                min="0.000001"
                step="any"
                value={learningRate}
                onChange={(event) => {
                  setLearningRate(Number(event.target.value))
                  setResult(null)
                }}
              />
            </label>
            <label className="opt-control">
              Gradient tolerance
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
          </div>
          <label className="opt-control">
            Iteration limit
            <input
              type="number"
              min="1"
              max="10000"
              step="1"
              value={limit}
              onChange={(event) => {
                setLimit(Number(event.target.value))
                setResult(null)
              }}
            />
          </label>
          <button className="primary-button opt-run" type="button" onClick={run}>
            <Play size={16} fill="currentColor" /> Run descent
          </button>
          {error && (
            <p className="opt-error workspace-error" role="alert">
              {error}
            </p>
          )}
          <p className="landscape-note">
            A small gradient signals a local stationary point, which may be a minimum, maximum, or saddle.
            Results depend on the start point, step size, and finite-difference gradient.
          </p>
        </section>
        <div className="landscape-results">
          <section className="opt-panel landscape-panel">
            <div className="opt-panel-heading">
              <div>
                <h2>Contour map</h2>
                <p>f(x, y) = {expression}</p>
              </div>
              <span className="opt-method">{method.toUpperCase()}</span>
            </div>
            <Landscape expression={expression} bounds={bounds} result={result} />
            <div className="landscape-legend">
              <span>
                <i className="legend-line" />
                Contours
              </span>
              <span>
                <i className="legend-path" />
                Descent path
              </span>
              <span>
                <i className="legend-start" />
                Start
              </span>
              <span>
                <i className="legend-end" />
                Last point
              </span>
            </div>
          </section>
          <section className="opt-panel landscape-diagnostics">
            <div className="opt-panel-heading">
              <div>
                <h2>Convergence</h2>
                <p>Stop when the numerical gradient norm meets the tolerance.</p>
              </div>
              {result && (
                <span className={result.converged ? 'opt-status' : 'opt-status incomplete'}>{status}</span>
              )}
            </div>
            {result ? (
              <>
                <div className="opt-summary">
                  <div>
                    <span>f(x, y)</span>
                    <strong>{number(result.path.at(-1)!.value)}</strong>
                  </div>
                  <div>
                    <span>Last point</span>
                    <strong>
                      ({number(result.path.at(-1)!.x)}, {number(result.path.at(-1)!.y)})
                    </strong>
                  </div>
                  <div>
                    <span>Gradient norm</span>
                    <strong>{number(result.path.at(-1)!.gradientNorm, 3)}</strong>
                  </div>
                  <div>
                    <span>Steps</span>
                    <strong>{result.iterations}</strong>
                  </div>
                </div>
                <p className="opt-diagnostic-copy" role="status">
                  {result.reason === 'diverged'
                    ? 'Values grew beyond the supported numerical range. Try a smaller learning rate or a different start.'
                    : result.converged
                      ? 'The finite-difference gradient norm reached the selected tolerance.'
                      : `Stopped at ${result.iterations} steps before reaching gradient tolerance ${number(tolerance)}.`}
                </p>
                {known && (
                  <p className="opt-feasibility">
                    <strong>Known reference:</strong> ({known[0]}, {known[1]}) with f = {known[2]}. Distance
                    from reference: {number(knownDistance ?? NaN)}.{' '}
                    {knownDistance !== null && knownDistance < 0.05 && result.converged
                      ? 'The run matches this reference.'
                      : 'This run has not established agreement with this reference.'}
                  </p>
                )}
              </>
            ) : (
              <p className="opt-empty">Run descent to inspect its path and stopping result.</p>
            )}
          </section>
        </div>
      </div>
    </section>
  )
}
