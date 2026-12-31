import { useRef, useState } from 'react'
import { Download, Play, Square } from 'lucide-react'
import {
  BENCHMARK_ALGORITHMS,
  type BenchmarkConfig,
  type BenchmarkProgress,
  type BenchmarkResult,
  exportBenchmarkCsv,
  runBenchmark,
  validateBenchmarkConfig,
  type SummationAlgorithm,
} from '../lib/benchmark'

const initialConfig: BenchmarkConfig = { values: 100_000, repetitions: 5, seed: 42 }
const numberText = (value: number) => (Number.isFinite(value) ? Number(value.toPrecision(7)).toString() : '—')

function download(content: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function BenchmarkWorkspace() {
  const [config, setConfig] = useState(initialConfig)
  const [algorithms, setAlgorithms] = useState<SummationAlgorithm[]>(
    BENCHMARK_ALGORITHMS.map((item) => item.id),
  )
  const [results, setResults] = useState<BenchmarkResult[]>([])
  const [progress, setProgress] = useState<BenchmarkProgress | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const controller = useRef<AbortController | null>(null)
  const issue = validateBenchmarkConfig(config)
  const running = progress !== null

  const update = (key: keyof BenchmarkConfig, value: number) => {
    setConfig((current) => ({ ...current, [key]: value }))
    setResults([])
    setStatus('')
  }
  const toggleAlgorithm = (algorithm: SummationAlgorithm) => {
    setAlgorithms((current) =>
      current.includes(algorithm) ? current.filter((item) => item !== algorithm) : [...current, algorithm],
    )
    setResults([])
  }
  const run = async () => {
    if (controller.current || issue || algorithms.length === 0) return
    const aborter = new AbortController()
    controller.current = aborter
    setError('')
    setStatus('')
    setResults([])
    setProgress({ completed: 0, total: algorithms.length * config.repetitions, algorithm: algorithms[0] })
    try {
      const next = await runBenchmark(config, algorithms, { signal: aborter.signal, onProgress: setProgress })
      setResults(next)
      setStatus(`Completed ${next.length * config.repetitions} timed runs. Workload seed: ${config.seed}.`)
    } catch (cause) {
      if (aborter.signal.aborted) setStatus('Run cancelled. No partial timing results were saved.')
      else setError(cause instanceof Error ? cause.message : 'Could not run this benchmark.')
    } finally {
      controller.current = null
      setProgress(null)
    }
  }
  const cancel = () => controller.current?.abort()
  const json = () =>
    JSON.stringify(
      {
        format: 'calcgreatness-benchmark',
        version: 1,
        workload: 'seeded floating-point summation',
        config,
        algorithms,
        results,
      },
      null,
      2,
    )

  return (
    <section className="benchmark-workspace" aria-labelledby="benchmark-title">
      <header className="benchmark-heading">
        <div>
          <h1 id="benchmark-title">Numerical benchmark</h1>
          <p>Compare summation speed and rounding error on the same seeded workload.</p>
        </div>
        {results.length > 0 && (
          <div className="benchmark-downloads">
            <button
              type="button"
              onClick={() =>
                download(
                  exportBenchmarkCsv(config, results),
                  'text/csv;charset=utf-8',
                  `summation-benchmark-${config.seed}.csv`,
                )
              }
            >
              <Download size={15} /> CSV
            </button>
            <button
              type="button"
              onClick={() => download(json(), 'application/json', `summation-benchmark-${config.seed}.json`)}
            >
              <Download size={15} /> JSON
            </button>
          </div>
        )}
      </header>
      <div className="benchmark-layout">
        <form
          className="benchmark-controls"
          onSubmit={(event) => {
            event.preventDefault()
            void run()
          }}
        >
          <h2>Workload</h2>
          <label className="benchmark-field">
            Values{' '}
            <input
              type="number"
              min="100"
              max="1000000"
              step="1"
              value={config.values}
              disabled={running}
              aria-describedby="benchmark-values-help"
              onChange={(event) => update('values', event.currentTarget.valueAsNumber)}
            />
          </label>
          <p id="benchmark-values-help" className="benchmark-help">
            100 to 1,000,000 values. The generated sequence mixes large cancelling values with small integers.
          </p>
          <div className="benchmark-input-pair">
            <label className="benchmark-field">
              Timed runs{' '}
              <input
                type="number"
                min="1"
                max="20"
                step="1"
                value={config.repetitions}
                disabled={running}
                onChange={(event) => update('repetitions', event.currentTarget.valueAsNumber)}
              />
            </label>
            <label className="benchmark-field">
              Seed{' '}
              <input
                type="number"
                min="0"
                max="4294967295"
                step="1"
                value={config.seed}
                disabled={running}
                onChange={(event) => update('seed', event.currentTarget.valueAsNumber)}
              />
            </label>
          </div>
          <fieldset className="benchmark-algorithms" disabled={running}>
            <legend>Algorithms</legend>
            {BENCHMARK_ALGORITHMS.map((item) => (
              <label key={item.id}>
                <input
                  type="checkbox"
                  checked={algorithms.includes(item.id)}
                  onChange={() => toggleAlgorithm(item.id)}
                />
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.description}</small>
                </span>
              </label>
            ))}
          </fieldset>
          {!algorithms.length && (
            <p className="benchmark-error" role="alert">
              Select at least one algorithm.
            </p>
          )}
          {issue && (
            <p className="benchmark-error" role="alert">
              {issue}
            </p>
          )}
          {error && (
            <p className="benchmark-error" role="alert">
              {error}
            </p>
          )}
          {running ? (
            <button type="button" className="benchmark-stop" onClick={cancel}>
              <Square size={15} /> Cancel run
            </button>
          ) : (
            <button type="submit" className="benchmark-run" disabled={!!issue || algorithms.length === 0}>
              <Play size={16} /> Run benchmark
            </button>
          )}
          {running && (
            <div className="benchmark-progress" role="status" aria-live="polite">
              <div>
                <span>
                  Timing {BENCHMARK_ALGORITHMS.find((item) => item.id === progress.algorithm)?.name}
                </span>
                <span>
                  {progress.completed} / {progress.total} runs
                </span>
              </div>
              <progress max={progress.total} value={progress.completed} />
            </div>
          )}
          {status && (
            <p className="benchmark-status" role="status">
              {status}
            </p>
          )}
        </form>
        <section className="benchmark-results" aria-labelledby="benchmark-results-title">
          <div className="benchmark-results-heading">
            <div>
              <h2 id="benchmark-results-title">Results</h2>
              <p>
                {results.length
                  ? `${config.values.toLocaleString()} values · seed ${config.seed}`
                  : 'Median elapsed time and absolute error against the exact integer total.'}
              </p>
            </div>
          </div>
          {results.length > 0 ? (
            <div className="benchmark-table-wrap" tabIndex={0} aria-label="Scrollable benchmark results">
              <table>
                <caption className="sr-only">Summation benchmark results for seed {config.seed}</caption>
                <thead>
                  <tr>
                    <th scope="col">Algorithm</th>
                    <th scope="col">Median (ms)</th>
                    <th scope="col">Range (ms)</th>
                    <th scope="col">Result</th>
                    <th scope="col">Absolute error</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((row) => (
                    <tr key={row.algorithm}>
                      <th scope="row">
                        {BENCHMARK_ALGORITHMS.find((item) => item.id === row.algorithm)?.name}
                      </th>
                      <td>{numberText(row.medianMs)}</td>
                      <td>
                        {numberText(row.minimumMs)}–{numberText(row.maximumMs)}
                      </td>
                      <td>{numberText(row.result)}</td>
                      <td>{numberText(row.absoluteError)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="benchmark-empty">
              <strong>Ready to compare</strong>
              <p>Choose algorithms and run the same workload across each one.</p>
            </div>
          )}
          <p className="benchmark-limit">
            <strong>Timing limits:</strong> runs execute in this browser tab on the main thread and yield
            between chunks and repetitions so they can be cancelled. Results depend on device load, browser,
            and JIT warmup; use them for local comparison, not as cross-device performance claims. No warmup
            is excluded from the reported sample.
          </p>
        </section>
      </div>
    </section>
  )
}
