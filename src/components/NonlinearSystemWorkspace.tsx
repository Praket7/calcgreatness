import { FormattedInput } from './FormattedInput'
import { useState } from 'react'
import { Play, RotateCcw } from 'lucide-react'
import { solveNonlinearSystem, type SystemResult } from '../lib/nonlinearSystem'

const examples = [
  {
    name: 'Circle and line',
    equations: ['x^2 + y^2 = 5', 'x - y = 1'],
    initial: [1.8, 0.8],
    variableScales: [1, 1],
    residualScales: [1, 1],
  },
  {
    name: 'Mildly stiff',
    equations: ['1000000*x + y = 2000001', 'x - y = 1'],
    initial: [1.2, 0.3],
    variableScales: [1, 1],
    residualScales: [1000000, 1],
  },
  {
    name: 'Ill-conditioned pair',
    equations: ['x + y = 2', 'x + 1.00000001*y = 2.00000001'],
    initial: [0, 0],
    variableScales: [1, 1],
    residualScales: [1, 1],
  },
  {
    name: 'Singular pair',
    equations: ['x + y = 2', '2*x + 2*y = 4'],
    initial: [0, 0],
    variableScales: [1, 1],
    residualScales: [1, 1],
  },
]
const variableNames = ['x', 'y', 'z', 'u', 'v', 'w', 'p', 'q']
const fmt = (value: number, digits = 6) =>
  Number.isFinite(value) ? Number(value.toPrecision(digits)).toString() : '∞'
const list = (values: number[]) => values.join(', ')
const parseList = (source: string) =>
  source.split(',').map((item) => (item.trim() === '' ? NaN : Number(item.trim())))

