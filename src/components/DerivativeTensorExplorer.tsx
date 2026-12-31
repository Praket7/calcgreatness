import { useMemo, useState } from 'react'
import { evaluateDerivativeTensor } from '../lib/tensorCalculus'

const pretty = (value: number) =>
  Number.isFinite(value) ? Number(value.toPrecision(6)).toString() : 'undefined'

function Matrix({
  title,
  rows,
  columns,
  values,
  rowLabel = 'Output',
}: {
  title: string
  rows: string[]
  columns: string[]
  values: number[][]
  rowLabel?: string
}) {
  return (
    <section className="tensor-matrix" aria-label={title}>
      <h3>
        {title}
        <span>
          {rows.length} × {columns.length}
        </span>
      </h3>
      <div className="tensor-table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{rowLabel}</th>
              {columns.map((name) => (
                <th scope="col" key={name}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((name, i) => (
              <tr key={`${name}-${i}`}>
                <th scope="row">{name}</th>
                {values[i].map((value, j) => (
                  <td key={j}>{pretty(value)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function DerivativeTensorExplorer() {
  const [variableText, setVariableText] = useState('x, y')
  const [outputText, setOutputText] = useState('x^2 + y\nx*y')
  const [pointText, setPointText] = useState('2, 3')
  const [stepText, setStepText] = useState('0.001')
  const variables = variableText.split(',').map((name) => name.trim())
  const outputs = outputText.split('\n').map((expression) => expression.trim())
  const point = pointText.split(',').map((value) => (value.trim() === '' ? NaN : Number(value.trim())))
  const step = Number(stepText)
  const result = useMemo(() => {
    try {
      return { value: evaluateDerivativeTensor(outputs, variables, point, step), error: '' }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'Could not evaluate these derivatives.',
      }
    }
  }, [outputText, variableText, pointText, stepText])
  const [outputIndex, setOutputIndex] = useState(0)
  const selected = Math.min(outputIndex, Math.max(0, outputs.length - 1))
  const coordinates =
    point.length === variables.length
      ? variables.map((name, index) => `${name} = ${pretty(point[index])}`).join(', ')
      : 'Point must match the variable count.'

  return (
    <section className="tensor-explorer" aria-label="Tensor and multivariate derivatives">
      <header className="tensor-heading">
        <div>
          <p className="eyebrow">MULTIVARIABLE CALCULUS</p>
          <h1>Jacobian &amp; Hessian</h1>
          <p>Explore derivatives of functions with one or more outputs.</p>
        </div>
      </header>
      <div className="tensor-layout">
        <section className="tensor-controls" aria-label="Function and point">
          <label>
            Variables, separated by commas
            <input
              value={variableText}
              onChange={(event) => setVariableText(event.target.value)}
              spellCheck={false}
              aria-describedby="tensor-variable-help"
            />
          </label>
          <p id="tensor-variable-help" className="tensor-help">
            Use 1–8 unique names, such as <code>x, y, z</code>.
          </p>
          <label>
            Output expressions, one per line
            <textarea
              rows={4}
              value={outputText}
              onChange={(event) => setOutputText(event.target.value)}
              spellCheck={false}
              aria-describedby="tensor-output-help"
            />
          </label>
          <p id="tensor-output-help" className="tensor-help">
            Each line is one component of f. Use 1–8 outputs.
          </p>
          <label>
            Point coordinates, in variable order
            <input
              value={pointText}
              onChange={(event) => setPointText(event.target.value)}
              inputMode="decimal"
              aria-label="Point coordinates"
            />
          </label>
          <label>
            Finite difference step
            <input
              type="number"
              min="0.0000001"
              max="1"
              step="any"
              value={stepText}
              onChange={(event) => setStepText(event.target.value)}
            />
          </label>
          {result.error && (
            <p className="tensor-error" role="alert">
              {result.error}
            </p>
          )}
        </section>
        <div className="tensor-results">
          {result.value && (
            <>
              <p className="tensor-point" aria-live="polite">
                Evaluated at {coordinates}
              </p>
              <Matrix
                title="Jacobian · ∂fᵢ / ∂xⱼ"
                rows={outputs.map((_, index) => `f${index + 1}`)}
                columns={variables}
                values={result.value.jacobian}
              />
              <section className="tensor-hessian">
                <label>
                  Hessian of output
                  <select value={selected} onChange={(event) => setOutputIndex(Number(event.target.value))}>
                    {outputs.map((_, index) => (
                      <option key={index} value={index}>
                        f{index + 1}: {outputs[index]}
                      </option>
                    ))}
                  </select>
                </label>
                <Matrix
                  title={`Hessian · ∂²f${selected + 1} / ∂xᵢ∂xⱼ`}
                  rows={variables}
                  columns={variables}
                  values={result.value.hessians[selected]}
                  rowLabel="Variable"
                />
              </section>
              <section className="tensor-checks" aria-label="Finite difference checks">
                <h3>Finite difference checks</h3>
                <p>
                  <span>Jacobian max change</span>
                  <output>{pretty(result.value.jacobianCheck)}</output>
                </p>
                <p>
                  <span>Hessian max change</span>
                  <output>{pretty(result.value.hessianCheck)}</output>
                </p>
                <small>
                  Compares central differences at h and h/2. Smaller changes usually indicate better numerical
                  stability.
                </small>
              </section>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
