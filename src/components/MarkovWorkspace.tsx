import { useMemo, useState } from 'react'
import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import { simulateMarkovChain, stationaryDistribution } from '../lib/markov'

const initialMatrix = [
  [0.72, 0.18, 0.1],
  [0.24, 0.56, 0.2],
  [0.12, 0.28, 0.6],
]
const initialLabels = ['State A', 'State B', 'State C']
const display = (value: number) => Number(value.toPrecision(4)).toString()

export function MarkovWorkspace() {
  const [labels, setLabels] = useState(initialLabels)
  const [cells, setCells] = useState(initialMatrix.map((row) => row.map(String)))
  const [start, setStart] = useState(0)
  const [steps, setSteps] = useState('1000')
  const [seed, setSeed] = useState('42')
  const [run, setRun] = useState<ReturnType<typeof simulateMarkovChain> | null>(null)
  const [error, setError] = useState('')
  const matrix = useMemo(() => cells.map((row) => row.map(Number)), [cells])
  const parseErrors = cells
    .flatMap((row, i) =>
      row.map((value, j) =>
        value.trim() === '' || !Number.isFinite(Number(value))
          ? `Transition from ${labels[i]} to ${labels[j]} must be a finite number.`
          : '',
      ),
    )
    .filter(Boolean)
  const rowSums = matrix.map((row) =>
    row.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0),
  )
  const valid =
    parseErrors.length === 0 &&
    matrix.every(
      (row, i) => row.every((value) => value >= 0 && value <= 1) && Math.abs(rowSums[i] - 1) <= 1e-9,
    )
  const stationary = useMemo(() => {
    try {
      return valid ? stationaryDistribution(matrix) : null
    } catch {
      return null
    }
  }, [matrix, valid])
  const updateCell = (i: number, j: number, value: string) => {
    setCells((previous) =>
      previous.map((row, rowIndex) =>
        rowIndex === i ? row.map((cell, cellIndex) => (cellIndex === j ? value : cell)) : row,
      ),
    )
    setRun(null)
    setError('')
  }
  const addState = () => {
    if (labels.length >= 8) return
    setLabels((previous) => [...previous, `State ${String.fromCharCode(65 + previous.length)}`])
    setCells((previous) => [...previous.map((row) => [...row, '0']), [...previous.map(() => '0'), '1']])
    setRun(null)
  }
  const removeState = (index: number) => {
    if (labels.length <= 2) return
    setLabels((previous) => previous.filter((_, i) => i !== index))
    setCells((previous) =>
      previous.filter((_, i) => i !== index).map((row) => row.filter((_, j) => j !== index)),
    )
    setStart((current) => (current === index ? 0 : current > index ? current - 1 : current))
    setRun(null)
  }
  const runSimulation = () => {
    try {
      if (!valid)
        throw new Error(
          parseErrors[0] ?? 'Each transition row must contain probabilities from 0 to 1 that sum to 1.',
        )
      setRun(simulateMarkovChain(matrix, start, Number(steps), Number(seed)))
      setError('')
    } catch (reason) {
      setRun(null)
      setError(reason instanceof Error ? reason.message : 'Could not run this simulation.')
    }
  }
  const reset = () => {
    setLabels(initialLabels)
    setCells(initialMatrix.map((row) => row.map(String)))
    setStart(0)
    setSteps('1000')
    setSeed('42')
    setRun(null)
    setError('')
  }

  return (
    <section className="markov-workspace" aria-label="Markov chain workbench">
      <header className="markov-heading">
        <div>
          <p className="markov-kicker">PROBABILITY · DISCRETE TIME</p>
          <h1>Markov chain workbench</h1>
          <p>Define transition probabilities, find long-run state weights, and replay a seeded path.</p>
        </div>
        <button className="network-secondary markov-reset" onClick={reset}>
          <RotateCcw size={15} /> Reset example
        </button>
      </header>
      <div className="markov-layout">
        <section className="markov-panel markov-model">
          <div className="markov-panel-heading">
            <div>
              <h2>Transition matrix</h2>
              <p>Rows are current states; columns are next states.</p>
            </div>
            <button
              className="network-icon-button"
              onClick={addState}
              disabled={labels.length >= 8}
              aria-label="Add state"
            >
              <Plus size={17} />
            </button>
          </div>
          <div className="markov-table-scroll">
            <table className="markov-table">
              <caption className="sr-only">
                Transition probabilities from each current state to each next state
              </caption>
              <thead>
                <tr>
                  <th scope="col">
                    From ↓<br />
                    <span>To →</span>
                  </th>
                  {labels.map((label) => (
                    <th scope="col" key={label}>
                      <span>{label}</span>
                      <button
                        className="network-icon-button markov-remove"
                        aria-label={`Remove ${label}`}
                        disabled={labels.length <= 2}
                        onClick={() => removeState(labels.indexOf(label))}
                      >
                        <Trash2 size={13} />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {labels.map((label, i) => (
                  <tr key={label}>
                    <th scope="row">
                      {label}
                      <small>sum {display(rowSums[i])}</small>
                    </th>
                    {labels.map((to, j) => (
                      <td key={to}>
                        <label className="sr-only" htmlFor={`transition-${i}-${j}`}>
                          Probability from {label} to {to}
                        </label>
                        <input
                          id={`transition-${i}-${j}`}
                          aria-invalid={
                            cells[i][j].trim() === '' ||
                            !Number.isFinite(Number(cells[i][j])) ||
                            Number(cells[i][j]) < 0 ||
                            Number(cells[i][j]) > 1
                          }
                          type="number"
                          min="0"
                          max="1"
                          step="0.01"
                          value={cells[i][j]}
                          onChange={(event) => updateCell(i, j, event.target.value)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={valid ? 'markov-validation is-valid' : 'markov-validation'} role="status">
            {valid
              ? 'Every row is a valid probability distribution.'
              : (parseErrors[0] ?? 'Each row must sum to 1 (within 1e−9).')}
          </div>
          <section className="markov-stationary" aria-live="polite">
            <h3>Stationary distribution</h3>
            {stationary ? (
              <div className="markov-probabilities">
                {stationary.map((probability, i) => (
                  <div key={labels[i]}>
                    <span>{labels[i]}</span>
                    <strong>{(probability * 100).toFixed(1)}%</strong>
                    <i aria-hidden="true">
                      <b style={{ width: `${probability * 100}%` }} />
                    </i>
                  </div>
                ))}
              </div>
            ) : (
              <p>
                {valid
                  ? 'No unique stationary distribution exists for this matrix.'
                  : 'Complete a valid matrix to calculate the stationary distribution.'}
              </p>
            )}
          </section>
        </section>
        <div className="markov-results">
          <section className="markov-panel markov-run">
            <div className="markov-panel-heading">
              <div>
                <h2>Seeded simulation</h2>
                <p>Same matrix, start state, steps, and seed produce the same path.</p>
              </div>
            </div>
            <div className="markov-run-controls">
              <label>
                Start state
                <select value={start} onChange={(event) => setStart(Number(event.target.value))}>
                  {labels.map((label, i) => (
                    <option key={label} value={i}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Transitions
                <input
                  type="number"
                  min="1"
                  max="1000000"
                  step="1"
                  value={steps}
                  onChange={(event) => setSteps(event.target.value)}
                />
              </label>
              <label>
                Seed
                <input
                  type="number"
                  min="0"
                  max="4294967295"
                  step="1"
                  value={seed}
                  onChange={(event) => setSeed(event.target.value)}
                />
              </label>
            </div>
            <button className="network-primary markov-run-button" onClick={runSimulation}>
              Run simulation
            </button>
            {error && (
              <p className="network-error" role="alert">
                {error}
              </p>
            )}
          </section>
          <section className="markov-panel markov-output" aria-live="polite">
            <div className="markov-panel-heading">
              <div>
                <h2>Observed occupancy</h2>
                <p>
                  {run
                    ? `${run.steps.toLocaleString()} transitions · seed ${run.seed} · ${run.steps + 1} recorded states`
                    : 'Run a simulation to compare observed and long-run state weights.'}
                </p>
              </div>
            </div>
            {run ? (
              <>
                <div className="markov-bars">
                  {labels.map((label, i) => {
                    const observed = run.counts[i] / (run.steps + 1)
                    return (
                      <div className="markov-bar-row" key={label}>
                        <span>{label}</span>
                        <div
                          className="markov-track"
                          role="img"
                          aria-label={`${label}: observed ${(observed * 100).toFixed(1)} percent${stationary ? `, stationary ${(stationary[i] * 100).toFixed(1)} percent` : ''}`}
                        >
                          <i style={{ width: `${observed * 100}%` }} />
                          {stationary && <b style={{ left: `${stationary[i] * 100}%` }} />}
                        </div>
                        <strong>{(observed * 100).toFixed(1)}%</strong>
                      </div>
                    )
                  })}
                </div>
                <p className="markov-chart-key">
                  <i /> Observed <b /> Stationary estimate
                </p>
                <details className="markov-path">
                  <summary>Show first 40 states</summary>
                  <p>
                    {run.states
                      .slice(0, 40)
                      .map((index) => labels[index])
                      .join(' → ')}
                    {run.states.length > 40 ? ' → …' : ''}
                  </p>
                </details>
              </>
            ) : (
              <p className="markov-empty">No simulation yet.</p>
            )}
          </section>
        </div>
      </div>
      <p className="markov-limitation">
        Stationary weights are solved from πP = π with π summing to 1; reducible chains can have no unique
        solution. Occupancy includes the starting state and one sampled state per transition.
      </p>
    </section>
  )
}
