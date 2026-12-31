import { FormattedInput } from './FormattedInput'
import { useMemo, useState } from 'react'
import { differentiateExpression } from '../lib/automaticDifferentiation'

const shown = (value: number) =>
  Number.isFinite(value) ? Number(value.toPrecision(9)).toString() : 'undefined'

export function AutomaticDifferentiationWorkbench() {
  const [expression, setExpression] = useState('sin(x) * x^2 + exp(x)')
  const [x, setX] = useState('0.7')
  const [step, setStep] = useState('0.00001')
  const result = useMemo(() => {
    try {
      return { value: differentiateExpression(expression, Number(x), Number(step)), error: '' }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'Could not differentiate this expression.',
      }
    }
  }, [expression, x, step])

  return (
    <section className="autodiff-workbench" aria-labelledby="autodiff-title">
      <header className="autodiff-heading">
        <div>
          <span className="eyebrow">CALCULUS</span>
          <h1 id="autodiff-title">Automatic differentiation</h1>
          <p>Trace one expression through its computation graph and compare three derivative estimates.</p>
        </div>
      </header>
      <div className="autodiff-layout">
        <form
          className="autodiff-controls"
          onSubmit={(event) => event.preventDefault()}
          aria-label="Differentiation inputs"
        >
          <label>
            Function f(x)
            <FormattedInput
              value={expression}
              onChange={(event) => setExpression(event.target.value)}
              spellCheck={false}
              aria-describedby="autodiff-supported"
            />
          </label>
          <div className="autodiff-number-fields">
            <label>
              Evaluate at x
              <input type="number" step="any" value={x} onChange={(event) => setX(event.target.value)} />
            </label>
            <label>
              Difference step h
              <input
                type="number"
                min="0.0000000001"
                max="1"
                step="any"
                value={step}
                onChange={(event) => setStep(event.target.value)}
              />
            </label>
          </div>
          <p id="autodiff-supported" className="autodiff-help">
            Supports x, pi, e, + − × ÷, powers, and sin, cos, tan, exp, log/ln, sqrt, abs.
          </p>
          {result.error && (
            <p className="workspace-error autodiff-error" role="alert">
              {result.error}
            </p>
          )}
          {result.value && (
            <div className="autodiff-summary" aria-live="polite">
              <h2>At x = {shown(Number(x))}</h2>
              <p>
                f(x) <code>{shown(result.value.value)}</code>
              </p>
              <p>
                Forward mode <code>{shown(result.value.forward)}</code>
              </p>
              <p>
                Reverse mode <code>{shown(result.value.reverse)}</code>
              </p>
              <p>
                Central difference <code>{shown(result.value.finiteDifference)}</code>
              </p>
              <p>
                Forward error <code>{shown(result.value.forwardError)}</code>
              </p>
              <p>
                Reverse error <code>{shown(result.value.reverseError)}</code>
              </p>
            </div>
          )}
          <p className="autodiff-limit">
            Finite differences are an independent numerical check, not a proof. Small steps can amplify
            rounding error; large steps add truncation error.
          </p>
        </form>
        <div className="autodiff-graph-panel">
          <div className="autodiff-graph-heading">
            <h2>Computation graph</h2>
            <p>Nodes are listed in evaluation order. Parent IDs show each dependency.</p>
          </div>
          {result.value ? (
            <div
              className="autodiff-table-wrap"
              tabIndex={0}
              aria-label="Scrollable computation graph node table"
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">Node</th>
                    <th scope="col">Operation</th>
                    <th scope="col">Inputs</th>
                    <th scope="col">Value</th>
                    <th scope="col">Forward</th>
                    <th scope="col">Reverse</th>
                  </tr>
                </thead>
                <tbody>
                  {result.value.graph.map((node) => (
                    <tr key={node.id}>
                      <th scope="row">n{node.id}</th>
                      <td>
                        <code>{node.operation}</code>
                      </td>
                      <td>{node.parents.length ? node.parents.map((id) => `n${id}`).join(', ') : '—'}</td>
                      <td>{shown(node.value)}</td>
                      <td>{shown(node.tangent)}</td>
                      <td>{shown(node.adjoint)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="autodiff-empty">
              Enter a supported expression and finite evaluation point to build its graph.
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
