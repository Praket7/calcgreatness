import { useMemo, useState } from 'react'
import { comparePrecision, type PrecisionConfig } from '../lib/precision'

const EXAMPLES: {
  name: string
  expression: string
  initialValue: string
  iterations: number
  note: string
}[] = [
  {
    name: 'Decimal accumulation',
    expression: 'x + 0.1',
    initialValue: '0',
    iterations: 100,
    note: 'Repeatedly add one tenth. Each binary64 rounding error can carry into the next step.',
  },
  {
    name: 'Catastrophic cancellation',
    expression: '(1e16 + 1) - 1e16',
    initialValue: '0',
    iterations: 1,
    note: 'The small addend is rounded away before subtraction in binary64.',
  },
  {
    name: 'Near-equal squares',
    expression: '(x + 1e-8)^2 - x^2',
    initialValue: '100000000',
    iterations: 1,
    note: 'Subtracting close, large values can erase significant digits in the result.',
  },
]

function readable(value: string): string {
  if (value.length <= 35) return value
  return `${value.slice(0, 31)}…`
}

export function PrecisionWorkspace() {
  const [expression, setExpression] = useState(EXAMPLES[0].expression)
  const [initialValue, setInitialValue] = useState(EXAMPLES[0].initialValue)
  const [iterations, setIterations] = useState(EXAMPLES[0].iterations)
  const [digits, setDigits] = useState(50)
  const [example, setExample] = useState(EXAMPLES[0].name)
  const [error, setError] = useState('')
  const config: PrecisionConfig = { expression, initialValue, iterations, digits }
  const [submitted, setSubmitted] = useState<PrecisionConfig>(config)
  const isCurrent =
    expression === submitted.expression &&
    initialValue === submitted.initialValue &&
    iterations === submitted.iterations &&
    digits === submitted.digits
  const result = useMemo(() => {
    try {
      return comparePrecision(submitted)
    } catch {
      return null
    }
  }, [submitted])

  function loadExample(name: string) {
    const selected = EXAMPLES.find((item) => item.name === name)!
    setExample(name)
    setExpression(selected.expression)
    setInitialValue(selected.initialValue)
    setIterations(selected.iterations)
    setError('')
  }

  function calculate() {
    try {
      comparePrecision(config)
      setSubmitted({ ...config })
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not compare these calculations.')
    }
  }

  const selectedExample = EXAMPLES.find((item) => item.name === example)
  return (
    <section className="precision-workspace" aria-labelledby="precision-heading">
      <header className="precision-heading">
        <div>
          <h1 id="precision-heading">Precision lab</h1>
          <p>Compare binary64 results with configurable decimal arithmetic.</p>
        </div>
      </header>
      <div className="precision-layout">
        <form
          className="precision-controls"
          onSubmit={(event) => {
            event.preventDefault()
            calculate()
          }}
        >
          <label className="precision-field">
            Example
            <select value={example} onChange={(event) => loadExample(event.target.value)}>
              {EXAMPLES.map((item) => (
                <option key={item.name}>{item.name}</option>
              ))}
              <option value="custom">Custom expression</option>
            </select>
          </label>
          <label className="precision-field">
            Expression using x
            <textarea
              value={expression}
              onChange={(event) => {
                setExpression(event.target.value)
                setExample('custom')
                setError('')
              }}
              rows={3}
              spellCheck={false}
              aria-describedby="precision-expression-help"
            />
          </label>
          <p className="precision-help" id="precision-expression-help">
            The expression is evaluated once per iteration. Use x for the previous result.
          </p>
          <div className="precision-input-pair">
            <label className="precision-field">
              Starting x
              <input
                value={initialValue}
                onChange={(event) => {
                  setInitialValue(event.target.value)
                  setError('')
                }}
                inputMode="decimal"
              />
            </label>
            <label className="precision-field">
              Iterations
              <input
                type="number"
                min="1"
                max="10000"
                step="1"
                value={iterations}
                onChange={(event) => {
                  setIterations(Number(event.target.value))
                  setError('')
                }}
              />
            </label>
          </div>
          <label className="precision-field">
            Decimal digits <output>{digits}</output>
            <input
              type="range"
              min="16"
              max="100"
              step="1"
              value={digits}
              onChange={(event) => {
                setDigits(Number(event.target.value))
                setError('')
              }}
              aria-label="Higher precision decimal digits"
            />
          </label>
          <button className="precision-run" type="submit">
            Compare calculations
          </button>
          {error && (
            <p className="precision-error" role="alert">
              {error}
            </p>
          )}
          {selectedExample && <p className="precision-example-note">{selectedExample.note}</p>}
        </form>
        <div className="precision-results">
          {result ? (
            <>
              <div className="precision-result-heading">
                <h2>Results</h2>
                <span>
                  {!isCurrent && 'Inputs changed · '}
                  {result.iterations.toLocaleString()} {result.iterations === 1 ? 'step' : 'steps'}
                </span>
              </div>
              <div className="precision-final-grid">
                <section>
                  <h3>JavaScript Number</h3>
                  <output aria-label={`JavaScript Number result: ${result.floating}`} title={result.floating}>
                    {readable(result.floating)}
                  </output>
                  <small>IEEE 754 binary64</small>
                </section>
                <section>
                  <h3>BigNumber</h3>
                  <output aria-label={`BigNumber result: ${result.precise}`} title={result.precise}>
                    {readable(result.precise)}
                  </output>
                  <small>{result.digits} decimal digits</small>
                </section>
              </div>
              <dl className="precision-error-summary">
                <div>
                  <dt>Absolute difference</dt>
                  <dd
                    aria-label={`Absolute difference: ${result.absoluteError}`}
                    title={result.absoluteError}
                  >
                    {readable(result.absoluteError)}
                  </dd>
                </div>
                <div>
                  <dt>Relative difference</dt>
                  <dd
                    aria-label={`Relative difference: ${result.relativeError}`}
                    title={result.relativeError}
                  >
                    {readable(result.relativeError)}
                  </dd>
                </div>
              </dl>
              <div className="precision-table-wrap">
                <table>
                  <caption>Difference as the expression is repeated</caption>
                  <thead>
                    <tr>
                      <th scope="col">Step</th>
                      <th scope="col">Number</th>
                      <th scope="col">BigNumber</th>
                      <th scope="col">Absolute difference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.checkpoints.map((row) => (
                      <tr key={row.iteration}>
                        <th scope="row">{row.iteration.toLocaleString()}</th>
                        <td aria-label={`JavaScript Number: ${row.floating}`} title={row.floating}>
                          {readable(row.floating)}
                        </td>
                        <td aria-label={`BigNumber: ${row.precise}`} title={row.precise}>
                          {readable(row.precise)}
                        </td>
                        <td
                          aria-label={`Absolute difference: ${row.absoluteError}`}
                          title={row.absoluteError}
                        >
                          {readable(row.absoluteError)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="precision-limit">
                <strong>Read this carefully.</strong> BigNumber parses decimal literals as decimal values,
                while Number uses binary64. This is an educational comparison, not a proof of the exact real
                result. The higher-precision path is limited to real scalar expressions supported by mathjs
                and {result.digits} decimal digits; it is not interval arithmetic or certified rounding
                analysis.
              </p>
            </>
          ) : (
            <p className="precision-error" role="alert">
              Check the expression and numeric inputs to see a comparison.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
