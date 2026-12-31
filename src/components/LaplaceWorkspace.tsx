import { FormattedInput } from './FormattedInput'
import { useMemo } from 'react'
import { Waves } from 'lucide-react'
import { inverseLaplaceTransform, laplaceTransform } from '../lib/laplace'
import { useSpecializedState } from '../lib/specializedWorkspace'

export function LaplaceWorkspace() {
  const [state, setState] = useSpecializedState('laplace')
  const direct = useMemo(() => {
    try {
      return { value: laplaceTransform(state.expression), error: '' }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'Could not transform this function.',
      }
    }
  }, [state.expression])
  const inverse = useMemo(() => {
    try {
      return { value: inverseLaplaceTransform(state.inverseExpression), error: '' }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'Could not invert this expression.',
      }
    }
  }, [state.inverseExpression])
  return (
    <section className="laplace-workspace" aria-label="Laplace transform workspace">
      <header className="laplace-heading">
        <span className="signal-icon">
          <Waves size={19} />
        </span>
        <div>
          <h1>Laplace transforms</h1>
          <p>Transform exponential polynomials and matching rational forms.</p>
        </div>
      </header>
      <div className="laplace-grid">
        <section className="laplace-panel" aria-labelledby="laplace-forward-title">
          <h2 id="laplace-forward-title">Forward transform</h2>
          <p className="laplace-formula">
            ℒ&#123;f(t)&#125; = ∫₀∞ e<sup>−st</sup>f(t) dt
          </p>
          <label>
            Function f(t)
            <FormattedInput
              value={state.expression}
              onChange={(event) => setState((current) => ({ ...current, expression: event.target.value }))}
              aria-label="Function of t"
              spellCheck={false}
            />
          </label>
          <p className="laplace-example">
            Try{' '}
            <button
              type="button"
              onClick={() => setState((current) => ({ ...current, expression: 'exp(-2*t)*(t+1)' }))}
            >
              e<sup>−2t</sup>(t + 1)
            </button>
            <button
              type="button"
              onClick={() => setState((current) => ({ ...current, expression: '3*t^2 - 2*exp(4*t)' }))}
            >
              3t² − 2e<sup>4t</sup>
            </button>
          </p>
          {direct.error ? (
            <p className="laplace-error" role="alert">
              {direct.error}
            </p>
          ) : (
            <div className="laplace-result" aria-live="polite">
              <h3>Result</h3>
              {direct.value?.expression.split('; ').map((line, index) => (
                <code key={index}>{line}</code>
              ))}
            </div>
          )}
        </section>
        <section className="laplace-panel" aria-labelledby="laplace-inverse-title">
          <h2 id="laplace-inverse-title">Inverse transform</h2>
          <p className="laplace-formula">ℒ⁻¹&#123;F(s)&#125; = f(t), for supported pole terms</p>
          <label>
            Expression in s
            <FormattedInput
              value={state.inverseExpression}
              onChange={(event) =>
                setState((current) => ({ ...current, inverseExpression: event.target.value }))
              }
              aria-label="Expression in s"
              spellCheck={false}
            />
          </label>
          <p className="laplace-example">
            Try{' '}
            <button
              type="button"
              onClick={() =>
                setState((current) => ({ ...current, inverseExpression: '2/(s-1)^3 - 4/(s+3)' }))
              }
            >
              2/(s − 1)³ − 4/(s + 3)
            </button>
          </p>
          {inverse.error ? (
            <p className="laplace-error" role="alert">
              {inverse.error}
            </p>
          ) : (
            <div className="laplace-result" aria-live="polite">
              <h3>Result</h3>
              {inverse.value?.expression.split('; ').map((line, index) => (
                <code key={index}>{line}</code>
              ))}
            </div>
          )}
        </section>
      </div>
      <p className="laplace-note">
        Forward: finite sums of c·tⁿ·eᵃᵗ, with numeric c and a and integer 0 ≤ n ≤ 20; each term converges for
        Re(s) &gt; a. Inverse: finite sums of c/(s − a)ᵐ, with integer 1 ≤ m ≤ 21. Other forms are rejected.
      </p>
    </section>
  )
}
