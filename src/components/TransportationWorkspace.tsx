import { useState } from 'react'
import {
  solveTransportation,
  type TransportationProblem,
  type TransportationResult,
} from '../lib/transportation'

const example: TransportationProblem = {
  balance: 'auto',
  supply: [35, 50, 40],
  demand: [45, 20, 30, 30],
  costs: [
    [8, 6, 10, 9],
    [9, 12, 13, 7],
    [14, 9, 16, 5],
  ],
}
const fmt = (n: number) => Number(n.toPrecision(6)).toString()

export function TransportationWorkspace() {
  const [problem, setProblem] = useState<TransportationProblem>(() => structuredClone(example))
  const [result, setResult] = useState<TransportationResult | null>(null)
  const [error, setError] = useState('')
  const change = (next: TransportationProblem) => {
    setProblem(next)
    setResult(null)
    setError('')
  }
  const solve = () => {
    try {
      setResult(solveTransportation(problem))
      setError('')
    } catch (cause) {
      setResult(null)
      setError(cause instanceof Error ? cause.message : 'Could not solve this transportation problem.')
    }
  }
  const rename = (axis: 'source' | 'destination', index: number) =>
    `${axis === 'source' ? 'Source' : 'Destination'} ${index + 1}`
  return (
    <section className="transport-workspace" aria-labelledby="transport-title">
      <header className="transport-heading">
        <div>
          <p className="transport-kicker">OPERATIONS RESEARCH · MINIMUM COST</p>
          <h1 id="transport-title">Transportation</h1>
          <p>Assign shipments across routes to meet demand at the lowest total cost.</p>
        </div>
        <button type="button" className="transport-example" onClick={() => change(structuredClone(example))}>
          Load sample problem
        </button>
      </header>
      <div className="transport-layout">
        <section className="transport-editor" aria-label="Transportation problem inputs">
          <div className="transport-balance">
            <label htmlFor="transport-balance">Supply and demand</label>
            <select
              id="transport-balance"
              value={problem.balance}
              onChange={(e) =>
                change({ ...problem, balance: e.target.value as TransportationProblem['balance'] })
              }
            >
              <option value="auto">Balance automatically with a dummy route</option>
              <option value="require">Require equal totals</option>
            </select>
            <p>Automatic balancing adds a zero-cost source or destination when totals differ.</p>
          </div>
          <div
            className="transport-matrix-scroll"
            tabIndex={0}
            aria-label="Editable route cost matrix, horizontally scrollable"
          >
            <table className="transport-matrix">
              <caption>Route costs, supplies, and destination demands</caption>
              <thead>
                <tr>
                  <th scope="col">Route cost</th>
                  {problem.demand.map((_, j) => (
                    <th scope="col" key={j}>
                      <label htmlFor={`transport-demand-${j}`}>Destination {j + 1}</label>
                      <input
                        id={`transport-demand-${j}`}
                        aria-label={`Demand at destination ${j + 1}`}
                        type="number"
                        min="0"
                        step="any"
                        value={problem.demand[j]}
                        onChange={(e) =>
                          change({
                            ...problem,
                            demand: problem.demand.map((v, k) =>
                              k === j ? e.currentTarget.valueAsNumber : v,
                            ),
                          })
                        }
                      />
                      <button
                        className="transport-remove"
                        type="button"
                        disabled={problem.demand.length <= 1}
                        aria-label={`Remove destination ${j + 1}`}
                        onClick={() =>
                          change({
                            ...problem,
                            demand: problem.demand.filter((_, k) => k !== j),
                            costs: problem.costs.map((row) => row.filter((_, k) => k !== j)),
                          })
                        }
                      >
                        Remove
                      </button>
                    </th>
                  ))}
                  <th scope="col">Supply</th>
                </tr>
              </thead>
              <tbody>
                {problem.supply.map((amount, i) => (
                  <tr key={i}>
                    <th scope="row">
                      {rename('source', i)}
                      <button
                        className="transport-remove"
                        type="button"
                        disabled={problem.supply.length <= 1}
                        aria-label={`Remove source ${i + 1}`}
                        onClick={() =>
                          change({
                            ...problem,
                            supply: problem.supply.filter((_, k) => k !== i),
                            costs: problem.costs.filter((_, k) => k !== i),
                          })
                        }
                      >
                        Remove
                      </button>
                    </th>
                    {problem.demand.map((_, j) => (
                      <td key={j}>
                        <label
                          className="sr-only"
                          htmlFor={`transport-cost-${i}-${j}`}
                        >{`Cost from source ${i + 1} to destination ${j + 1}`}</label>
                        <input
                          id={`transport-cost-${i}-${j}`}
                          aria-label={`Cost from source ${i + 1} to destination ${j + 1}`}
                          type="number"
                          step="any"
                          value={problem.costs[i]?.[j] ?? 0}
                          onChange={(e) =>
                            change({
                              ...problem,
                              costs: problem.costs.map((row, r) =>
                                r === i
                                  ? row.map((v, c) => (c === j ? e.currentTarget.valueAsNumber : v))
                                  : row,
                              ),
                            })
                          }
                        />
                      </td>
                    ))}
                    <td>
                      <label
                        className="sr-only"
                        htmlFor={`transport-supply-${i}`}
                      >{`Supply at source ${i + 1}`}</label>
                      <input
                        id={`transport-supply-${i}`}
                        aria-label={`Supply at source ${i + 1}`}
                        type="number"
                        min="0"
                        step="any"
                        value={amount}
                        onChange={(e) =>
                          change({
                            ...problem,
                            supply: problem.supply.map((v, k) =>
                              k === i ? e.currentTarget.valueAsNumber : v,
                            ),
                          })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Totals</th>
                  {problem.demand.map((_, j) => (
                    <td key={j}>{fmt(problem.demand[j])}</td>
                  ))}
                  <td>{fmt(problem.supply.reduce((a, b) => a + b, 0))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="transport-actions">
            <button
              type="button"
              onClick={() =>
                change({
                  ...problem,
                  supply: [...problem.supply, 0],
                  costs: [...problem.costs, Array(problem.demand.length).fill(0)],
                })
              }
              disabled={problem.supply.length >= 30}
            >
              Add source
            </button>
            <button
              type="button"
              onClick={() =>
                change({
                  ...problem,
                  demand: [...problem.demand, 0],
                  costs: problem.costs.map((row) => [...row, 0]),
                })
              }
              disabled={problem.demand.length >= 30}
            >
              Add destination
            </button>
            <button type="button" className="transport-solve" onClick={solve}>
              Find minimum cost
            </button>
          </div>
          {error && (
            <p className="transport-error" role="alert">
              {error}
            </p>
          )}
        </section>
        <section className="transport-results" aria-live="polite">
          <div className="transport-result-head">
            <div>
              <h2>Shipment plan</h2>
              <p>Quantity sent on each route</p>
            </div>
            {result && (
              <span className="transport-optimal">
                {result.optimal ? 'Optimality verified' : 'Optimality not verified'}
              </span>
            )}
          </div>
          {result ? (
            <>
              <p className="transport-total">
                Total cost <strong>{fmt(result.totalCost)}</strong>
              </p>
              {result.added && (
                <p className="transport-adjustment">
                  Balanced with a {fmt(result.added.amount)}-unit dummy {result.added.type} at zero cost.
                </p>
              )}
              <div
                className="transport-matrix-scroll transport-plan-scroll"
                tabIndex={0}
                aria-label="Scrollable optimal shipment plan"
              >
                <table className="transport-plan">
                  <caption>Optimal shipment quantities and route costs</caption>
                  <thead>
                    <tr>
                      <th scope="col">Source</th>
                      {result.balancedDemand.map((_, j) => (
                        <th scope="col" key={j}>
                          {j < problem.demand.length ? rename('destination', j) : 'Dummy destination'}
                        </th>
                      ))}
                      <th scope="col">Shipped</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.shipments.map((row, i) => (
                      <tr key={i}>
                        <th scope="row">
                          {i < problem.supply.length ? rename('source', i) : 'Dummy source'}
                        </th>
                        {row.map((quantity, j) => (
                          <td key={j}>
                            {fmt(quantity)}
                            <small>
                              cost{' '}
                              {fmt(
                                result.reducedCosts[i][j] +
                                  result.columnPotentials[j] -
                                  result.rowPotentials[i],
                              )}
                            </small>
                          </td>
                        ))}
                        <td>{fmt(row.reduce((a, b) => a + b, 0))}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Received</th>
                      {result.balancedDemand.map((_, j) => (
                        <td key={j}>{fmt(result.shipments.reduce((sum, row) => sum + row[j], 0))}</td>
                      ))}
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
              <details className="transport-proof">
                <summary>Optimality check</summary>
                <p>
                  Minimum-cost flow used {result.augmentations} shipment augmentations. For every unused
                  route, reduced cost is non-negative; no residual route cycle can lower the plan’s cost.
                </p>
                <div className="transport-matrix-scroll">
                  <table>
                    <caption>Route reduced costs</caption>
                    <thead>
                      <tr>
                        <th scope="col">Source</th>
                        {result.balancedDemand.map((_, j) => (
                          <th scope="col" key={j}>
                            {j < problem.demand.length ? rename('destination', j) : 'Dummy destination'}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.reducedCosts.map((row, i) => (
                        <tr key={i}>
                          <th scope="row">
                            {i < problem.supply.length ? rename('source', i) : 'Dummy source'}
                          </th>
                          {row.map((cost, j) => (
                            <td key={j}>{fmt(cost)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          ) : (
            <p className="transport-empty">
              Edit the route costs, supply, or demand, then find a minimum-cost shipment plan.
            </p>
          )}
          <p className="transport-limit">
            Assumes divisible shipments, no route capacity limits, and linear per-unit costs. Up to 30 sources
            and 30 destinations.
          </p>
        </section>
      </div>
    </section>
  )
}
