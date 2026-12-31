import { useState } from 'react'
import { Plus, Sigma, Trash2 } from 'lucide-react'
import { computeGroebner, type MonomialOrder } from '../lib/groebner'

const initial = ['x-y', 'y^2-1']
export function GroebnerWorkspace() {
  const [equations, setEquations] = useState(initial),
    [queries, setQueries] = useState(['x^2-1']),
    [order, setOrder] = useState<MonomialOrder>('lex'),
    [eliminate, setEliminate] = useState('x'),
    [result, setResult] = useState<ReturnType<typeof computeGroebner> | null>(null),
    [error, setError] = useState('')
  const updateEquation = (index: number, value: string) => {
    setEquations((items) => items.map((item, i) => (i === index ? value : item)))
    setResult(null)
  }
  const updateQuery = (index: number, value: string) => {
    setQueries((items) => items.map((item, i) => (i === index ? value : item)))
    setResult(null)
  }
  const run = () => {
    try {
      setResult(computeGroebner(equations, order, eliminate || null, queries.filter(Boolean)))
      setError('')
    } catch (e) {
      setResult(null)
      setError(e instanceof Error ? e.message : 'Could not compute this basis.')
    }
  }
  return (
    <section className="gb-workspace" aria-label="Polynomial ideal workspace">
      <header className="gb-heading">
        <div>
          <h1>Polynomial ideals</h1>
          <p>Compute a Gröbner basis, test membership, and eliminate a variable.</p>
        </div>
        <label className="gb-order">
          Monomial order
          <select
            value={order}
            onChange={(e) => {
              setOrder(e.target.value as MonomialOrder)
              setResult(null)
            }}
          >
            <option value="lex">Lexicographic (lex)</option>
            <option value="grlex">Graded lexicographic (grlex)</option>
            <option value="grevlex">Graded reverse lex (grevlex)</option>
          </select>
        </label>
      </header>
      <div className="gb-layout">
        <aside className="gb-controls">
          <section className="gb-group" aria-labelledby="gb-generators">
            <div className="gb-group-title">
              <h2 id="gb-generators">Generators</h2>
              <button
                type="button"
                disabled={equations.length >= 8}
                onClick={() => {
                  setEquations((items) => [...items, ''])
                  setResult(null)
                }}
              >
                <Plus size={15} /> Add
              </button>
            </div>
            <p className="gb-hint">Each equation contributes its left side minus right side to the ideal.</p>
            {equations.map((value, i) => (
              <div className="gb-input-row" key={i}>
                <label>
                  <span className="sr-only">Generator {i + 1}</span>
                  <input
                    value={value}
                    onChange={(e) => updateEquation(i, e.target.value)}
                    placeholder="x^2-y"
                    spellCheck={false}
                  />
                </label>
                <button
                  type="button"
                  aria-label={`Remove generator ${i + 1}`}
                  disabled={equations.length === 1}
                  onClick={() => {
                    setEquations((items) => items.filter((_, j) => j !== i))
                    setResult(null)
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </section>
          <section className="gb-group" aria-labelledby="gb-eliminate">
            <h2 id="gb-eliminate">Elimination</h2>
            <label className="gb-field">
              Remove variable from the ideal
              <select
                value={eliminate}
                onChange={(e) => {
                  setEliminate(e.target.value)
                  setResult(null)
                }}
              >
                <option value="">Off</option>
                {['x', 'y', 'z'].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <p className="gb-hint">
              Uses a lexicographic order with the selected variable first, as required by the elimination
              theorem.
            </p>
          </section>
          <section className="gb-group" aria-labelledby="gb-membership">
            <div className="gb-group-title">
              <h2 id="gb-membership">Membership checks</h2>
              <button
                type="button"
                disabled={queries.length >= 5}
                onClick={() => {
                  setQueries((items) => [...items, ''])
                  setResult(null)
                }}
              >
                <Plus size={15} /> Add
              </button>
            </div>
            <p className="gb-hint">A zero remainder means the polynomial belongs to the generated ideal.</p>
            {queries.map((value, i) => (
              <div className="gb-input-row" key={i}>
                <label>
                  <span className="sr-only">Membership query {i + 1}</span>
                  <input
                    value={value}
                    onChange={(e) => updateQuery(i, e.target.value)}
                    placeholder="x^2-1"
                    spellCheck={false}
                  />
                </label>
                <button
                  type="button"
                  aria-label={`Remove membership query ${i + 1}`}
                  disabled={queries.length === 1}
                  onClick={() => {
                    setQueries((items) => items.filter((_, j) => j !== i))
                    setResult(null)
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </section>
          <button type="button" className="gb-run" onClick={run}>
            <Sigma size={17} /> Compute basis
          </button>
          {error && (
            <p className="gb-error" role="alert">
              {error}
            </p>
          )}
          <p className="gb-limit">
            Use x, y, z, integer powers, parentheses, +, −, *, and division by rational constants. Supports up
            to 8 generators with exact rational arithmetic; computation is capped for responsiveness.
          </p>
        </aside>
        <div className="gb-results" aria-live="polite">
          <section className="gb-panel">
            <div className="gb-panel-title">
              <h2>Reduced Gröbner basis</h2>
              <span>{result ? result.basis.length + ' polynomials' : 'Ready to compute'}</span>
            </div>
            {result ? (
              <ol className="gb-polynomials">
                {result.basis.map((p, i) => (
                  <li key={i}>
                    <code>{p}</code>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="gb-empty">Enter a small polynomial system and compute its basis.</p>
            )}
          </section>
          {eliminate && (
            <section className="gb-panel">
              <div className="gb-panel-title">
                <h2>Elimination ideal</h2>
                <span>without {eliminate}</span>
              </div>
              {result ? (
                <>
                  {result.elimination.length ? (
                    <ol className="gb-polynomials">
                      {result.elimination.map((p, i) => (
                        <li key={i}>
                          <code>{p}</code>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="gb-empty">The elimination ideal is {`(0)`} for this system.</p>
                  )}
                </>
              ) : (
                <p className="gb-empty">
                  Computed with lex order and {eliminate} as the highest-priority variable.
                </p>
              )}
            </section>
          )}
          <section className="gb-panel">
            <div className="gb-panel-title">
              <h2>Membership results</h2>
            </div>
            {result ? (
              <ul className="gb-membership-list">
                {result.reductions.map((r, i) => (
                  <li key={i}>
                    <code>{r.polynomial}</code>
                    <span className={r.member ? 'gb-member' : 'gb-nonmember'}>
                      {r.member ? 'In ideal' : 'Not in ideal'}
                    </span>
                    <small>
                      Remainder: <code>{r.remainder}</code>
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="gb-empty">
                Membership is decided by reducing each query against the computed basis.
              </p>
            )}
          </section>
          <p className="gb-method">
            Buchberger’s algorithm over ℚ. The listed basis is reduced and monic for the selected order.
          </p>
        </div>
      </div>
    </section>
  )
}
