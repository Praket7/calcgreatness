import { useMemo, useState } from 'react'
import { analyzeSimplicialComplex } from '../lib/topology'

const examples = [
  { name: 'Circle', description: 'Three edges, no filled face', input: 'A B\nB C\nA C' },
  { name: 'Filled triangle', description: 'One 2-simplex with its faces', input: 'A B C' },
  { name: 'Two components', description: 'Two disjoint edges', input: 'A B\nC D' },
  {
    name: 'Tetrahedron surface',
    description: 'Four triangular faces enclosing a void',
    input: 'A B C\nA B D\nA C D\nB C D',
  },
]

function Matrix({
  dimension,
  rows,
  columns,
  values,
}: {
  dimension: number
  rows: string[]
  columns: string[]
  values: number[][]
}) {
  return (
    <div
      className="topology-matrix-scroll"
      role="region"
      aria-label={`Boundary matrix from dimension ${dimension} to ${dimension - 1}`}
      tabIndex={0}
    >
      {columns.length ? (
        <table className="topology-matrix">
          <caption>
            ∂{dimension}: C{dimension} → C{dimension - 1}
          </caption>
          <thead>
            <tr>
              <th scope="col">Face ↓ / simplex →</th>
              {columns.map((column) => (
                <th scope="col" key={column}>
                  {column || '∅'}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={row}>
                <th scope="row">{row}</th>
                {columns.map((column, columnIndex) => (
                  <td key={`${row}-${column}`}>{values[rowIndex][columnIndex]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="topology-empty-matrix">
          No {dimension}-simplices, so this boundary map has no columns.
        </p>
      )}
    </div>
  )
}

export function TopologyExplorer() {
  const [input, setInput] = useState(examples[0].input)
  const [selected, setSelected] = useState(examples[0].name)
  const result = useMemo(() => {
    try {
      return { value: analyzeSimplicialComplex(input), error: '' }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'Could not analyze this complex.',
      }
    }
  }, [input])
  const choose = (name: string, value: string) => {
    setSelected(name)
    setInput(value)
  }
  return (
    <section className="topology-workspace" aria-labelledby="topology-title">
      <header className="topology-heading">
        <div>
          <h1 id="topology-title">Simplicial topology</h1>
          <p>Build a small complex and inspect its boundary maps and homology.</p>
        </div>
        <span className="topology-field-badge">Homology over F₂</span>
      </header>
      <div className="topology-layout">
        <aside className="topology-input-panel" aria-label="Complex definition">
          <label className="topology-label" htmlFor="topology-input">
            Maximal simplices
          </label>
          <p className="topology-help" id="topology-help">
            Enter one simplex per line. Separate vertex labels with spaces or commas. Faces are added
            automatically.
          </p>
          <textarea
            id="topology-input"
            aria-describedby={result.error ? 'topology-help topology-error' : 'topology-help'}
            value={input}
            spellCheck={false}
            onChange={(event) => {
              setSelected('')
              setInput(event.target.value)
            }}
          />
          <div className="topology-examples">
            <h2>Examples</h2>
            {examples.map((example) => (
              <button
                key={example.name}
                type="button"
                className={selected === example.name ? 'topology-example selected' : 'topology-example'}
                aria-pressed={selected === example.name}
                onClick={() => choose(example.name, example.input)}
              >
                <span>{example.name}</span>
                <small>{example.description}</small>
              </button>
            ))}
          </div>
          <p className="topology-limit">
            <strong>Input limits:</strong> up to 10 vertices, 40 maximal simplices, and dimension 3.
          </p>
        </aside>
        <div className="topology-results">
          {result.error ? (
            <div className="topology-error" id="topology-error" role="alert">
              {result.error}
            </div>
          ) : (
            result.value && (
              <>
                <section className="topology-summary" aria-label="Topology summary" aria-live="polite">
                  <div>
                    <span>Euler characteristic</span>
                    <strong>{result.value.eulerCharacteristic}</strong>
                  </div>
                  <div>
                    <span>Betti numbers</span>
                    <strong>
                      {result.value.bettiNumbers
                        .map((number, dimension) => `b${dimension} = ${number}`)
                        .join(' · ')}
                    </strong>
                  </div>
                  <div>
                    <span>Complex size</span>
                    <strong>
                      {result.value.vertexCount} vertices · dimension {result.value.dimension}
                    </strong>
                  </div>
                </section>
                <section className="topology-counts" aria-label="Simplex counts by dimension">
                  <h2>Chain groups</h2>
                  <dl>
                    {result.value.simplices.map((simplices, dimension) => (
                      <div key={dimension}>
                        <dt>C{dimension}</dt>
                        <dd>
                          {simplices.length} {dimension === 0 ? 'vertices' : `${dimension}-simplices`}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
                <section className="topology-boundaries" aria-label="Boundary matrices">
                  <h2>Boundary matrices</h2>
                  {result.value.boundaries.length ? (
                    result.value.boundaries.map((boundary) => (
                      <article className="topology-boundary" key={boundary.dimension}>
                        <header>
                          <h3>∂{boundary.dimension}</h3>
                          <span>
                            {boundary.rows.length} × {boundary.columns.length} · rank {boundary.rank}
                          </span>
                        </header>
                        <Matrix
                          dimension={boundary.dimension}
                          rows={boundary.rows.map((simplex) => simplex.join(' '))}
                          columns={boundary.columns.map((simplex) => simplex.join(' '))}
                          values={boundary.values}
                        />
                      </article>
                    ))
                  ) : (
                    <p className="topology-empty-matrix">A 0-dimensional complex has no boundary maps.</p>
                  )}
                </section>
                <p className="topology-limit topology-results-limit">
                  <strong>Method:</strong> simplices are oriented by sorted labels. The displayed boundary
                  entries and ranks are computed modulo 2; signs therefore disappear. Betti numbers are
                  dimensions of homology over F₂. This finite simplicial model does not infer geometric
                  embeddings or compute persistent homology.
                </p>
              </>
            )
          )}
        </div>
      </div>
    </section>
  )
}
