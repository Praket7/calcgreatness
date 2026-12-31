import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { solveLinearProgram, type LPConstraint, type LPPoint, type LPProblem } from '../lib/linearProgramming'
import { useSpecializedState } from '../lib/specializedWorkspace'
import { TransportationWorkspace } from './TransportationWorkspace'

const format = (n: number) => Number(n.toPrecision(5)).toString()
const examples = {
  production: {
    direction: 'maximize' as const,
    objective: { x: 3, y: 2 },
    bounds: { xMin: 0, xMax: 8, yMin: 0, yMax: 8 },
    constraints: [
      { id: 'c1', x: 2, y: 1, relation: '<=' as const, bound: 8 },
      { id: 'c2', x: 1, y: 2, relation: '<=' as const, bound: 8 },
    ],
  },
  diet: {
    direction: 'minimize' as const,
    objective: { x: 4, y: 6 },
    bounds: { xMin: 0, xMax: 10, yMin: 0, yMax: 10 },
    constraints: [
      { id: 'c1', x: 2, y: 1, relation: '>=' as const, bound: 8 },
      { id: 'c2', x: 1, y: 3, relation: '>=' as const, bound: 9 },
    ],
  },
}
function RegionPlot({
  problem,
  result,
  showSolution,
}: {
  problem: LPProblem
  result: ReturnType<typeof solveLinearProgram> | null
  showSolution: boolean
}) {
  const { xMin, xMax, yMin, yMax } = problem.bounds
  const W = 720,
    H = 470,
    L = 54,
    R = 20,
    T = 22,
    B = 44,
    iw = W - L - R,
    ih = H - T - B
  const px = (x: number) => L + ((x - xMin) / (xMax - xMin)) * iw,
    py = (y: number) => T + ih - ((y - yMin) / (yMax - yMin)) * ih
  const poly = result?.polygon.map((p) => `${px(p.x)},${py(p.y)}`).join(' ') ?? ''
  const lines = useMemo(
    () =>
      problem.constraints.map((c) => {
        const pts: LPPoint[] = []
        if (c.y !== 0) {
          for (const x of [xMin, xMax]) {
            const y = (c.bound - c.x * x) / c.y
            if (y >= yMin && y <= yMax) pts.push({ x, y })
          }
        }
        if (c.x !== 0) {
          for (const y of [yMin, yMax]) {
            const x = (c.bound - c.y * y) / c.x
            if (x >= xMin && x <= xMax) pts.push({ x, y })
          }
        }
        return {
          c,
          pts: pts
            .filter((p, i, a) => !a.slice(0, i).some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1e-8))
            .slice(0, 2),
        }
      }),
    [problem.constraints, xMin, xMax, yMin, yMax],
  )
  return (
    <svg
      className="lp-plot"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Feasible region plot. x from ${format(xMin)} to ${format(xMax)}, y from ${format(yMin)} to ${format(yMax)}.`}
    >
      <rect x={L} y={T} width={iw} height={ih} fill="#fff" />
      {Array.from({ length: 6 }, (_, i) => {
        const x = xMin + ((xMax - xMin) * i) / 5,
          y = yMin + ((yMax - yMin) * i) / 5
        return (
          <g key={i}>
            <line x1={px(x)} x2={px(x)} y1={T} y2={T + ih} className="lp-gridline" />
            <line x1={L} x2={L + iw} y1={py(y)} y2={py(y)} className="lp-gridline" />
            <text x={px(x)} y={T + ih + 19} textAnchor="middle" className="lp-tick">
              {format(x)}
            </text>
            <text x={L - 9} y={py(y) + 4} textAnchor="end" className="lp-tick">
              {format(y)}
            </text>
          </g>
        )
      })}
      <line x1={L} x2={L + iw} y1={py(0)} y2={py(0)} className="lp-axis" />
      <line x1={px(0)} x2={px(0)} y1={T} y2={T + ih} className="lp-axis" />
      {result && result.polygon.length > 0 && <polygon points={poly} className="lp-region" />}
      {lines.map(
        ({ c, pts }) =>
          pts.length === 2 && (
            <line
              key={c.id}
              x1={px(pts[0].x)}
              y1={py(pts[0].y)}
              x2={px(pts[1].x)}
              y2={py(pts[1].y)}
              className="lp-boundary"
            />
          ),
      )}
      {showSolution && result && (
        <>
          <line
            x1={px(result.point.x) - 7}
            x2={px(result.point.x) + 7}
            y1={py(result.point.y)}
            y2={py(result.point.y)}
            className="lp-solution-cross"
          />
          <line
            x1={px(result.point.x)}
            x2={px(result.point.x)}
            y1={py(result.point.y) - 7}
            y2={py(result.point.y) + 7}
            className="lp-solution-cross"
          />
          <circle cx={px(result.point.x)} cy={py(result.point.y)} r="5" className="lp-solution" />
        </>
      )}
      <text x={L + iw} y={H - 7} textAnchor="end" className="lp-axis-label">
        x
      </text>
      <text x="12" y={T + 8} className="lp-axis-label">
        y
      </text>
    </svg>
  )
}
function TwoVariableWorkspace() {
  const [problem, setProblem] = useSpecializedState('linearProgramming')
  const [error, setError] = useState('')
  const [result, setResult] = useState<ReturnType<typeof solveLinearProgram> | null>(null)
  const preview = useMemo(() => {
    try {
      return solveLinearProgram(problem)
    } catch {
      return null
    }
  }, [problem])
  const update = (patch: Partial<typeof problem>) => {
    setProblem((p) => ({ ...p, ...patch }))
    setResult(null)
    setError('')
  }
  const setConstraint = (id: string, patch: Partial<LPConstraint>) =>
    update({ constraints: problem.constraints.map((c) => (c.id === id ? { ...c, ...patch } : c)) })
  const solve = () => {
    try {
      setResult(solveLinearProgram(problem))
      setError('')
    } catch (e) {
      setResult(null)
      setError(e instanceof Error ? e.message : 'Could not solve this problem.')
    }
  }
  return (
    <section className="lp-workspace" aria-label="Linear programming workspace">
      <header className="lp-heading">
        <div>
          <p className="lp-kicker">TWO VARIABLES · LINEAR CONSTRAINTS</p>
          <h1>Linear programming</h1>
          <p>Set an objective and constraints to find the best feasible corner.</p>
        </div>
        <label className="lp-example">
          Example
          <select
            aria-label="Load a linear programming example"
            value=""
            onChange={(e) => {
              const key = e.target.value as keyof typeof examples
              if (key) update(examples[key])
            }}
          >
            <option value="">Choose an example</option>
            <option value="production">Production planning</option>
            <option value="diet">Least-cost mix</option>
          </select>
        </label>
      </header>
      <div className="lp-layout">
        <aside className="lp-controls">
          <fieldset className="lp-direction">
            <legend>Goal</legend>
            <button
              type="button"
              aria-pressed={problem.direction === 'maximize'}
              className={problem.direction === 'maximize' ? 'selected' : ''}
              onClick={() => update({ direction: 'maximize' })}
            >
              Maximize
            </button>
            <button
              type="button"
              aria-pressed={problem.direction === 'minimize'}
              className={problem.direction === 'minimize' ? 'selected' : ''}
              onClick={() => update({ direction: 'minimize' })}
            >
              Minimize
            </button>
          </fieldset>
          <div className="lp-objective">
            <strong>Objective</strong>
            <span>Optimize z =</span>
            <label>
              <span className="sr-only">Coefficient of x in objective</span>
              <input
                type="number"
                step="any"
                value={problem.objective.x}
                onChange={(e) => update({ objective: { ...problem.objective, x: Number(e.target.value) } })}
              />
              x
            </label>
            <span>+</span>
            <label>
              <span className="sr-only">Coefficient of y in objective</span>
              <input
                type="number"
                step="any"
                value={problem.objective.y}
                onChange={(e) => update({ objective: { ...problem.objective, y: Number(e.target.value) } })}
              />
              y
            </label>
          </div>
          <div className="lp-constraints-head">
            <strong>Constraints</strong>
            <button
              type="button"
              disabled={problem.constraints.length >= 30}
              onClick={() =>
                update({
                  constraints: [
                    ...problem.constraints,
                    { id: crypto.randomUUID(), x: 1, y: 1, relation: '<=', bound: 8 },
                  ],
                })
              }
            >
              <Plus size={15} /> Add
            </button>
          </div>
          <div className="lp-constraints">
            {problem.constraints.map((c, i) => (
              <div className="lp-constraint" key={c.id}>
                <label>
                  <span className="sr-only">Constraint {i + 1}, x coefficient</span>
                  <input
                    type="number"
                    step="any"
                    value={c.x}
                    onChange={(e) => setConstraint(c.id, { x: Number(e.target.value) })}
                  />
                  <span>x</span>
                </label>
                <span>+</span>
                <label>
                  <span className="sr-only">Constraint {i + 1}, y coefficient</span>
                  <input
                    type="number"
                    step="any"
                    value={c.y}
                    onChange={(e) => setConstraint(c.id, { y: Number(e.target.value) })}
                  />
                  <span>y</span>
                </label>
                <select
                  aria-label={`Constraint ${i + 1} relation`}
                  value={c.relation}
                  onChange={(e) =>
                    setConstraint(c.id, { relation: e.target.value as LPConstraint['relation'] })
                  }
                >
                  <option value="<=">≤</option>
                  <option value=">=">≥</option>
                  <option value="=">=</option>
                </select>
                <label>
                  <span className="sr-only">Constraint {i + 1} bound</span>
                  <input
                    type="number"
                    step="any"
                    value={c.bound}
                    onChange={(e) => setConstraint(c.id, { bound: Number(e.target.value) })}
                  />
                </label>
                <button
                  type="button"
                  className="lp-remove"
                  aria-label={`Remove constraint ${i + 1}`}
                  onClick={() =>
                    update({ constraints: problem.constraints.filter((item) => item.id !== c.id) })
                  }
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
          <fieldset className="lp-bounds">
            <legend>Variable bounds</legend>
            <div>
              <label>
                x minimum
                <input
                  type="number"
                  step="any"
                  value={problem.bounds.xMin}
                  onChange={(e) => update({ bounds: { ...problem.bounds, xMin: Number(e.target.value) } })}
                />
              </label>
              <label>
                x maximum
                <input
                  type="number"
                  step="any"
                  value={problem.bounds.xMax}
                  onChange={(e) => update({ bounds: { ...problem.bounds, xMax: Number(e.target.value) } })}
                />
              </label>
              <label>
                y minimum
                <input
                  type="number"
                  step="any"
                  value={problem.bounds.yMin}
                  onChange={(e) => update({ bounds: { ...problem.bounds, yMin: Number(e.target.value) } })}
                />
              </label>
              <label>
                y maximum
                <input
                  type="number"
                  step="any"
                  value={problem.bounds.yMax}
                  onChange={(e) => update({ bounds: { ...problem.bounds, yMax: Number(e.target.value) } })}
                />
              </label>
            </div>
          </fieldset>
          <button type="button" className="lp-solve" onClick={solve}>
            Solve linear program
          </button>
          {error && (
            <p className="lp-error" role="alert">
              {error}
            </p>
          )}
          <p className="lp-note">
            The x and y bounds are part of the model and keep the feasible region finite. Up to 30 linear
            constraints are supported.
          </p>
        </aside>
        <div className="lp-results">
          <section className="lp-panel lp-chart">
            <div className="lp-panel-title">
              <div>
                <h2>Feasible region</h2>
                <p>Shaded area satisfies every constraint.</p>
              </div>
              <span role="status">
                <i /> {preview ? 'Feasible' : 'No feasible region'}
              </span>
            </div>
            <RegionPlot problem={problem} result={preview} showSolution={!!result} />
            <p className="lp-chart-note">
              Boundary lines show each constraint. Solve to mark the best feasible vertex.
            </p>
          </section>
          <section className="lp-panel lp-solution-panel" aria-live="polite">
            <h2>Solution</h2>
            {result ? (
              <>
                <div className="lp-solution-grid">
                  <div>
                    <span>Best value · z</span>
                    <strong>{format(result.value)}</strong>
                  </div>
                  <div>
                    <span>At x</span>
                    <strong>{format(result.point.x)}</strong>
                  </div>
                  <div>
                    <span>At y</span>
                    <strong>{format(result.point.y)}</strong>
                  </div>
                  <div>
                    <span>Feasible vertices</span>
                    <strong>{result.vertices.length}</strong>
                  </div>
                </div>
                <p className="lp-active">
                  Active at this point:{' '}
                  {result.activeConstraints.length ? result.activeConstraints.join(', ') : 'none'}
                </p>
              </>
            ) : (
              <p className="lp-empty">Solve the model to see its best feasible point and objective value.</p>
            )}
          </section>
        </div>
      </div>
    </section>
  )
}

export function LinearProgrammingWorkspace() {
  const [mode, setMode] = useState<'linear' | 'transport'>('linear')
  return (
    <div className="linear-workspace-shell">
      <nav className="linear-workspace-tabs" aria-label="Optimization problem type">
        <button
          type="button"
          aria-current={mode === 'linear' ? 'page' : undefined}
          className={mode === 'linear' ? 'selected' : ''}
          onClick={() => setMode('linear')}
        >
          Two-variable LP
        </button>
        <button
          type="button"
          aria-current={mode === 'transport' ? 'page' : undefined}
          className={mode === 'transport' ? 'selected' : ''}
          onClick={() => setMode('transport')}
        >
          Transportation
        </button>
      </nav>
      {mode === 'linear' ? <TwoVariableWorkspace /> : <TransportationWorkspace />}
    </div>
  )
}
