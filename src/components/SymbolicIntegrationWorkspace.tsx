import { FormattedInput } from './FormattedInput'
import { useMemo, useState } from 'react'
import { integrateSymbolically } from '../lib/symbolicIntegration'

const examples = ['3*x^2 + 2*x + 1', 'sin(2*x + 1)', '1/x']

export function SymbolicIntegrationWorkspace() {
  const [expression, setExpression] = useState(examples[0])
  const result = useMemo(() => {
    try {
      return { value: integrateSymbolically(expression), error: '' }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'Could not integrate this expression.',
      }
    }
  }, [expression])

  return (
    <section className="symbolic-integral" aria-labelledby="symbolic-integral-title">
      <header className="symbolic-integral-heading">
        <h1 id="symbolic-integral-title">Symbolic integration</h1>
        <p>Find an antiderivative in x and check it by differentiating the result.</p>
      </header>
      <div className="symbolic-integral-layout">
        <div className="symbolic-integral-controls">
          <label htmlFor="integral-expression">Expression in x</label>
          <FormattedInput
            id="integral-expression"
            value={expression}
            onChange={(event) => setExpression(event.target.value)}
            spellCheck={false}
            autoComplete="off"
            aria-describedby="integral-supported"
          />
          <p id="integral-supported" className="symbolic-integral-help">
            Supports sums, differences, constant multiples, integer powers of linear expressions, and sin,
            cos, or exp of a linear expression.
          </p>
          <div className="symbolic-integral-examples" aria-label="Example expressions">
            {examples.map((example) => (
              <button type="button" key={example} onClick={() => setExpression(example)}>
                {example}
              </button>
            ))}
          </div>
          {result.error && (
            <p className="workspace-error symbolic-integral-error" role="alert">
              {result.error}
            </p>
          )}
        </div>
        {result.value ? (
          <div className="symbolic-integral-results" aria-live="polite">
            <div className="symbolic-integral-result">
              <h2>Antiderivative</h2>
              <code aria-label={`Antiderivative: ${result.value.antiderivative} plus an arbitrary constant`}>
                {result.value.antiderivative} + C
              </code>
            </div>
            <div className="symbolic-integral-result">
              <h2>Derivative check</h2>
              <code>{result.value.derivative}</code>
              <p>Matches the input at finite sample points where both expressions are defined.</p>
            </div>
            <div className="symbolic-integral-domain">
              <h2>Domain assumptions</h2>
              {result.value.assumptions.length ? (
                <ul>
                  {result.value.assumptions.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p>
                  Assume real x on intervals where the input is defined. The tool does not find every domain
                  restriction or choose an integration constant.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="symbolic-integral-empty" aria-live="polite">
            <h2>Enter a supported expression</h2>
            <p>The workspace explains when an expression falls outside its symbolic rules.</p>
          </div>
        )}
      </div>
    </section>
  )
}
