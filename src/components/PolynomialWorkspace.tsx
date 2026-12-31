import { FormattedInput } from './FormattedInput'
import { useState } from 'react'
import { Check, Sigma } from 'lucide-react'
import { factorRationalPolynomial, type Factorization } from '../lib/rationalFactorization'
import { GroebnerWorkspace } from './GroebnerWorkspace'
import { ApproximationWorkbench } from './ApproximationWorkbench'
import { CurveFitWorkbench } from './CurveFitWorkbench'

const examples = [
  { label: 'Repeated root', value: 'x^3 - 3*x + 2' },
  { label: 'Rational roots', value: '2*x^3 - 3*x^2 - 8*x + 12' },
  { label: 'Irreducible quadratic', value: 'x^2 + 1' },
]

function FactorExplorer() {
  const [expression, setExpression] = useState(examples[0].value)
  const [result, setResult] = useState<Factorization | null>(null)
  const [error, setError] = useState('')
  const factor = () => {
    try {
      setResult(factorRationalPolynomial(expression))
      setError('')
    } catch (reason) {
      setResult(null)
      setError(reason instanceof Error ? reason.message : 'Could not factor this polynomial.')
    }
  }
  return (
    <section className="pf-workspace" aria-label="Polynomial factorization explorer">
      <header className="pf-heading">
        <div>
          <h1>Factor a polynomial</h1>
          <p>Find exact rational roots, their multiplicities, and the remaining irreducible factor.</p>
        </div>
        <label className="pf-example">
          Try an example
          <select
            value={examples.some((example) => example.value === expression) ? expression : ''}
            onChange={(event) => {
              if (event.target.value) {
                setExpression(event.target.value)
                setResult(null)
                setError('')
              }
            }}
          >
            <option value="">Custom polynomial</option>
            {examples.map((example) => (
              <option key={example.value} value={example.value}>
                {example.label}
              </option>
            ))}
          </select>
        </label>
      </header>
      <div className="pf-layout">
        <section className="pf-input-panel" aria-labelledby="pf-input-heading">
          <h2 id="pf-input-heading">Polynomial</h2>
          <label className="pf-field">
            Expression in x
            <FormattedInput
              value={expression}
              onChange={(event) => {
                setExpression(event.target.value)
                setResult(null)
                setError('')
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') factor()
              }}
              spellCheck={false}
              autoComplete="off"
              aria-describedby="pf-limit"
            />
          </label>
          <p id="pf-limit" className="pf-help">
            Use rational numbers, parentheses, +, −, *, /, and whole powers from 0 to 3.
          </p>
          <button className="pf-run" type="button" onClick={factor}>
            <Sigma size={17} aria-hidden="true" /> Factor exactly
          </button>
          {error && (
            <p className="pf-error" role="alert">
              {error}
            </p>
          )}
        </section>
        <section className="pf-result" aria-live="polite" aria-atomic="true">
          <div className="pf-result-head">
            <h2>Factorization over ℚ</h2>
            {result && (
              <span className="pf-verified">
                <Check size={15} aria-hidden="true" /> Verified
              </span>
            )}
          </div>
          {result ? (
            <>
              <p className="pf-identity">
                <code>
                  {result.scalar}
                  {result.factors
                    .map(
                      (factor) =>
                        ` · (${factor.polynomial})${factor.multiplicity > 1 ? `^${factor.multiplicity}` : ''}`,
                    )
                    .join('')}
                </code>
              </p>
              {result.factors.length ? (
                <ul className="pf-factors">
                  {result.factors.map((factor, index) => (
                    <li key={`${factor.polynomial}-${index}`}>
                      <code>{factor.polynomial}</code>
                      <span>
                        {factor.multiplicity > 1 ? `Multiplicity ${factor.multiplicity}` : 'Multiplicity 1'}
                      </span>
                      {factor.root && <strong>Root x = {factor.root}</strong>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="pf-help">A nonzero constant has no nonconstant factors.</p>
              )}
              <p className="pf-proof">
                <Check size={15} aria-hidden="true" /> Exact coefficient check passed: multiplying these
                factors reproduces the input.
              </p>
            </>
          ) : (
            <p className="pf-empty">
              Enter a polynomial and choose “Factor exactly” to see its factors and repeated roots.
            </p>
          )}
        </section>
      </div>
      <p className="pf-limit-note">
        <strong>Scope:</strong> Exact factorization is supported for nonzero rational polynomials of degree
        0–3. Cubics without a rational root are shown as irreducible over ℚ. Degree 4 and above are not
        supported. Decimal coefficients are interpreted as exact finite decimals.
      </p>
    </section>
  )
}

export function PolynomialWorkspace() {
  const [view, setView] = useState<'factor' | 'ideals' | 'approximation' | 'curve-fit'>('curve-fit')
  return (
    <div className="polynomial-workspace">
      <div className="pf-tabs" role="group" aria-label="Polynomial and curve tools">
        <button type="button" aria-pressed={view === 'curve-fit'} onClick={() => setView('curve-fit')}>
          Curve fitting
        </button>
        <button
          type="button"
          aria-pressed={view === 'approximation'}
          onClick={() => setView('approximation')}
        >
          Polynomial approximation
        </button>
        <button type="button" aria-pressed={view === 'factor'} onClick={() => setView('factor')}>
          Factorization
        </button>
        <button type="button" aria-pressed={view === 'ideals'} onClick={() => setView('ideals')}>
          Polynomial ideals
        </button>
      </div>
      <div id="polynomial-tool-panel">
        {view === 'curve-fit' ? (
          <CurveFitWorkbench />
        ) : view === 'approximation' ? (
          <ApproximationWorkbench />
        ) : view === 'factor' ? (
          <FactorExplorer />
        ) : (
          <GroebnerWorkspace />
        )}
      </div>
    </div>
  )
}
