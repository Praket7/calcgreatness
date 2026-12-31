import { FormattedInput } from './FormattedInput'
import { useMemo, useState, type FormEvent } from 'react'
import { runMonteCarlo, type MonteCarloConfig, type MonteCarloResult } from '../lib/monteCarlo'

const initial: MonteCarloConfig = {
  estimator: 'pi',
  expression: 'sin(x)',
  lower: 0,
  upper: Math.PI,
  samples: 20_000,
  seed: 20261230,
}
const format = (value: number) => (Number.isFinite(value) ? Number(value.toPrecision(6)).toString() : '—')

function UncertaintyPlot({ result }: { result: MonteCarloResult }) {
  const width = 720,
    height = 290,
    left = 54,
    right = 18,
    top = 18,
    bottom = 36
  const points = result.points
  const values = points.flatMap((point) => [point.lower, point.upper])
  const min = Math.min(...values),
    max = Math.max(...values),
    spread = max - min || 1
  const yMin = min - spread * 0.08,
    yMax = max + spread * 0.08
  const x = (sample: number) => left + (sample / (points.at(-1)?.samples ?? 1)) * (width - left - right)
  const y = (value: number) => top + (1 - (value - yMin) / (yMax - yMin)) * (height - top - bottom)
  const line = points
    .map(
      (point, index) => `${index ? 'L' : 'M'}${x(point.samples).toFixed(2)},${y(point.estimate).toFixed(2)}`,
    )
    .join(' ')
  const band = [
    ...points.map((point) => `${x(point.samples).toFixed(2)},${y(point.upper).toFixed(2)}`),
    ...[...points].reverse().map((point) => `${x(point.samples).toFixed(2)},${y(point.lower).toFixed(2)}`),
  ].join(' ')
  const ticks = [0, 0.5, 1].map((fraction) => yMin + (yMax - yMin) * fraction)
  return (
    <div className="mc-plot-wrap">
      <svg
        className="mc-plot"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Estimate by sample count with approximate 95 percent uncertainty band. Final estimate ${format(result.estimate)}, interval ${format(result.interval[0])} to ${format(result.interval[1])}.`}
      >
        {ticks.map((value, index) => (
          <g key={index}>
            <line x1={left} x2={width - right} y1={y(value)} y2={y(value)} className="mc-gridline" />
            <text x={left - 8} y={y(value) + 4} textAnchor="end" className="mc-axis-label">
              {format(value)}
            </text>
          </g>
        ))}
        <polygon points={band} className="mc-band" />
        <path d={line} className="mc-line" />
        <line
          x1={left}
          x2={width - right}
          y1={y(result.estimate)}
          y2={y(result.estimate)}
          className="mc-final-line"
        />
        <text x={left} y={height - 8} className="mc-axis-label">
          0
        </text>
        <text x={width - right} y={height - 8} textAnchor="end" className="mc-axis-label">
          {result.validSamples.toLocaleString()} samples
        </text>
      </svg>
      <div className="mc-plot-legend">
        <span>
          <i />
          Estimate
        </span>
        <span>
          <i />
          Approx. 95% interval
        </span>
      </div>
    </div>
  )
}

export function MonteCarloWorkspace() {
  const [config, setConfig] = useState(initial)
  const [result, setResult] = useState<MonteCarloResult | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const update = <K extends keyof MonteCarloConfig>(key: K, value: MonteCarloConfig[K]) =>
    setConfig((current) => ({ ...current, [key]: value }))
  const labels = useMemo(
    () =>
      config.estimator === 'pi'
        ? { estimate: 'π estimate', interval: 'Approx. 95% interval', kind: 'Hit-or-miss area estimate' }
        : config.estimator === 'integral'
          ? {
              estimate: 'Integral estimate',
              interval: 'Approx. 95% interval',
              kind: 'Uniform-sampling integral',
            }
          : { estimate: 'Mean estimate', interval: 'Approx. 95% interval', kind: 'Uniform-sampling mean' },
    [config.estimator],
  )
  const run = (event: FormEvent) => {
    event.preventDefault()
    try {
      const next = runMonteCarlo(config)
      setResult(next)
      setError('')
      setStatus(`Completed ${next.validSamples.toLocaleString()} samples with seed ${config.seed}.`)
    } catch (cause) {
      setResult(null)
      setStatus('')
      setError(cause instanceof Error ? cause.message : 'Could not run this simulation.')
    }
  }
  return (
    <section className="mc-workspace" aria-labelledby="mc-title">
      <header className="mc-heading">
        <div>
          <h1 id="mc-title">Monte Carlo workspace</h1>
          <p>Estimate a value from reproducible random samples and see how its uncertainty changes.</p>
        </div>
      </header>
      <div className="mc-layout">
        <form className="mc-controls" onSubmit={run}>
          <label>
            Estimator
            <select
              value={config.estimator}
              onChange={(event) => update('estimator', event.target.value as MonteCarloConfig['estimator'])}
            >
              <option value="pi">Estimate π</option>
              <option value="integral">Integrate f(x)</option>
              <option value="mean">Estimate mean of f(x)</option>
            </select>
          </label>
          {config.estimator !== 'pi' && (
            <>
              <label>
                Function f(x)
                <FormattedInput
                  aria-describedby="mc-expression-help"
                  value={config.expression}
                  onChange={(event) => update('expression', event.target.value)}
                  spellCheck={false}
                />
              </label>
              <p className="mc-help" id="mc-expression-help">
                Uses x sampled uniformly between the bounds. Functions include sin, cos, exp, sqrt, and log.
              </p>
              <div className="mc-field-pair">
                <label>
                  Lower bound
                  <input
                    type="number"
                    step="any"
                    value={config.lower}
                    onChange={(event) => update('lower', Number(event.target.value))}
                  />
                </label>
                <label>
                  Upper bound
                  <input
                    type="number"
                    step="any"
                    value={config.upper}
                    onChange={(event) => update('upper', Number(event.target.value))}
                  />
                </label>
              </div>
            </>
          )}
          <div className="mc-field-pair">
            <label>
              Samples
              <input
                type="number"
                min="100"
                max="1000000"
                step="1"
                value={config.samples}
                onChange={(event) => update('samples', Number(event.target.value))}
              />
            </label>
            <label>
              Seed
              <input
                type="number"
                min="0"
                max="4294967295"
                step="1"
                value={config.seed}
                onChange={(event) => update('seed', Number(event.target.value))}
              />
            </label>
          </div>
          {error && (
            <p className="mc-error" role="alert">
              {error}
            </p>
          )}
          <button className="mc-run" type="submit">
            Run simulation
          </button>
          {status && (
            <p className="mc-status" role="status">
              {status}
            </p>
          )}
          <p className="mc-method">
            <strong>Method</strong>
            {config.estimator === 'pi'
              ? 'Sample points uniformly in a square and scale the fraction inside the unit circle by four.'
              : config.estimator === 'integral'
                ? 'Average f(x) sampled uniformly on [a, b], then multiply by b − a.'
                : 'Average f(x) for x sampled uniformly on [a, b].'}
          </p>
        </form>
        <section className="mc-results" aria-labelledby="mc-results-title">
          <div className="mc-results-heading">
            <div>
              <h2 id="mc-results-title">Uncertainty trace</h2>
              <p>{result ? labels.kind : 'Run the simulation to see the estimate converge.'}</p>
            </div>
          </div>
          {result ? (
            <>
              <div className="mc-summary">
                <div>
                  <span>{labels.estimate}</span>
                  <strong>{format(result.estimate)}</strong>
                </div>
                <div>
                  <span>{labels.interval}</span>
                  <strong>
                    [{format(result.interval[0])}, {format(result.interval[1])}]
                  </strong>
                </div>
                <div>
                  <span>Standard error</span>
                  <strong>{format(result.standardError)}</strong>
                </div>
              </div>
              <UncertaintyPlot result={result} />
              <p className="mc-caveat">
                Intervals use estimate ± 1.96 standard errors. This normal approximation can be inaccurate for
                small samples, heavy tails, or rare events; it is not a guarantee of coverage.
              </p>
            </>
          ) : (
            <p className="mc-empty">
              Choose an estimator, set a seed, then run to create a reproducible trace.
            </p>
          )}
        </section>
      </div>
    </section>
  )
}
