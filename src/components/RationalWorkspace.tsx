import { FormattedInput } from './FormattedInput'
import { useState } from 'react'
import {
  continuedFraction,
  formatRational,
  operateRationals,
  parseRational,
  toFloatingPoint,
  type Rational,
  type RationalOperation,
} from '../lib/rational'

const OPERATIONS: { value: RationalOperation; label: string; symbol: string }[] = [
  { value: 'add', label: 'Add', symbol: '+' },
  { value: 'subtract', label: 'Subtract', symbol: '−' },
  { value: 'multiply', label: 'Multiply', symbol: '×' },
  { value: 'divide', label: 'Divide', symbol: '÷' },
]

export function RationalWorkspace() {
  const [leftInput, setLeftInput] = useState('5/6')
  const [rightInput, setRightInput] = useState('7/10')
  const [operation, setOperation] = useState<RationalOperation>('add')
  const [result, setResult] = useState<Rational>(() =>
    operateRationals(parseRational('5/6'), parseRational('7/10'), 'add'),
  )
  const [error, setError] = useState('')
  const [showFloat, setShowFloat] = useState(false)
  const continued = continuedFraction(result)
  const converted = showFloat ? toFloatingPoint(result) : null

  function calculate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      const next = operateRationals(parseRational(leftInput), parseRational(rightInput), operation)
      setResult(next)
      setError('')
      setShowFloat(false)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not calculate this rational number.')
    }
  }

  return (
    <section className="rational-workspace" aria-labelledby="rational-heading">
      <header className="rational-heading">
        <div>
          <h1 id="rational-heading">Rational arithmetic</h1>
          <p>
            Keep every operation exact, then inspect its continued fraction or convert it to a floating-point
            value.
          </p>
        </div>
      </header>
      <div className="rational-layout">
        <form className="rational-controls" onSubmit={calculate}>
          <h2>Calculate</h2>
          <label className="rational-field">
            First value
            <FormattedInput
              value={leftInput}
              onChange={(event) => {
                setLeftInput(event.target.value)
                setError('')
              }}
              inputMode="text"
              autoComplete="off"
              aria-describedby="rational-input-help"
            />
          </label>
          <label className="rational-field">
            Operation
            <select
              value={operation}
              onChange={(event) => setOperation(event.target.value as RationalOperation)}
            >
              {OPERATIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label} ({item.symbol})
                </option>
              ))}
            </select>
          </label>
          <label className="rational-field">
            Second value
            <FormattedInput
              value={rightInput}
              onChange={(event) => {
                setRightInput(event.target.value)
                setError('')
              }}
              inputMode="text"
              autoComplete="off"
            />
          </label>
          <p className="rational-help" id="rational-input-help">
            Enter an integer, decimal, or fraction. Decimals and scientific notation are treated as exact
            decimal values.
          </p>
          <button className="rational-run" type="submit">
            Calculate exactly
          </button>
          {error && (
            <p className="rational-error" role="alert">
              {error}
            </p>
          )}
        </form>

        <div className="rational-results" aria-live="polite">
          <section className="rational-exact">
            <div className="rational-result-label">Exact result</div>
            <output
              className="rational-value"
              aria-live="polite"
              aria-label={`Exact result: ${formatRational(result)}`}
            >
              {formatRational(result)}
            </output>
            <p>Reduced to lowest terms with a positive denominator.</p>
            <button
              className="rational-convert"
              type="button"
              onClick={() => setShowFloat((value) => !value)}
              aria-expanded={showFloat}
            >
              {showFloat ? 'Hide floating-point conversion' : 'Convert to floating point'}
            </button>
            {converted && (
              <div className="rational-float" role="status">
                <span>JavaScript Number</span>
                <output aria-label={`Floating-point approximation: ${String(converted.value)}`}>
                  {String(converted.value)}
                </output>
                <small>
                  {converted.exactRoundTrip
                    ? 'This rational is represented exactly in binary64.'
                    : Number.isFinite(converted.value)
                      ? 'Rounded to the nearest binary64 value, with ties to even.'
                      : converted.value === 0
                        ? 'Underflowed to zero in binary64.'
                        : 'Overflowed the finite binary64 range.'}{' '}
                  JavaScript Number uses IEEE 754 binary64.
                </small>
              </div>
            )}
          </section>

          <section className="rational-continued" aria-labelledby="continued-heading">
            <div className="rational-section-heading">
              <div>
                <h2 id="continued-heading">Continued fraction</h2>
                <p>Canonical form with floor-based coefficients for negative values.</p>
              </div>
            </div>
            <output
              className="rational-cf"
              aria-label={`Continued fraction coefficients: ${continued.coefficients.join(', ')}`}
            >
              [{continued.coefficients[0]?.toString() ?? '0'}
              {continued.coefficients.length > 1 && `; ${continued.coefficients.slice(1).join(', ')}`}
              {continued.truncated && ', …'}]
            </output>
            <div className="rational-table-wrap">
              <table>
                <caption>Convergents from the continued fraction</caption>
                <thead>
                  <tr>
                    <th scope="col">Term</th>
                    <th scope="col">Coefficient</th>
                    <th scope="col">Convergent</th>
                  </tr>
                </thead>
                <tbody>
                  {continued.coefficients.map((coefficient, index) => {
                    const convergent = continued.convergents[index]
                    return (
                      <tr key={index}>
                        <th scope="row">{index + 1}</th>
                        <td>{coefficient.toString()}</td>
                        <td>
                          {convergent.denominator === 1n
                            ? convergent.numerator.toString()
                            : `${convergent.numerator}/${convergent.denominator}`}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {continued.truncated && (
              <p className="rational-limit">
                Showing the first 64 coefficients. The exact result above is not truncated.
              </p>
            )}
          </section>
        </div>
      </div>
      <p className="rational-limit rational-footnote">
        Inputs are limited to 256 digits per integer and decimal exponents from −256 to 256. Arithmetic uses
        exact integers; floating-point conversion may overflow or underflow for extreme values.
      </p>
    </section>
  )
}
