import { FormattedInput } from './FormattedInput'
import { useMemo } from 'react'
import { ArrowRightLeft, Ruler } from 'lucide-react'
import { calculateWithUnits, COMMON_UNITS } from '../lib/units'
import { useSpecializedState } from '../lib/specializedWorkspace'

export function UnitsWorkspace() {
  const [saved, setSaved] = useSpecializedState('units')
  const { expression, targetUnit } = saved
  const setExpression = (expression: string) => setSaved((current) => ({ ...current, expression }))
  const setTargetUnit = (targetUnit: string) => setSaved((current) => ({ ...current, targetUnit }))
  const result = useMemo(() => {
    try {
      return { value: calculateWithUnits(expression, targetUnit), error: '' }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'Could not calculate this expression.',
      }
    }
  }, [expression, targetUnit])

  return (
    <section className="units-workspace" aria-label="Unit-aware calculation workspace">
      <aside className="units-panel" aria-label="Calculation controls">
        <div className="units-heading">
          <span className="units-icon">
            <Ruler size={19} />
          </span>
          <div>
            <h1>Unit calculations</h1>
            <p>Calculate quantities and convert compatible units.</p>
          </div>
        </div>
        <label className="units-control" htmlFor="unit-expression">
          Expression
        </label>
        <FormattedInput
          id="unit-expression"
          className="units-expression"
          value={expression}
          onChange={(event) => setExpression(event.target.value)}
          spellCheck={false}
          autoComplete="off"
          aria-describedby="units-syntax"
        />
        <p className="units-help" id="units-syntax">
          Use units after values, such as <code>12 km / 30 min</code>.
        </p>
        <label className="units-control" htmlFor="target-unit">
          Convert result to
        </label>
        <select
          id="target-unit"
          className="units-select"
          value={targetUnit}
          onChange={(event) => setTargetUnit(event.target.value)}
        >
          <option value="">Keep original unit</option>
          {[...COMMON_UNITS, 'km/h', 'm/s'].map((unit) => (
            <option key={unit} value={unit}>
              {unit}
            </option>
          ))}
        </select>
        {result.error && (
          <p className="units-error workspace-error" role="alert">
            {result.error}
          </p>
        )}
        <div className="units-examples">
          <strong>Try an expression</strong>
          <button
            type="button"
            onClick={() => {
              setExpression('12 km / 30 min')
              setTargetUnit('km/h')
            }}
          >
            12 km / 30 min
          </button>
          <button
            type="button"
            onClick={() => {
              setExpression('20 degC')
              setTargetUnit('degF')
            }}
          >
            20 degC → degF
          </button>
        </div>
      </aside>
      <section className="units-result" aria-labelledby="units-result-heading">
        <div className="units-result-header">
          <h2 id="units-result-heading">Result</h2>
          <span>
            <ArrowRightLeft size={15} /> Dimensional analysis
          </span>
        </div>
        {result.value ? (
          <div className="units-result-content" aria-live="polite" aria-atomic="true">
            <output className="units-value">{result.value.formatted}</output>
            <dl className="units-details">
              <div>
                <dt>Dimension</dt>
                <dd>{result.value.dimension}</dd>
              </div>
              <div>
                <dt>Quantity type</dt>
                <dd>{result.value.unit ? 'Measured quantity' : 'Dimensionless'}</dd>
              </div>
            </dl>
          </div>
        ) : (
          <div className="units-empty" role="status">
            A result will appear here when the expression is valid.
          </div>
        )}
      </section>
    </section>
  )
}
