import { refinePoissonFEM } from '../lib/finiteElement'
import { useMemo, useState } from 'react'
import { Modal } from './Modal'
import { solveAdaptiveBVP, type ScalarBVP } from '../lib/adaptiveBvp'

const initial: ScalarBVP = {
  diffusion: '1',
  reaction: '0',
  forcing: '2',
  left: 0,
  right: 1,
  leftValue: 0,
  rightValue: 0,
  initialElements: 8,
  refinementRounds: 4,
}
function pathFor(
  points: { x: number; value: number }[],
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
) {
  const sx = (x: number) => 34 + ((x - minX) / (maxX - minX)) * 432
  const sy = (y: number) => 188 - ((y - minY) / (maxY - minY)) * 156
  return points
    .map((point, index) => `${index ? 'L' : 'M'} ${sx(point.x).toFixed(2)} ${sy(point.value).toFixed(2)}`)
    .join(' ')
}

function MeshReference() {
  const [elements, change] = useState(8)
  const rows = useMemo(() => refinePoissonFEM(elements), [elements])
  return (
    <details className="mesh-example">
      <summary>Check a uniform mesh against an exact solution</summary>
      <p>
        For −u″ = 2 with zero endpoints on [0, 1], the solution is u(x) = x(1 − x). This reference uses its
        own fixed equation.
      </p>
      <label>
        Reference elements{' '}
        <select value={elements} onChange={(e) => change(Number(e.target.value))}>
          {[2, 4, 8, 16, 32, 64].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <div className="fem-table-wrap">
        <table className="fem-table">
          <caption>Errors after doubling the number of elements</caption>
          <thead>
            <tr>
              <th>Elements</th>
              <th>L² error</th>
              <th>H¹ seminorm</th>
              <th>Largest nodal error</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.elements}>
                <td>{r.elements}</td>
                <td>{r.l2Error.toExponential(3)}</td>
                <td>{r.h1SemiError.toExponential(3)}</td>
                <td>{r.maxNodalError.toExponential(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
export function FiniteElementExplorer({ onClose }: { onClose: () => void }) {
  const [draft, setDraft] = useState<ScalarBVP>(initial)
  const [problem, setProblem] = useState<ScalarBVP>(initial)
  const [error, setError] = useState('')
  const [run, setRun] = useState(0)
  const result = useMemo(() => {
    try {
      return { data: solveAdaptiveBVP(problem), error: '' }
    } catch (cause) {
      return {
        data: null,
        error: cause instanceof Error ? cause.message : 'Could not solve this boundary value problem.',
      }
    }
  }, [problem, run])
  const meshes = result.data?.meshes ?? []
  const current = meshes.at(-1)
  const minValue = current ? Math.min(...current.nodes.map((node) => node.value)) : 0
  const maxValue = current ? Math.max(...current.nodes.map((node) => node.value)) : 1
  const yPad = Math.max((maxValue - minValue) * 0.08, 0.04)
  const minY = minValue - yPad,
    maxY = maxValue + yPad
  const convergence = meshes.map((mesh, index) => ({
    x: index,
    value: Math.log10(Math.max(mesh.estimatedError, 1e-16)),
  }))
  const minLog = Math.min(...convergence.map((point) => point.value), -4)
  const maxLog = Math.max(...convergence.map((point) => point.value), -4) + 0.25

  function setField<K extends keyof ScalarBVP>(key: K, value: ScalarBVP[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }))
  }
  function solve() {
    try {
      solveAdaptiveBVP(draft)
      setProblem({ ...draft })
      setRun((value) => value + 1)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not solve this boundary value problem.')
    }
  }
  const numberField = (
    label: string,
    key: 'left' | 'right' | 'leftValue' | 'rightValue' | 'initialElements' | 'refinementRounds',
    description?: string,
  ) => (
    <label className="fem-input-field" key={key}>
      <span>{label}</span>
      <input
        type="number"
        value={draft[key]}
        step={key === 'initialElements' || key === 'refinementRounds' ? 1 : 'any'}
        min={key === 'initialElements' ? 2 : key === 'refinementRounds' ? 1 : undefined}
        max={key === 'initialElements' ? 128 : key === 'refinementRounds' ? 7 : undefined}
        aria-describedby={description}
        onChange={(event) =>
          setField(key, event.target.value === '' ? Number.NaN : Number(event.target.value))
        }
        onKeyDown={(event) => {
          if (event.key === 'Enter') solve()
        }}
      />
    </label>
  )

  return (
    <Modal title="Adaptive boundary value solver" onClose={onClose} extraWide>
      <div className="fem-layout">
        <section className="fem-controls" aria-label="Equation and solver settings">
          <div className="fem-problem">
            <h3>Scalar second-order equation</h3>
            <p
              className="fem-equation"
              aria-label="negative derivative of p of x times derivative of u, plus q of x times u, equals f of x"
            >
              −(p(x)u′)′ + q(x)u = f(x)
            </p>
            <p>Continuous, piecewise linear Galerkin elements on a 1D interval.</p>
          </div>
          <div className="fem-expression-fields" aria-label="Equation coefficients">
            {(
              [
                ['Diffusion p(x)', 'diffusion'],
                ['Reaction q(x)', 'reaction'],
                ['Forcing f(x)', 'forcing'],
              ] as const
            ).map(([label, key]) => (
              <label className="fem-input-field" key={key}>
                <span>{label}</span>
                <input
                  value={draft[key]}
                  spellCheck={false}
                  aria-label={label}
                  onChange={(event) => setField(key, event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') solve()
                  }}
                />
              </label>
            ))}
          </div>
          <fieldset className="fem-boundaries">
            <legend>Interval and endpoint values</legend>
            <div className="fem-number-grid">
              {numberField('Left x', 'left')}
              {numberField('Right x', 'right')}
              {numberField('u(left)', 'leftValue')}
              {numberField('u(right)', 'rightValue')}
            </div>
          </fieldset>
          <fieldset className="fem-boundaries">
            <legend>Adaptive mesh</legend>
            <div className="fem-number-grid">
              {numberField('Starting elements', 'initialElements', 'fem-mesh-help')}
              {numberField('Refinement rounds', 'refinementRounds', 'fem-mesh-help')}
            </div>
            <p className="fem-help" id="fem-mesh-help">
              Each round bisects the 40% of elements with the largest estimated residual indicator. Limit:
              1,024 elements.
            </p>
          </fieldset>
          <button className="primary-button fem-solve" onClick={solve}>
            Solve and refine
          </button>
          {error && (
            <p className="fem-error" role="alert">
              {error}
            </p>
          )}
          <p className="fem-limit-note">
            Expressions use x, arithmetic, and supported math functions. The solver checks p(x) at quadrature
            points; singular or indefinite systems may not have a unique solution.
          </p>
        </section>
        <section className="fem-results" aria-label="Numerical solution and convergence">
          <MeshReference />
          {current ? (
            <>
              <div className="fem-chart-heading">
                <div>
                  <h3>Approximate solution</h3>
                  <p>
                    {current.elements.toLocaleString()} elements · {current.nodes.length.toLocaleString()}{' '}
                    nodes · adaptive mesh
                  </p>
                </div>
              </div>
              <svg
                className="fem-chart"
                viewBox="0 0 500 220"
                role="img"
                aria-labelledby="fem-chart-title fem-chart-desc"
              >
                <title id="fem-chart-title">Computed boundary value solution</title>
                <desc id="fem-chart-desc">
                  Piecewise linear solution over the requested interval with {current.nodes.length} mesh
                  nodes.
                </desc>
                <path d="M34 188H466M34 32V188" fill="none" stroke="#dfe4ec" />
                <path
                  d={pathFor(current.nodes, problem.left, problem.right, minY, maxY)}
                  fill="none"
                  stroke="#6254db"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                {current.nodes.length < 80 &&
                  current.nodes.map((point) => (
                    <circle
                      key={point.x}
                      cx={34 + ((point.x - problem.left) / (problem.right - problem.left)) * 432}
                      cy={188 - ((point.value - minY) / (maxY - minY)) * 156}
                      r="2.5"
                      fill="#fff"
                      stroke="#5143c7"
                      strokeWidth="1.5"
                    />
                  ))}
                <text x="34" y="207" fontSize="10" fill="#68748a">
                  {problem.left}
                </text>
                <text x="466" y="207" textAnchor="end" fontSize="10" fill="#68748a">
                  {problem.right}
                </text>
              </svg>
              <div className="fem-legend">
                <span>
                  <i className="fem-key fem-key-numeric" /> P1 finite element approximation
                </span>
              </div>
              <div className="fem-metrics" aria-label="Final mesh summary">
                <div>
                  <span>Residual estimator</span>
                  <strong>{current.estimatedError.toExponential(3)}</strong>
                </div>
                <div>
                  <span>Adaptive rounds</span>
                  <strong>{meshes.length - 1}</strong>
                </div>
                <div>
                  <span>Finest element</span>
                  <strong>
                    {Math.min(
                      ...current.nodes.slice(1).map((node, index) => node.x - current.nodes[index].x),
                    ).toExponential(2)}
                  </strong>
                </div>
              </div>
              <h3 className="fem-table-title">Estimated error by refinement</h3>
              <svg
                className="fem-convergence"
                viewBox="0 0 500 130"
                role="img"
                aria-labelledby="fem-convergence-title fem-convergence-desc"
              >
                <title id="fem-convergence-title">Residual estimate by adaptive refinement round</title>
                <desc id="fem-convergence-desc">
                  The plotted log base ten residual estimate over {meshes.length} meshes.
                </desc>
                <path d="M38 10V104H466" fill="none" stroke="#dfe4ec" />
                <path
                  d={convergence
                    .map(
                      (point, i) =>
                        `${i ? 'L' : 'M'} ${(38 + (i * 428) / Math.max(1, convergence.length - 1)).toFixed(1)} ${(10 + ((maxLog - point.value) / Math.max(maxLog - minLog, 0.01)) * 86).toFixed(1)}`,
                    )
                    .join(' ')}
                  fill="none"
                  stroke="#16856e"
                  strokeWidth="2.5"
                />
                {convergence.map((point, i) => (
                  <circle
                    key={i}
                    cx={38 + (i * 428) / Math.max(1, convergence.length - 1)}
                    cy={10 + ((maxLog - point.value) / Math.max(maxLog - minLog, 0.01)) * 86}
                    r="3"
                    fill="#16856e"
                  >
                    <title>
                      Round {i}: {Math.pow(10, point.value).toExponential(3)}
                    </title>
                  </circle>
                ))}
                {convergence.map((_, i) => (
                  <text
                    key={i}
                    x={38 + (i * 428) / Math.max(1, convergence.length - 1)}
                    y="121"
                    textAnchor="middle"
                    fontSize="10"
                    fill="#68748a"
                  >
                    {i}
                  </text>
                ))}
                <text x="8" y="16" fontSize="9" fill="#68748a">
                  log₁₀ η
                </text>
                <text x="466" y="121" textAnchor="end" fontSize="9" fill="#68748a">
                  round
                </text>
              </svg>
              <div className="fem-legend">
                <span>
                  <i className="fem-key fem-key-estimate" /> Estimated residual η
                </span>
              </div>
              <div className="fem-table-wrap">
                <table className="fem-table">
                  <caption>Element count and estimated residual after each adaptive mesh refinement</caption>
                  <thead>
                    <tr>
                      <th scope="col">Round</th>
                      <th scope="col">Elements</th>
                      <th scope="col">Estimated residual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meshes.map((mesh, index) => (
                      <tr key={index}>
                        <th scope="row">{index}</th>
                        <td>{mesh.elements}</td>
                        <td>{mesh.estimatedError.toExponential(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="fem-interpretation" role="status">
                {result.data?.estimateDecreased
                  ? 'The residual estimate decreased overall across the computed meshes.'
                  : 'The residual estimate did not decrease overall; inspect coefficient behavior and extend or adjust the mesh.'}{' '}
                The residual indicator is a discretization diagnostic, not a certified error bound. No exact
                solution is assumed.
              </p>
            </>
          ) : (
            <p className="fem-error" role="alert">
              {result.error}
            </p>
          )}
        </section>
      </div>
    </Modal>
  )
}
