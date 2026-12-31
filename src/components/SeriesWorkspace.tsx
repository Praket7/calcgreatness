import { FormattedInput } from './FormattedInput'
import { useMemo, useState } from 'react'
import { expandTaylor } from '../lib/series'

const numberText = (value: number) =>
  Number.isFinite(value) ? Number(value.toPrecision(8)).toString() : 'undefined'
const readNumber = (value: string) => (value.trim() === '' ? NaN : Number(value))

export function SeriesWorkspace() {
  const [expression, setExpression] = useState('sin(x)')
  const [centerText, setCenterText] = useState('0')
  const [orderText, setOrderText] = useState('6')
  const [pointText, setPointText] = useState('0.5')
  const [error, setError] = useState('')
  const result = useMemo(() => {
    try {
      const value = expandTaylor(
        expression,
        readNumber(centerText),
        readNumber(orderText),
        readNumber(pointText),
      )
      return { value, error: '' }
    } catch (cause) {
      return {
        value: null,
        error: cause instanceof Error ? cause.message : 'Could not expand this function.',
      }
    }
  }, [expression, centerText, orderText, pointText])
  const supported =
    'Single-variable x expressions: arithmetic, powers, pi, e, sin, cos, tan, exp, log, sqrt, sinh, cosh, and tanh. Coefficients are numeric approximations; trig uses radians.'

  return (
    <section className="series-workspace" aria-labelledby="series-title">
      <header className="series-heading">
        <div>
          <h1 id="series-title">Taylor series</h1>
          <p>Build a finite expansion and compare its values at one point.</p>
        </div>
      </header>
      <div className="series-layout">
        <form
          className="series-controls"
          aria-label="Taylor series settings"
          onSubmit={(event) => event.preventDefault()}
          aria-describedby="series-supported"
        >
          <label>
            Function f(x)
            <FormattedInput
              value={expression}
              onChange={(event) => setExpression(event.target.value)}
              spellCheck={false}
              aria-label="Function f of x"
            />
          </label>
          <div className="series-fields">
            <label>
              Center a
              <input
                type="number"
                step="any"
                value={centerText}
                onChange={(event) => setCenterText(event.target.value)}
              />
            </label>
            <label>
              Order n
              <input
                type="number"
                min="0"
                max="12"
                step="1"
                value={orderText}
                onChange={(event) => setOrderText(event.target.value)}
              />
            </label>
            <label>
              Compare at x
              <input
                type="number"
                step="any"
                value={pointText}
                onChange={(event) => setPointText(event.target.value)}
              />
            </label>
          </div>
          <p id="series-supported" className="series-help">
            {supported} Orders 0–12.
          </p>
          {error && (
            <p className="series-error" role="alert">
              {error}
            </p>
          )}
          {result.value && (
            <div className="series-expansion" aria-live="polite">
              <span>Expansion through order {result.value.order}</span>
              <code aria-label={`Taylor polynomial: ${result.value.polynomial}`}>
                {result.value.polynomial}
              </code>
            </div>
          )}
        </form>
        {result.value && (
          <section className="series-results" aria-labelledby="series-comparison-title">
            <div className="series-result-heading">
              <div>
                <h2 id="series-comparison-title">Value comparison</h2>
                <p>
                  At x = {numberText(result.value.comparisonPoint)}, f(x) ={' '}
                  {numberText(result.value.originalValue)}
                </p>
              </div>
            </div>
            <div
              className="series-table-wrap"
              tabIndex={0}
              aria-label="Scrollable Taylor approximation comparison"
            >
              <table>
                <caption className="sr-only">
                  Taylor approximations and absolute errors at x = {numberText(result.value.comparisonPoint)}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Order</th>
                    <th scope="col">Approximation</th>
                    <th scope="col">Absolute error</th>
                  </tr>
                </thead>
                <tbody>
                  {result.value.comparisons.map((row) => (
                    <tr key={row.order}>
                      <th scope="row">{row.order}</th>
                      <td>{numberText(row.approximation)}</td>
                      <td>{numberText(row.absoluteError)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="series-caveat">{result.value.caveat}</p>
          </section>
        )}
      </div>
    </section>
  )
}
