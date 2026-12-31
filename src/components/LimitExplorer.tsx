import { FormattedInput, FormattedMath } from './FormattedInput'
import { useMemo, useState } from 'react'
import { exploreLimit } from '../lib/limits'

const examples = [
  { label: 'Removable', expression: '(x^2 - 1) / (x - 1)', point: '1' },
  { label: 'Pole', expression: '1 / (x - 2)', point: '2' },
  { label: 'Sine', expression: 'sin(x) / x', point: '0' },
  { label: 'Oscillating', expression: 'sin(1 / x)', point: '0' },
]

export function LimitExplorer() {
  const [expression, setExpression] = useState(examples[0].expression)
  const [pointText, setPointText] = useState(examples[0].point)
  const point = Number(pointText)
  const result = useMemo(() => {
    if (!pointText.trim() || !Number.isFinite(point))
      return { error: 'Enter a finite approach point.', value: null }
    try {
      return { error: '', value: exploreLimit(expression, point) }
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : 'Could not analyze this expression.',
        value: null,
      }
    }
  }, [expression, point, pointText])
  const value = result.value
  return (
    <section className="limit-explorer" aria-labelledby="limit-title">
      <header className="limit-heading">
        <div>
          <h1 id="limit-title">One-sided limits</h1>
        </div>
      </header>
      <div className="limit-layout">
        <form className="limit-controls" onSubmit={(event) => event.preventDefault()}>
          <label>
            Function f(x)
            <FormattedInput
              value={expression}
              onChange={(event) => setExpression(event.target.value)}
              spellCheck={false}
              autoComplete="off"
              aria-describedby="limit-expression-help"
            />
          </label>
          <span className="sr-only" id="limit-expression-help">
            Enter a function of x.
          </span>
          <label>
            Approach point x ={' '}
            <input
              inputMode="decimal"
              value={pointText}
              onChange={(event) => setPointText(event.target.value)}
              aria-label="Approach point x"
            />
          </label>
          <div className="limit-examples" aria-label="Example limits">
            {examples.map((example) => (
              <button
                key={example.label}
                type="button"
                onClick={() => {
                  setExpression(example.expression)
                  setPointText(example.point)
                }}
              >
                {example.label}
              </button>
            ))}
          </div>
          {result.error && (
            <p className="limit-error" role="alert">
              {result.error}
            </p>
          )}
        </form>
        <div className="limit-results" aria-live="polite" aria-atomic="true">
          {value ? (
            <>
              <div className="limit-result-heading">
                <div>
                  <h2>As x approaches {value.point}</h2>
                  <div className="limit-formula">
                    <FormattedMath value={`f(x) = ${value.expression}`} />
                  </div>
                </div>
                <span
                  className={
                    value.classification === 'Not determined' ? 'limit-status uncertain' : 'limit-status'
                  }
                >
                  {value.classification}
                </span>
              </div>
              <div className="limit-sides">
                <article>
                  <h3>
                    From the left <span aria-hidden="true">x → {value.point}⁻</span>
                  </h3>
                  <p className="limit-answer">{value.left.display}</p>
                  <small>
                    {value.left.kind === 'inconclusive'
                      ? 'Numerical check inconclusive'
                      : value.left.exact
                        ? 'Symbolic result'
                        : 'Numerical estimate'}
                  </small>
                </article>
                <article>
                  <h3>
                    From the right <span aria-hidden="true">x → {value.point}⁺</span>
                  </h3>
                  <p className="limit-answer">{value.right.display}</p>
                  <small>
                    {value.right.kind === 'inconclusive'
                      ? 'Numerical check inconclusive'
                      : value.right.exact
                        ? 'Symbolic result'
                        : 'Numerical estimate'}
                  </small>
                </article>
              </div>
              <section className="limit-reasoning" aria-labelledby="limit-reason-title">
                <details>
                  <summary id="limit-reason-title">Calculation details</summary>
                  <ol>
                    {value.reasoning.map((line, index) => (
                      <li key={index}>{line}</li>
                    ))}
                  </ol>
                </details>
              </section>
            </>
          ) : (
            <div className="limit-empty" role="status">
              <h2>Enter a function to inspect its limit</h2>
              <p>Results update as you edit the expression and approach point.</p>
            </div>
          )}
        </div>
      </div>
      <details className="limit-caveat">
        <summary>Accuracy notes</summary>
        <p>
          Supported rational functions use symbolic analysis. Other functions use numerical samples, which
          cannot prove a limit exists.
        </p>
      </details>
    </section>
  )
}
