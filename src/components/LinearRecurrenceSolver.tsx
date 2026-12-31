import { useState } from 'react'
import { solveLinearRecurrence, type LinearRecurrenceResult } from '../lib/linearRecurrence'

function polynomialText(coefficients: string[], variable: (index: number) => string) {
  const terms = coefficients.flatMap((raw, index) => {
    if (raw === '0') return []
    const negative = raw.startsWith('-')
    const magnitude = negative ? raw.slice(1) : raw
    const symbol = variable(index)
    const coefficient = symbol && magnitude === '1' ? '' : magnitude
    return [{ sign: negative ? '-' : '+', text: `${coefficient}${symbol}` }]
  })
  if (!terms.length) return '0'
  return terms
    .map((term, index) => `${index === 0 ? (term.sign === '-' ? '-' : '') : ` ${term.sign} `}${term.text}`)
    .join('')
}

export function LinearRecurrenceSolver() {
  const [polynomial, setPolynomial] = useState('(x - 1)^2')
  const [initial, setInitial] = useState('0, 1')
  const [count, setCount] = useState('10')
  const [result, setResult] = useState<LinearRecurrenceResult | null>(null)
  const [error, setError] = useState('')
  const solve = () => {
    try {
      const solved = solveLinearRecurrence(
        polynomial,
        initial.split(',').map((value) => value.trim()),
        Number(count),
      )
      setResult(solved)
      setError('')
    } catch (cause) {
      setResult(null)
      setError(cause instanceof Error ? cause.message : 'Could not solve this recurrence.')
    }
  }
  return (
    <section className="linear-recurrence" aria-labelledby="linear-recurrence-title">
      <header>
        <div>
          <h2 id="linear-recurrence-title">Linear recurrence</h2>
          <p>Enter a factored characteristic polynomial and exact starting values.</p>
        </div>
      </header>
      <div className="linear-recurrence-form">
        <label>
          Characteristic polynomial
          <input
            value={polynomial}
            onChange={(event) => setPolynomial(event.target.value)}
            spellCheck={false}
            aria-describedby="linear-recurrence-help"
          />
        </label>
        <label>
          Initial values, x₀ through xₖ₋₁
          <input value={initial} onChange={(event) => setInitial(event.target.value)} spellCheck={false} />
        </label>
        <label>
          Terms to compute
          <input
            type="number"
            min="1"
            max="100"
            step="1"
            value={count}
            onChange={(event) => setCount(event.target.value)}
          />
        </label>
        <button type="button" className="primary-button" onClick={solve}>
          Solve recurrence
        </button>
      </div>
      <p id="linear-recurrence-help" className="linear-recurrence-help">
        Use factors like <code>(x - 1)^2 * (x + 2)</code>. Order is limited to 8; terms to 100. Roots and
        initial values must be rational. Values are exact fractions.
      </p>
      {error && (
        <p className="linear-recurrence-error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div className="linear-recurrence-output" aria-live="polite">
          <p>
            <strong>Roots:</strong>{' '}
            {result.roots
              .map(
                (root) =>
                  `${root.value}${root.multiplicity > 1 ? ` (multiplicity ${root.multiplicity})` : ''}`,
              )
              .join(', ')}
          </p>
          <p>
            <strong>Characteristic polynomial:</strong>{' '}
            <code>
              {polynomialText(result.characteristic, (index) => {
                const power = result.characteristic.length - index - 1
                return power === 0 ? '' : power === 1 ? 'x' : `x^${power}`
              })}
            </code>
          </p>
          <p>
            <strong>Recurrence:</strong>{' '}
            <code>
              xₙ ={' '}
              {polynomialText(
                result.characteristic
                  .slice(1)
                  .map((coefficient) =>
                    coefficient.startsWith('-') ? coefficient.slice(1) : `-${coefficient}`,
                  ),
                (index) => `xₙ₋${index + 1}`,
              )}
            </code>
          </p>
          <p>
            <strong>Generating function:</strong>{' '}
            <code>
              (
              {polynomialText(result.generatingNumerator, (index) =>
                index === 0 ? '' : index === 1 ? 'z' : `z^${index}`,
              )}
              ) / (
              {polynomialText(result.characteristic, (index) =>
                index === 0 ? '' : index === 1 ? 'z' : `z^${index}`,
              )}
              )
            </code>{' '}
            ·{' '}
            {result.generatingFunctionMatches
              ? 'Coefficient check matches direct iteration.'
              : 'Coefficient check failed.'}
          </p>
          <div
            className="linear-recurrence-table-wrap"
            tabIndex={0}
            aria-label="Scrollable exact recurrence terms table"
          >
            <table>
              <caption>
                Exact terms produced by direct recurrence iteration; the generating function has matching
                coefficients.
              </caption>
              <thead>
                <tr>
                  <th scope="col">n</th>
                  <th scope="col">xₙ</th>
                </tr>
              </thead>
              <tbody>
                {result.terms.map((term, index) => (
                  <tr key={index}>
                    <th scope="row">{index}</th>
                    <td>{term}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}
