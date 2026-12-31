import { FormattedInput } from './FormattedInput'
import { useMemo, useState } from 'react'
import { compareQuadrature } from '../lib/quadrature'

const format = (value: number) =>
  Number.isFinite(value) ? Number(value.toPrecision(10)).toString() : 'Unavailable'

export function QuadratureWorkspace() {
  const [expression, setExpression] = useState('sin(x)')
  const [lower, setLower] = useState('0')
  const [upper, setUpper] = useState('pi')
  const [tolerance, setTolerance] = useState('1e-8')
  const [maxDepth, setMaxDepth] = useState('18')
  const calculation = useMemo(() => {
    try {
      const a = Number(lower),
        b = upper.trim() === 'pi' ? Math.PI : Number(upper)
      const result = compareQuadrature(expression, a, b, Number(tolerance), Number(maxDepth))
      return { result, error: '' }
    } catch (error) {
      return {
        result: null,
        error: error instanceof Error ? error.message : 'Could not evaluate this integral.',
      }
    }
  }, [expression, lower, upper, tolerance, maxDepth])

  return (
    <section className="quadrature-workspace" aria-label="Numerical quadrature comparison">
      <header className="quadrature-heading">
        <div>
          <span className="eyebrow">NUMERICAL INTEGRATION</span>
          <h2>Compare numerical integrals</h2>
          <p>Estimate a definite integral with two adaptive methods.</p>
        </div>
        <span className="surface-badge">∫ f(x) dx</span>
      </header>
      <div className="quadrature-controls">
        <label className="calculus-control quadrature-function">
          Function f(x)
          <FormattedInput
            aria-label="Function f of x"
            value={expression}
            onChange={(event) => setExpression(event.target.value)}
            spellCheck={false}
          />
        </label>
        <label className="calculus-control">
          Lower bound
          <FormattedInput
            aria-label="Lower bound"
            inputMode="decimal"
            value={lower}
            onChange={(event) => setLower(event.target.value)}
          />
        </label>
        <label className="calculus-control">
          Upper bound (number or pi)
          <FormattedInput
            aria-label="Upper bound (number or pi)"
            inputMode="decimal"
            value={upper}
            onChange={(event) => setUpper(event.target.value)}
          />
        </label>
        <label className="calculus-control">
          Absolute tolerance
          <input
            aria-label="Absolute tolerance"
            inputMode="decimal"
            value={tolerance}
            onChange={(event) => setTolerance(event.target.value)}
          />
        </label>
        <label className="calculus-control">
          Max recursion depth
          <input
            aria-label="Maximum recursion depth"
            type="number"
            min="1"
            max="30"
            step="1"
            value={maxDepth}
            onChange={(event) => setMaxDepth(event.target.value)}
          />
        </label>
      </div>
      {calculation.error && (
        <p className="calculus-error workspace-error" role="alert">
          {calculation.error}
        </p>
      )}
      {calculation.result && (
        <div className="quadrature-output" aria-live="polite">
          <h3>Estimates</h3>
          {(
            [
              ['Adaptive Simpson', calculation.result.adaptiveSimpson],
              ['Gauss–Kronrod (7/15)', calculation.result.gaussKronrod],
            ] as const
          ).map(([name, estimate]) => (
            <article className="quadrature-method" key={name}>
              <div className="quadrature-method-title">
                <h4>{name}</h4>
                <span className={estimate.converged ? 'quadrature-status' : 'quadrature-status warning'}>
                  {estimate.converged ? 'Within tolerance' : 'Limit reached'}
                </span>
              </div>
              <dl>
                <div>
                  <dt>Estimate</dt>
                  <dd>{format(estimate.value)}</dd>
                </div>
                <div>
                  <dt>Estimated absolute error</dt>
                  <dd>{format(estimate.error)}</dd>
                </div>
                <div>
                  <dt>Function evaluations</dt>
                  <dd>{estimate.evaluations}</dd>
                </div>
              </dl>
            </article>
          ))}
          {calculation.result.warnings.map((warning) => (
            <p className="quadrature-warning" role="status" key={warning}>
              {warning}
            </p>
          ))}
          {!calculation.result.warnings.length && (
            <p className="quadrature-note">
              Error values are method estimates, not guaranteed bounds. Check the function for behavior the
              interval probes may miss.
            </p>
          )}
        </div>
      )}
    </section>
  )
}
