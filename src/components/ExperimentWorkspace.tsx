import { FormattedInput } from './FormattedInput'
import { useEffect, useRef, useState } from 'react'
import { Download, Play, Square } from 'lucide-react'
import {
  exportExperimentCsv,
  runExperiment,
  type ExperimentConfig,
  type ExperimentProgress,
} from '../lib/experiment'
import { useSpecializedState } from '../lib/specializedWorkspace'
import { MonteCarloWorkspace } from './MonteCarloWorkspace'
import { CopulaWorkspace } from './CopulaWorkspace'
import { BenchmarkWorkspace } from './BenchmarkWorkspace'

const numberText = (value: number) => (Number.isFinite(value) ? Number(value.toPrecision(7)).toString() : '—')

export function ExperimentWorkspace() {
  const [view, setView] = useState<'sweep' | 'monte-carlo' | 'copula' | 'benchmark'>('monte-carlo')
  const [saved, setSaved] = useSpecializedState('experiment')
  const { config, results } = saved
  const [progress, setProgress] = useState<ExperimentProgress | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])

  const update = <K extends keyof ExperimentConfig>(key: K, value: ExperimentConfig[K]) =>
    setSaved((current) => ({ ...current, config: { ...current.config, [key]: value }, results: [] }))
  const run = async () => {
    if (controller.current) return
    const aborter = new AbortController()
    controller.current = aborter
    setError('')
    setStatus('')
    setSaved((current) => ({ ...current, results: [] }))
    setProgress({ completed: 0, total: config.points * config.trials, point: 0 })
    try {
      const values = await runExperiment(config, { signal: aborter.signal, onProgress: setProgress })
      setSaved((current) => ({ ...current, results: values }))
      if (aborter.signal.aborted)
        setStatus(
          `Stopped after ${values.reduce((sum: number, row) => sum + row.valid, 0).toLocaleString()} completed trials.`,
        )
      else setStatus(`Finished ${(config.points * config.trials).toLocaleString()} trials.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not run this experiment.')
    } finally {
      controller.current = null
      setProgress(null)
    }
  }
  const cancel = () => controller.current?.abort()
  const download = (format: 'csv' | 'json') => {
    const content =
      format === 'csv'
        ? exportExperimentCsv(config, results)
        : JSON.stringify({ format: 'calcgreatness-experiment', version: 1, config, results }, null, 2)
    const url = URL.createObjectURL(
      new Blob([content], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = `experiment-seed-${config.seed}.${format}`
    link.click()
    URL.revokeObjectURL(url)
  }
  const running = !!progress
  const maxMean = Math.max(0, ...results.map((row) => row.mean).filter(Number.isFinite))
  const minMean = Math.min(0, ...results.map((row) => row.mean).filter(Number.isFinite))
  if (view === 'benchmark')
    return (
      <section className="experiment-workspace" aria-label="Numerical experiment tools">
        <nav className="experiment-tabs" aria-label="Experiment tools">
          <button type="button" aria-current="page" className="selected">
            Benchmark
          </button>
          <button type="button" onClick={() => setView('monte-carlo')}>
            Monte Carlo
          </button>
          <button type="button" onClick={() => setView('copula')}>
            Copula sampling
          </button>
          <button type="button" onClick={() => setView('sweep')}>
            Parameter sweep
          </button>
        </nav>
        <BenchmarkWorkspace />
      </section>
    )
  if (view === 'monte-carlo' || view === 'copula')
    return (
      <section className="experiment-workspace" aria-label="Stochastic simulation tools">
        <nav className="experiment-tabs" aria-label="Simulation tools">
          <button type="button" onClick={() => setView('benchmark')}>
            Benchmark
          </button>
          <button
            type="button"
            aria-current={view === 'monte-carlo' ? 'page' : undefined}
            className={view === 'monte-carlo' ? 'selected' : ''}
            onClick={() => setView('monte-carlo')}
          >
            Monte Carlo
          </button>
          <button
            type="button"
            aria-current={view === 'copula' ? 'page' : undefined}
            className={view === 'copula' ? 'selected' : ''}
            onClick={() => setView('copula')}
          >
            Copula sampling
          </button>
          <button type="button" onClick={() => setView('sweep')}>
            Parameter sweep
          </button>
        </nav>
        {view === 'monte-carlo' ? <MonteCarloWorkspace /> : <CopulaWorkspace />}
      </section>
    )
  return (
    <section className="experiment-workspace" aria-labelledby="experiment-title">
      <nav className="experiment-tabs" aria-label="Simulation tools">
        <button type="button" onClick={() => setView('benchmark')}>
          Benchmark
        </button>
        <button type="button" onClick={() => setView('monte-carlo')}>
          Monte Carlo
        </button>
        <button type="button" onClick={() => setView('copula')}>
          Copula sampling
        </button>
        <button type="button" aria-current="page" className="selected">
          Parameter sweep
        </button>
      </nav>
      <header className="experiment-heading">
        <div>
          <h1 id="experiment-title">Experiment runner</h1>
          <p>Repeat a calculation with seeded random samples and export the results.</p>
        </div>
      </header>
      <div className="experiment-layout">
        <form
          className="experiment-controls"
          onSubmit={(event) => {
            event.preventDefault()
            void run()
          }}
        >
          <fieldset disabled={running} className="experiment-inputs">
            <label className="experiment-expression">
              Expression{' '}
              <FormattedInput
                value={config.expression}
                onChange={(event) => update('expression', event.target.value)}
                spellCheck={false}
                placeholder="x + u"
              />
            </label>
            <p className="experiment-help">
              <code>u</code> is a uniform random value in [0, 1) for each trial. Use functions such as{' '}
              <code>sin</code>, <code>sqrt</code>, and <code>log</code>.
            </p>
            <div className="experiment-fields">
              <label>
                Parameter
                <input
                  value={config.parameter}
                  onChange={(event) => update('parameter', event.target.value)}
                />
              </label>
              <label>
                Start
                <input
                  type="number"
                  step="any"
                  value={config.start}
                  onChange={(event) => update('start', Number(event.target.value))}
                />
              </label>
              <label>
                End
                <input
                  type="number"
                  step="any"
                  value={config.end}
                  onChange={(event) => update('end', Number(event.target.value))}
                />
              </label>
              <label>
                Points
                <input
                  type="number"
                  min="1"
                  max="250"
                  step="1"
                  value={config.points}
                  onChange={(event) => update('points', Number(event.target.value))}
                />
              </label>
              <label>
                Trials per point
                <input
                  type="number"
                  min="1"
                  max="100000"
                  step="1"
                  value={config.trials}
                  onChange={(event) => update('trials', Number(event.target.value))}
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
          </fieldset>
          {error && (
            <p className="experiment-error" role="alert">
              {error}
            </p>
          )}
          <div className="experiment-actions">
            {running ? (
              <button type="button" className="experiment-stop" onClick={cancel}>
                <Square size={15} /> Stop run
              </button>
            ) : (
              <button type="submit" className="experiment-run">
                <Play size={16} /> Run experiment
              </button>
            )}
          </div>
          {running && (
            <div className="experiment-progress" role="status" aria-live="polite">
              <div>
                <span>Running</span>
                <span>
                  {progress.completed.toLocaleString()} / {progress.total.toLocaleString()} trials
                </span>
              </div>
              <progress max={progress.total} value={progress.completed} />
            </div>
          )}
          {status && (
            <p className="experiment-status" role="status">
              {status}
            </p>
          )}
        </form>
        <section className="experiment-results" aria-labelledby="experiment-results-title">
          <div className="experiment-results-heading">
            <div>
              <h2 id="experiment-results-title">Results</h2>
              <p>
                {results.length
                  ? `${results.length} parameter values · seed ${config.seed}`
                  : 'Summary statistics for each parameter value'}
              </p>
            </div>
            {results.length > 0 && (
              <div className="experiment-downloads">
                <button type="button" onClick={() => download('csv')}>
                  <Download size={15} /> CSV
                </button>
                <button type="button" onClick={() => download('json')}>
                  <Download size={15} /> JSON
                </button>
              </div>
            )}
          </div>
          {results.length ? (
            <div className="experiment-table-wrap" tabIndex={0} aria-label="Scrollable experiment results">
              <table>
                <caption className="sr-only">Experiment results for {config.expression}</caption>
                <thead>
                  <tr>
                    <th scope="col">{config.parameter}</th>
                    <th scope="col">Mean</th>
                    <th scope="col">Std. dev.</th>
                    <th scope="col">Minimum</th>
                    <th scope="col">Maximum</th>
                    <th scope="col">Valid</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((row, index) => (
                    <tr key={`${index}-${row.parameter}`}>
                      <th scope="row">{numberText(row.parameter)}</th>
                      <td>{numberText(row.mean)}</td>
                      <td>{numberText(row.standardDeviation)}</td>
                      <td>{numberText(row.minimum)}</td>
                      <td>{numberText(row.maximum)}</td>
                      <td>{row.valid.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="experiment-empty">
              Set the expression and run count, then run the experiment to see its summary.
            </p>
          )}
          {results.length > 1 && (
            <div
              className="experiment-chart"
              role="img"
              aria-label={`Mean result of ${config.expression} across ${results.length} parameter values`}
            >
              {results.map((row, index) => {
                const range = maxMean - minMean || 1
                const width = (100 * (row.mean - minMean)) / range
                return (
                  <div className="experiment-chart-row" key={index}>
                    <span>{numberText(row.parameter)}</span>
                    <div>
                      <i style={{ width: `${Math.max(0, width)}%` }} />
                    </div>
                    <strong>{numberText(row.mean)}</strong>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </section>
  )
}
