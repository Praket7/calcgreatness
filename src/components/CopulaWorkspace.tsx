import { useMemo, useState, type FormEvent } from 'react'
import { runCopula, type CopulaConfig, type CopulaResult, type Marginal } from '../lib/copula'

const initial: CopulaConfig = {
  marginals: [
    { kind: 'normal', mean: 0, sd: 1 },
    { kind: 'normal', mean: 0, sd: 1 },
    { kind: 'normal', mean: 0, sd: 1 },
  ],
  correlation: [
    [1, 0.65, 0.25],
    [0.65, 1, 0.4],
    [0.25, 0.4, 1],
  ],
  samples: 5000,
  seed: 20261231,
}
const names = ['A', 'B', 'C']
const format = (value: number) => (Number.isFinite(value) ? Number(value.toPrecision(4)).toString() : '—')

function Scatter({ result }: { result: CopulaResult }) {
  const width = 620,
    height = 300,
    pad = 24
  const points = useMemo(
    () =>
      result.values
        .filter((_, index) => index % Math.max(1, Math.ceil(result.samples / 1200)) === 0)
        .slice(0, 1200),
    [result],
  )
  const columns = [0, 1].map((column) => points.map((row) => row[column]))
  const bounds = columns.map((values) => {
    const min = Math.min(...values),
      max = Math.max(...values),
      margin = (max - min || 1) * 0.05
    return [min - margin, max + margin]
  })
  return (
    <svg
      className="copula-scatter"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Scatter plot of variables A and B using ${points.length} of ${result.samples.toLocaleString()} simulated samples. Empirical correlation ${format(result.empiricalCorrelation[0][1])}.`}
    >
      <line x1={pad} x2={width - pad} y1={height - pad} y2={height - pad} className="copula-axis" />
      <line x1={pad} x2={pad} y1={pad} y2={height - pad} className="copula-axis" />
      {points.map((row, index) => (
        <circle
          key={index}
          cx={pad + ((row[0] - bounds[0][0]) / (bounds[0][1] - bounds[0][0])) * (width - 2 * pad)}
          cy={height - pad - ((row[1] - bounds[1][0]) / (bounds[1][1] - bounds[1][0])) * (height - 2 * pad)}
          r="1.7"
          className="copula-dot"
        />
      ))}
      <text x={width / 2} y={height - 4} textAnchor="middle">
        Variable A
      </text>
      <text x="12" y={height / 2} textAnchor="middle" transform={`rotate(-90 12 ${height / 2})`}>
        Variable B
      </text>
    </svg>
  )
}

export function CopulaWorkspace() {
  const [config, setConfig] = useState(initial)
  const [result, setResult] = useState<CopulaResult | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const updateMarginal = (index: number, patch: Partial<Marginal>) =>
    setConfig((current) => ({
      ...current,
      marginals: current.marginals.map((marginal, i) =>
        i === index ? ({ ...marginal, ...patch } as Marginal) : marginal,
      ),
    }))
  const updateCorrelation = (i: number, j: number, value: number) =>
    setConfig((current) => {
      const matrix = current.correlation.map((row) => [...row])
      matrix[i][j] = value
      matrix[j][i] = value
      return { ...current, correlation: matrix }
    })
  const run = (event: FormEvent) => {
    event.preventDefault()
    try {
      const next = runCopula(config)
      setResult(next)
      setError('')
      setStatus(`Generated ${next.samples.toLocaleString()} samples with seed ${config.seed}.`)
    } catch (cause) {
      setResult(null)
      setStatus('')
      setError(cause instanceof Error ? cause.message : 'Could not generate samples.')
    }
  }
  const labels = useMemo(() => ['A', 'B', 'C'], [])
  return (
    <section className="copula-workspace" aria-labelledby="copula-title">
      <header className="copula-heading">
        <div>
          <h1 id="copula-title">Copula sampling</h1>
          <p>Generate reproducible correlated samples with different marginal distributions.</p>
        </div>
      </header>
      <div className="copula-layout">
        <form className="copula-controls" onSubmit={run}>
          <fieldset className="copula-marginals">
            <legend>Marginal distributions</legend>
            {config.marginals.map((marginal, index) => (
              <div className="copula-variable" key={labels[index]}>
                <strong>Variable {labels[index]}</strong>
                <label>
                  Distribution
                  <select
                    aria-label={`Variable ${labels[index]} distribution`}
                    value={marginal.kind}
                    onChange={(event) => {
                      const kind = event.target.value as Marginal['kind']
                      updateMarginal(
                        index,
                        kind === 'normal'
                          ? { kind, mean: 0, sd: 1 }
                          : kind === 'uniform'
                            ? { kind, min: 0, max: 1 }
                            : { kind, rate: 1 },
                      )
                    }}
                  >
                    <option value="normal">Normal</option>
                    <option value="uniform">Uniform</option>
                    <option value="exponential">Exponential</option>
                  </select>
                </label>
                {marginal.kind === 'normal' && (
                  <div className="copula-pair">
                    <label>
                      Mean
                      <input
                        aria-label={`Variable ${labels[index]} mean`}
                        type="number"
                        step="any"
                        value={marginal.mean}
                        onChange={(event) =>
                          updateMarginal(index, {
                            mean: event.target.value === '' ? Number.NaN : Number(event.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      SD
                      <input
                        aria-label={`Variable ${labels[index]} standard deviation`}
                        type="number"
                        min="0"
                        step="any"
                        value={marginal.sd}
                        onChange={(event) =>
                          updateMarginal(index, {
                            sd: event.target.value === '' ? Number.NaN : Number(event.target.value),
                          })
                        }
                      />
                    </label>
                  </div>
                )}
                {marginal.kind === 'uniform' && (
                  <div className="copula-pair">
                    <label>
                      Minimum
                      <input
                        aria-label={`Variable ${labels[index]} minimum`}
                        type="number"
                        step="any"
                        value={marginal.min}
                        onChange={(event) =>
                          updateMarginal(index, {
                            min: event.target.value === '' ? Number.NaN : Number(event.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      Maximum
                      <input
                        aria-label={`Variable ${labels[index]} maximum`}
                        type="number"
                        step="any"
                        value={marginal.max}
                        onChange={(event) =>
                          updateMarginal(index, {
                            max: event.target.value === '' ? Number.NaN : Number(event.target.value),
                          })
                        }
                      />
                    </label>
                  </div>
                )}
                {marginal.kind === 'exponential' && (
                  <label>
                    Rate
                    <input
                      aria-label={`Variable ${labels[index]} rate`}
                      type="number"
                      min="0"
                      step="any"
                      value={marginal.rate}
                      onChange={(event) =>
                        updateMarginal(index, {
                          rate: event.target.value === '' ? Number.NaN : Number(event.target.value),
                        })
                      }
                    />
                  </label>
                )}
              </div>
            ))}
          </fieldset>
          <fieldset className="copula-matrix">
            <legend>Latent Gaussian correlation</legend>
            <div className="copula-matrix-scroll" tabIndex={0} aria-label="Correlation matrix controls">
              <table>
                <caption className="sr-only">
                  Symmetric correlation matrix. Diagonal values are fixed at one.
                </caption>
                <thead>
                  <tr>
                    <th scope="col"></th>
                    {labels.map((label) => (
                      <th scope="col" key={label}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {labels.map((label, i) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      {labels.map((_, j) => (
                        <td key={j}>
                          {i === j ? (
                            <span aria-label={`${label} with ${label}: 1`}>1</span>
                          ) : i < j ? (
                            <input
                              aria-label={`Correlation ${label} with ${labels[j]}`}
                              type="number"
                              min="-1"
                              max="1"
                              step="0.01"
                              value={config.correlation[i][j]}
                              onChange={(event) =>
                                updateCorrelation(
                                  i,
                                  j,
                                  event.target.value === '' ? Number.NaN : Number(event.target.value),
                                )
                              }
                            />
                          ) : (
                            <span
                              aria-label={`Correlation ${label} with ${labels[j]}: ${config.correlation[i][j]}`}
                            >
                              {format(config.correlation[i][j])}
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Entries must form a symmetric, positive definite matrix. Each edit updates both mirrored cells.
            </p>
          </fieldset>
          <div className="copula-pair">
            <label>
              Samples
              <input
                type="number"
                min="100"
                max="100000"
                step="1"
                value={config.samples}
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    samples: event.target.value === '' ? Number.NaN : Number(event.target.value),
                  }))
                }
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
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    seed: event.target.value === '' ? Number.NaN : Number(event.target.value),
                  }))
                }
              />
            </label>
          </div>
          {error && (
            <p className="copula-error" role="alert">
              {error}
            </p>
          )}
          <button className="copula-run" type="submit">
            Generate samples
          </button>
          {status && (
            <p className="copula-status" role="status">
              {status}
            </p>
          )}
        </form>
        <section className="copula-results" aria-labelledby="copula-results-title">
          <div>
            <h2 id="copula-results-title">Sample summary</h2>
            <p>
              {result
                ? `${result.samples.toLocaleString()} seeded draws`
                : 'Run the sampler to inspect its output.'}
            </p>
          </div>
          {result ? (
            <>
              <div className="copula-means">
                {labels.map((label, index) => (
                  <div key={label}>
                    <span>Mean {label}</span>
                    <strong>{format(result.means[index])}</strong>
                  </div>
                ))}
              </div>
              <div className="copula-chart-heading">
                <h3>Variables A and B</h3>
                <span>Empirical r = {format(result.empiricalCorrelation[0][1])}</span>
              </div>
              <Scatter result={result} />
              <div className="copula-table-wrap" tabIndex={0} aria-label="Empirical correlation matrix">
                <table>
                  <caption>Empirical Pearson correlations</caption>
                  <thead>
                    <tr>
                      <th scope="col">Variable</th>
                      {labels.map((label) => (
                        <th scope="col" key={label}>
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {labels.map((label, i) => (
                      <tr key={label}>
                        <th scope="row">{label}</th>
                        {labels.map((_, j) => (
                          <td key={j}>{format(result.empiricalCorrelation[i][j])}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="copula-note">
                The target matrix is for latent Gaussian variables. After nonlinear marginal transforms,
                Pearson correlations can differ from target values; the empirical matrix is computed from this
                finite run.
              </p>
            </>
          ) : (
            <p className="copula-empty">
              The scatter plot shows up to 1,200 points. The full generated sample is summarized by means and
              empirical Pearson correlations.
            </p>
          )}
        </section>
      </div>
      <details className="copula-assumptions">
        <summary>Method and assumptions</summary>
        <p>
          This is a Gaussian copula: seeded independent standard normals are correlated with a Cholesky
          factor, mapped through the standard normal CDF, then transformed by each marginal’s inverse CDF. It
          assumes continuous marginals and a positive definite latent correlation matrix. Gaussian copulas
          have no asymptotic tail dependence, so they can understate joint extremes. Samples are pseudorandom
          and reproducible in this implementation; they are not cryptographic.
        </p>
      </details>
    </section>
  )
}