export function NonlinearSystemWorkspace() {
  const [equations, setEquations] = useState(examples[0].equations)
  const variables = variableNames.slice(0, equations.length)
  const [initial, setInitial] = useState(examples[0].initial)
  const [variableScales, setVariableScales] = useState(examples[0].variableScales)
  const [residualScales, setResidualScales] = useState(examples[0].residualScales)
  const [tolerance, setTolerance] = useState('1e-8')
  const [maxIterations, setMaxIterations] = useState('40')
  const [result, setResult] = useState<SystemResult | null>(null)
  const [error, setError] = useState('')
  const choose = (name: string) => {
    const item = examples.find((example) => example.name === name)
    if (!item) return
    setEquations([...item.equations])
    setInitial([...item.initial])
    setVariableScales([...item.variableScales])
    setResidualScales([...item.residualScales])
    setResult(null)
    setError('')
  }
  const run = () => {
    try {
      setResult(
        solveNonlinearSystem({
          variables,
          equations,
          initial,
          variableScales,
          residualScales,
          tolerance: Number(tolerance),
          maxIterations: Number(maxIterations),
        }),
      )
      setError('')
    } catch (cause) {
      setResult(null)
      setError(cause instanceof Error ? cause.message : 'Could not solve this system.')
    }
  }
  const reset = () => {
    choose('Circle and line')
    setTolerance('1e-8')
    setMaxIterations('40')
  }
  const addUnknown = () => {
    if (variables.length >= 8) return
    const name = variableNames[variables.length]
    setEquations((current) => [...current, `${name} = 0`])
    setInitial((current) => [...current, 0])
    setVariableScales((current) => [...current, 1])
    setResidualScales((current) => [...current, 1])
    setResult(null)
  }
  const removeUnknown = () => {
    if (variables.length <= 1) return
    setEquations((current) => current.slice(0, -1))
    setInitial((current) => current.slice(0, -1))
    setVariableScales((current) => current.slice(0, -1))
    setResidualScales((current) => current.slice(0, -1))
    setResult(null)
  }
  return (
    <section className="system-workspace" aria-labelledby="system-title">
      <header className="system-heading">
        <div>
          <p className="optimization-kicker">NUMERICAL METHODS</p>
          <h1 id="system-title">Nonlinear equation system</h1>
          <p>Solve coupled equations and inspect the local linear model.</p>
        </div>
        <button className="secondary-button" type="button" onClick={reset}>
          <RotateCcw size={15} /> Reset
        </button>
      </header>
      <div className="system-layout">
        <section className="system-controls" aria-label="System settings">
          <label className="sys-control">
            Reference case
            <select
              onChange={(event) => choose(event.target.value)}
              value={
                examples.find(
                  (item) =>
                    item.equations.length === equations.length &&
                    item.equations.every((equation, i) => equation === equations[i]),
                )?.name ?? 'Custom'
              }
            >
              <option>Custom</option>
              {examples.map((item) => (
                <option key={item.name}>{item.name}</option>
              ))}
            </select>
          </label>
          <fieldset className="sys-equations">
            <legend>Equations · unknowns {variables.join(', ')}</legend>
            {equations.map((equation, index) => (
              <label key={index}>
                F{index + 1}({variables.join(', ')})
                <FormattedInput
                  aria-label={`Equation ${index + 1}`}
                  spellCheck={false}
                  value={equation}
                  onChange={(event) => {
                    setEquations((current) =>
                      current.map((value, i) => (i === index ? event.target.value : value)),
                    )
                    setResult(null)
                  }}
                />
              </label>
            ))}
            <div className="sys-count-controls">
              <button
                type="button"
                className="secondary-button"
                onClick={removeUnknown}
                disabled={variables.length <= 1}
              >
                Remove unknown
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={addUnknown}
                disabled={variables.length >= 8}
              >
                Add unknown
              </button>
            </div>
          </fieldset>
          <label className="sys-control">
            Initial values <span className="sys-help">{variables.join(', ')} order</span>
            <input
              aria-label={`Initial values for ${variables.join(' and ')}`}
              inputMode="decimal"
              value={list(initial)}
              onChange={(event) => {
                setInitial(parseList(event.target.value))
                setResult(null)
              }}
            />
          </label>
          <label className="sys-control">
            Variable scales <span className="sys-help">positive units in {variables.join(', ')} order</span>
            <input
              aria-label={`Variable scales for ${variables.join(' and ')}`}
              inputMode="decimal"
              value={list(variableScales)}
              onChange={(event) => {
                setVariableScales(parseList(event.target.value))
                setResult(null)
              }}
            />
          </label>
          <label className="sys-control">
            Residual scales <span className="sys-help">positive units in F1…F{equations.length} order</span>
            <input
              aria-label="Residual scales for each equation"
              inputMode="decimal"
              value={list(residualScales)}
              onChange={(event) => {
                setResidualScales(parseList(event.target.value))
                setResult(null)
              }}
            />
          </label>
          <div className="sys-advanced">
            <label className="sys-control">
              Tolerance
              <input
                aria-label="Scaled residual tolerance"
                type="number"
                min="1e-14"
                max="0.999999"
                step="any"
                value={tolerance}
                onChange={(event) => {
                  setTolerance(event.target.value)
                  setResult(null)
                }}
              />
            </label>
            <label className="sys-control">
              Iteration limit
              <input
                aria-label="Iteration limit"
                type="number"
                min="1"
                max="200"
                step="1"
                value={maxIterations}
                onChange={(event) => {
                  setMaxIterations(event.target.value)
                  setResult(null)
                }}
              />
            </label>
          </div>
          <button className="primary-button sys-run" type="button" onClick={run}>
            <Play size={16} fill="currentColor" /> Solve system
          </button>
          {error && (
            <p className="workspace-error" role="alert">
              {error}
            </p>
          )}
          <p className="sys-note">
            Damped Newton with central finite differences and backtracking. Scales act on variables and
            residuals independently.
          </p>
        </section>
        <div className="system-results">
          <section className="sys-panel">
            <div className="opt-panel-heading">
              <div>
                <h2>Solution and diagnostics</h2>
                <p>Infinity-norm residual and scaled Jacobian conditioning</p>
              </div>
              {result && (
                <span className={result.converged ? 'opt-status' : 'opt-status incomplete'}>
                  {result.converged ? 'Converged' : 'Stopped'}
                </span>
              )}
            </div>
            {result ? (
              <>
                <div className="sys-summary">
                  {result.values.map((value, index) => (
                    <div key={index}>
                      <span>{variables[index]}</span>
                      <strong>{fmt(value, 10)}</strong>
                    </div>
                  ))}
                  <div>
                    <span>Scaled residual norm</span>
                    <strong>
                      {fmt(
                        Math.max(...result.residuals.map((value, i) => Math.abs(value / residualScales[i]))),
                        4,
                      )}
                    </strong>
                  </div>
                  <div>
                    <span>Scaled condition estimate</span>
                    <strong>{fmt(result.condition, 5)}</strong>
                  </div>
                  <div>
                    <span>Newton steps</span>
                    <strong>{result.iterations.length}</strong>
                  </div>
                </div>
                <p className="sys-message" role="status">
                  {result.message}
                  {result.condition > 1e8 && (
                    <span>
                      {' '}
                      High conditioning: small input or rounding changes may cause large solution changes.
                    </span>
                  )}
                </p>
                <h3>Residuals at reported values</h3>
                <div className="sys-residuals">
                  {result.residuals.map((value, index) => (
                    <span key={index}>
                      F{index + 1} = {fmt(value, 8)}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <p className="opt-empty">
                Choose a reference case or edit the equations, then solve to inspect the result.
              </p>
            )}
          </section>
          <section className="sys-panel">
            <div className="opt-panel-heading">
              <div>
                <h2>Jacobian</h2>
                <p>∂Fᵢ / ∂xⱼ at the reported point · central finite differences</p>
              </div>
            </div>
            {result ? (
              <div className="sys-matrix-wrap">
                <table className="sys-matrix">
                  <caption className="sr-only">Jacobian at the reported solution</caption>
                  <thead>
                    <tr>
                      <th scope="col"> </th>
                      {variables.map((name) => (
                        <th scope="col" key={name}>
                          ∂/∂{name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.jacobian.map((row, index) => (
                      <tr key={index}>
                        <th scope="row">F{index + 1}</th>
                        {row.map((value, col) => (
                          <td key={col}>{fmt(value, 7)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <table className="sys-matrix">
                  <caption>Scaled Jacobian used by Newton’s method</caption>
                  <thead>
                    <tr>
                      <th scope="col"> </th>
                      {variables.map((_, index) => (
                        <th scope="col" key={index}>
                          z{index + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.scaledJacobian.map((row, index) => (
                      <tr key={index}>
                        <th scope="row">F{index + 1}</th>
                        {row.map((value, col) => (
                          <td key={col}>{fmt(value, 7)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="opt-empty">Jacobian entries appear after the first solve.</p>
            )}
          </section>
          {result && (
            <section className="sys-panel">
              <div className="opt-panel-heading">
                <div>
                  <h2>Iteration trace</h2>
                  <p>Residual norm, damping and condition estimate by step</p>
                </div>
              </div>
              <div className="sys-table-scroll" tabIndex={0} aria-label="Scrollable Newton iteration trace">
                <table className="sys-trace">
                  <caption className="sr-only">Damped Newton iteration trace</caption>
                  <thead>
                    <tr>
                      <th scope="col">Step</th>
                      {variables.map((name) => (
                        <th scope="col" key={name}>
                          {name}
                        </th>
                      ))}
                      <th scope="col">Scaled residual</th>
                      <th scope="col">Damping</th>
                      <th scope="col">Condition</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.iterations.map((step) => (
                      <tr key={step.iteration}>
                        <th scope="row">{step.iteration}</th>
                        {step.values.map((value, index) => (
                          <td key={index}>{fmt(value, 5)}</td>
                        ))}
                        <td>{fmt(step.residualNorm, 4)}</td>
                        <td>{fmt(step.damping, 3)}</td>
                        <td>{fmt(step.condition, 4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          <p className="sys-limitation">
            A local Newton solve can depend on its initial point and may miss other roots. The condition
            estimate is local and based on a finite-difference Jacobian; it is not a proof of uniqueness or a
            global error bound.
          </p>
        </div>
      </div>
    </section>
  )
}
