import { useMemo, useState } from 'react'
import { analyzeGraph } from '../lib/graphAnalysis'
import { formatValue } from '../lib/math'
import type { Plot } from '../lib/plots'
import { Modal } from './Modal'

const explicit = (plot: Plot) => plot.kind === 'explicit'
const label = (plot: Plot) => plot.row.expr || 'Function'
const point = (value: [number, number] | null) =>
  value ? `(${formatValue(value[0])}, ${formatValue(value[1])})` : 'None found'

export function GraphAnalysis({ plots, onClose }: { plots: Plot[]; onClose: () => void }) {
  const choices = useMemo(() => plots.filter(explicit), [plots])
  const [firstId, setFirstId] = useState(choices[0]?.row.id ?? '')
  const [secondId, setSecondId] = useState('')
  const [lower, setLower] = useState('-10')
  const [upper, setUpper] = useState('10')
  const [error, setError] = useState('')
  const [result, setResult] = useState<ReturnType<typeof analyzeGraph> | null>(null)
  const first = choices.find((plot) => plot.row.id === firstId)
  const second = choices.find((plot) => plot.row.id === secondId)
  const run = () => {
    setError('')
    setResult(null)
    try {
      if (!first) throw new Error('Add or show an explicit function graph first.')
      setResult(analyzeGraph(first, second, Number(lower), Number(upper)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to analyze these graphs.')
    }
  }
  return (
    <Modal title="Graph analysis" onClose={onClose} wide>
      <div className="lab-body graph-analysis">
        <div className="analysis-controls">
          <label>
            Function
            <select value={firstId} onChange={(e) => setFirstId(e.target.value)}>
              {!choices.length && <option value="">No explicit functions</option>}
              {choices.map((plot) => (
                <option key={plot.row.id} value={plot.row.id}>
                  {label(plot)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Compare with
            <select value={secondId} onChange={(e) => setSecondId(e.target.value)}>
              <option value="">None</option>
              {choices
                .filter((plot) => plot.row.id !== firstId)
                .map((plot) => (
                  <option key={plot.row.id} value={plot.row.id}>
                    {label(plot)}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <div className="lab-bounds">
          <label>
            Lower x<input type="number" step="any" value={lower} onChange={(e) => setLower(e.target.value)} />
          </label>
          <label>
            Upper x<input type="number" step="any" value={upper} onChange={(e) => setUpper(e.target.value)} />
          </label>
        </div>
        <p className="lab-hint">
          Finds intercepts, interval minimum and maximum, and (optionally) curve intersections. Only visible
          explicit functions y=f(x) are supported.
        </p>
        <button className="primary-button" onClick={run}>
          Analyze interval
        </button>
        {error && (
          <div className="lab-error" role="alert">
            {error}
          </div>
        )}
        {result && (
          <section className="graph-analysis-results" aria-live="polite">
            <h3>{label(first!)}</h3>
            <dl>
              <dt>x-intercepts</dt>
              <dd>
                {result.xIntercepts.length
                  ? result.xIntercepts.map((x) => `(${formatValue(x)}, 0)`).join('; ')
                  : 'None found'}
              </dd>
              <dt>y-intercept</dt>
              <dd>{point(result.yIntercept)}</dd>
              <dt>Approx. minimum candidate</dt>
              <dd>{point(result.minimum)}</dd>
              <dt>Approx. maximum candidate</dt>
              <dd>{point(result.maximum)}</dd>
              {second && (
                <>
                  <dt>Intersections with {label(second)}</dt>
                  <dd>
                    {result.intersections.length ? result.intersections.map(point).join('; ') : 'None found'}
                  </dd>
                </>
              )}
            </dl>
          </section>
        )}
        <p className="lab-hint graph-analysis-limit">
          <strong>Numerical limits:</strong> searches use 1,600 evenly spaced samples and approximate
          derivatives. Closely spaced roots, tangencies, narrow features, and discontinuities can be missed or
          misclassified; open or restricted domains can also have unattained extrema. Results are estimates,
          not proofs, and min/max are approximate candidates including interval endpoints.
        </p>
      </div>
    </Modal>
  )
}
