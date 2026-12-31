import { FormattedInput } from './FormattedInput'
import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  parseConstraint,
  sampleFeasibleRegion,
  solveUnivariate,
  type Constraint,
  type Relation,
} from '../lib/constraintExplorer'

const examples = {
  circle: { constraints: ['x^2 + y^2 <= 9', 'x >= -2', 'y >= 0'] },
  lens: { constraints: ['(x - 1)^2 + y^2 <= 4', '(x + 1)^2 + y^2 <= 4'] },
}
const format = (n: number) => Number(n.toPrecision(5)).toString()
const compare = (c: Constraint) => `${c.expression} ${c.relation} ${format(c.bound)}`
const colors = ['#4f46c5', '#138a72', '#d48328', '#ae5075', '#4979bd', '#6d7f3e']

export function ConstraintExplorer() {
  const [rows, setRows] = useState<Constraint[]>([
    { id: 'c1', expression: 'x^2 + y^2', relation: '<=', bound: 9 },
    { id: 'c2', expression: 'x', relation: '>=', bound: -2 },
    { id: 'c3', expression: 'y', relation: '>=', bound: 0 },
  ])
  const [draft, setDraft] = useState('x^2 + y^2 <= 9')
  const [error, setError] = useState('')
  const [bounds, setBounds] = useState({ xMin: -4, xMax: 4, yMin: -4, yMax: 4 })
  const [intervalText, setIntervalText] = useState('x^2 - 2 <= 0')
  const [intervalRange, setIntervalRange] = useState({ min: -5, max: 5 })
  const [intervalError, setIntervalError] = useState('')
  const [intervalResult, setIntervalResult] = useState(() =>
    solveUnivariate([parseConstraint('x^2 - 2 <= 0')], -5, 5),
  )
  const sampled = useMemo(() => {
    try {
      return { data: sampleFeasibleRegion(rows, bounds, 180, 140), error: '' }
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Could not sample this region.' }
    }
  }, [rows, bounds])
  const add = () => {
    try {
      const c = parseConstraint(draft, crypto.randomUUID())
      setRows((old) => [...old, c])
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check this comparison.')
    }
  }
  const update = (id: string, patch: Partial<Constraint>) =>
    setRows((old) => old.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  const solve = () => {
    try {
      const c = parseConstraint(intervalText, `i-${Date.now()}`)
      const next = [c, ...intervalConstraints.slice(1)]
      const r = solveUnivariate(next, intervalRange.min, intervalRange.max)
      setIntervalConstraints(next)
      setIntervalResult(r)
      setIntervalError('')
    } catch (e) {
      setIntervalError(e instanceof Error ? e.message : 'Could not solve this inequality.')
    }
  }
  const addInterval = () => {
    try {
      const c = parseConstraint(intervalText, crypto.randomUUID())
      const next = [...intervalConstraints, c]
      const result = solveUnivariate(next, intervalRange.min, intervalRange.max)
      setIntervalConstraints(next)
      setIntervalResult(result)
      setIntervalError('')
    } catch (e) {
      setIntervalError(e instanceof Error ? e.message : 'Could not solve this inequality.')
    }
  }
  const [intervalConstraints, setIntervalConstraints] = useState<Constraint[]>([
    parseConstraint('x^2 - 2 <= 0', 'i1'),
  ])
  const raster = useMemo(() => {
    if (!sampled.data) return ''
    const canvas = document.createElement('canvas')
    canvas.width = sampled.data.width
    canvas.height = sampled.data.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    const image = ctx.createImageData(canvas.width, canvas.height)
    for (let i = 0; i < sampled.data.cells.length; i++)
      if (sampled.data.cells[i]) {
        image.data[4 * i] = 79
        image.data[4 * i + 1] = 70
        image.data[4 * i + 2] = 197
        image.data[4 * i + 3] = 100
      }
    ctx.putImageData(image, 0, 0)
    return canvas.toDataURL()
  }, [sampled.data])
  return (
    <section className="cx-workspace" aria-label="Constraint explorer">
      <header className="cx-heading">
        <div>
          <p className="cx-kicker">POLYNOMIAL CONSTRAINTS</p>
          <h1>Constraint explorer</h1>
          <p>Explore feasible regions and solve supported one variable inequalities.</p>
        </div>
        <label className="cx-example">
          Load example
          <select
            value=""
            aria-label="Load a region example"
            onChange={(e) => {
              const name = e.target.value as keyof typeof examples
              if (name)
                setRows(examples[name].constraints.map((s, i) => ({ ...parseConstraint(s, `example-${i}`) })))
            }}
          >
            <option value="">Choose a region</option>
            <option value="circle">Half disk</option>
            <option value="lens">Lens</option>
          </select>
        </label>
      </header>
      <div className="cx-layout">
        <aside className="cx-controls">
          <div className="cx-section-title">
            <h2>Region conditions</h2>
            <span>{rows.length}/12</span>
          </div>
          <ul className="cx-rows">
            {rows.map((row, i) => (
              <li key={row.id} className="cx-row">
                <span
                  className="cx-swatch"
                  style={{ background: colors[i % colors.length] }}
                  aria-hidden="true"
                />
                <label className="sr-only" htmlFor={`cx-expression-${row.id}`}>
                  Constraint {i + 1} polynomial
                </label>
                <FormattedInput
                  id={`cx-expression-${row.id}`}
                  value={row.expression}
                  onChange={(e) => update(row.id, { expression: e.target.value })}
                  aria-describedby={`cx-row-help-${row.id}`}
                />
                <label className="sr-only" htmlFor={`cx-relation-${row.id}`}>
                  Constraint {i + 1} relation
                </label>
                <select
                  id={`cx-relation-${row.id}`}
                  value={row.relation}
                  onChange={(e) => update(row.id, { relation: e.target.value as Relation })}
                >
                  <option value="<">&lt;</option>
                  <option value="<=">≤</option>
                  <option value=">">&gt;</option>
                  <option value=">=">≥</option>
                  <option value="=">=</option>
                </select>
                <label className="sr-only" htmlFor={`cx-bound-${row.id}`}>
                  Constraint {i + 1} bound
                </label>
                <input
                  className="cx-bound"
                  id={`cx-bound-${row.id}`}
                  type="number"
                  step="any"
                  value={row.bound}
                  onChange={(e) => update(row.id, { bound: Number(e.target.value) })}
                />
                <button
                  type="button"
                  className="cx-remove"
                  aria-label={`Remove constraint ${i + 1}`}
                  onClick={() => setRows((old) => old.filter((c) => c.id !== row.id))}
                >
                  <Trash2 size={16} />
                </button>
                <span className="sr-only" id={`cx-row-help-${row.id}`}>
                  Polynomial in x and y compared with a finite number.
                </span>
              </li>
            ))}
          </ul>
          <div className="cx-add">
            <label className="sr-only" htmlFor="cx-new">
              Add polynomial comparison
            </label>
            <input
              id="cx-new"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  add()
                }
              }}
              placeholder="x^2 + y^2 <= 9"
            />
            <button type="button" disabled={rows.length >= 12} onClick={add}>
              <Plus size={16} /> Add
            </button>
          </div>
          {error && (
            <p className="cx-error" role="alert">
              {error}
            </p>
          )}
          <p className="cx-hint">
            Use x, y, numbers, +, −, *, ^ and parentheses. Powers are whole numbers up to 6; comparisons can
            use &lt;, ≤, &gt;, ≥ or =.
          </p>
          <fieldset className="cx-bounds">
            <legend>Plot window</legend>
            <label>
              x min
              <input
                type="number"
                value={bounds.xMin}
                step="any"
                onChange={(e) => setBounds((b) => ({ ...b, xMin: Number(e.target.value) }))}
              />
            </label>
            <label>
              x max
              <input
                type="number"
                value={bounds.xMax}
                step="any"
                onChange={(e) => setBounds((b) => ({ ...b, xMax: Number(e.target.value) }))}
              />
            </label>
            <label>
              y min
              <input
                type="number"
                value={bounds.yMin}
                step="any"
                onChange={(e) => setBounds((b) => ({ ...b, yMin: Number(e.target.value) }))}
              />
            </label>
            <label>
              y max
              <input
                type="number"
                value={bounds.yMax}
                step="any"
                onChange={(e) => setBounds((b) => ({ ...b, yMax: Number(e.target.value) }))}
              />
            </label>
          </fieldset>
          <details className="cx-scope">
            <summary>Supported expressions</summary>
            <p>
              Polynomials only: explicit multiplication, constants and variables x/y. No division, functions,
              implicit multiplication or symbolic parameters. At most 12 conditions.
            </p>
          </details>
        </aside>
        <div className="cx-results">
          <section className="cx-panel">
            <div className="cx-panel-head">
              <div>
                <h2>Feasible region</h2>
                <p>Every condition must hold at a point.</p>
              </div>
              <span className="cx-sampled">
                <i /> Sampled estimate
              </span>
            </div>
            <div className="cx-plot-wrap">
              {sampled.data && (
                <svg
                  className="cx-plot"
                  viewBox="0 0 720 440"
                  role="img"
                  aria-label={`Sampled feasible region in x ${format(bounds.xMin)} to ${format(bounds.xMax)} and y ${format(bounds.yMin)} to ${format(bounds.yMax)}. ${sampled.data.inside} of ${sampled.data.width * sampled.data.height} grid points satisfy all conditions.`}
                >
                  <rect x="48" y="20" width="650" height="380" fill="#fff" />
                  <image href={raster} x="48" y="20" width="650" height="380" preserveAspectRatio="none" />
                  <defs>
                    <clipPath id="cx-clip">
                      <rect x="48" y="20" width="650" height="380" />
                    </clipPath>
                  </defs>
                  {Array.from({ length: 6 }, (_, i) => {
                    const x = 48 + i * 130,
                      y = 20 + i * 76
                    return (
                      <g key={i}>
                        <line x1={x} x2={x} y1="20" y2="400" className="cx-grid" />
                        <line x1="48" x2="698" y1={y} y2={y} className="cx-grid" />
                        <text x={x} y="420" textAnchor="middle" className="cx-tick">
                          {format(bounds.xMin + ((bounds.xMax - bounds.xMin) * i) / 5)}
                        </text>
                        <text x="39" y={y + 4} textAnchor="end" className="cx-tick">
                          {format(bounds.yMax - ((bounds.yMax - bounds.yMin) * i) / 5)}
                        </text>
                      </g>
                    )
                  })}
                  <line
                    x1="48"
                    x2="698"
                    y1={20 + (380 * bounds.yMax) / (bounds.yMax - bounds.yMin)}
                    y2={20 + (380 * bounds.yMax) / (bounds.yMax - bounds.yMin)}
                    className="cx-axis"
                  />
                  <line
                    x1={48 + (650 * -bounds.xMin) / (bounds.xMax - bounds.xMin)}
                    x2={48 + (650 * -bounds.xMin) / (bounds.xMax - bounds.xMin)}
                    y1="20"
                    y2="400"
                    className="cx-axis"
                  />
                  <text x="695" y="435" textAnchor="end" className="cx-axis-label">
                    x
                  </text>
                  <text x="12" y="28" className="cx-axis-label">
                    y
                  </text>
                </svg>
              )}
              {sampled.error && (
                <p className="cx-error" role="alert">
                  {sampled.error}
                </p>
              )}
            </div>
            <ul className="cx-legend">
              {rows.map((row, i) => (
                <li key={row.id}>
                  <i style={{ background: colors[i % colors.length] }} />
                  {compare(row)}
                </li>
              ))}
            </ul>
            <p className="cx-note">
              The shaded area comes from a finite grid sample ({sampled.data?.width} × {sampled.data?.height}
              ). Thin regions and boundaries may be missed; the plot is not a proof of feasibility or
              emptiness.
            </p>
          </section>
          <section className="cx-panel cx-interval">
            <div className="cx-panel-head">
              <div>
                <h2>One variable</h2>
                <p>Closed-form intervals for polynomials in x through degree 2.</p>
              </div>
              <span className="cx-exact">
                <i /> Closed-form roots
              </span>
            </div>
            <div className="cx-interval-form">
              <label className="sr-only" htmlFor="cx-interval">
                Inequality in x
              </label>
              <input
                id="cx-interval"
                value={intervalText}
                onChange={(e) => setIntervalText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') solve()
                }}
              />
              <button type="button" onClick={solve}>
                Solve
              </button>
              <button type="button" className="cx-add-interval" onClick={addInterval}>
                Add condition
              </button>
            </div>
            <div className="cx-range">
              <label>
                From
                <input
                  type="number"
                  step="any"
                  value={intervalRange.min}
                  onChange={(e) => setIntervalRange((r) => ({ ...r, min: Number(e.target.value) }))}
                />
              </label>
              <label>
                To
                <input
                  type="number"
                  step="any"
                  value={intervalRange.max}
                  onChange={(e) => setIntervalRange((r) => ({ ...r, max: Number(e.target.value) }))}
                />
              </label>
              <span>Solutions are restricted to this finite interval.</span>
            </div>
            {intervalError && (
              <p className="cx-error" role="alert">
                {intervalError}
              </p>
            )}
            <div className="cx-answer" aria-live="polite">
              <strong>Solution set</strong>
              <code>{intervalResult.intervals.join(' ∪ ')}</code>
              <p>
                {intervalResult.empty
                  ? 'No values in this interval satisfy every condition.'
                  : `Boundary roots: ${intervalResult.roots.length ? intervalResult.roots.join(', ') : 'none in range'}`}
              </p>
            </div>
            <ul className="cx-interval-conditions">
              {intervalConstraints.map((c, i) => (
                <li key={c.id}>
                  <span>{compare(c)}</span>
                  <button
                    type="button"
                    aria-label={`Remove interval condition ${i + 1}`}
                    onClick={() => {
                      const next = intervalConstraints.filter((row) => row.id !== c.id)
                      setIntervalConstraints(next)
                      try {
                        setIntervalResult(solveUnivariate(next, intervalRange.min, intervalRange.max))
                        setIntervalError('')
                      } catch (e) {
                        setIntervalError(e instanceof Error ? e.message : 'Could not solve.')
                      }
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
            <p className="cx-note">
              Quadratic roots are represented with radicals. Roots use closed-form formulas; floating-point
              coefficient and comparisons can affect nearly repeated or coincident roots. Plot sampling does
              not affect this result.
            </p>
          </section>
        </div>
      </div>
    </section>
  )
}
