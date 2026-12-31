import { FormattedInput } from './FormattedInput'
import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { analyzeODESensitivity, analyzeSensitivity, type SensitivityParameter } from '../lib/sensitivity'
import { formatValue } from '../lib/math'
import { Modal } from './Modal'

const initial: SensitivityParameter[] = [
  { name: 'a', base: 2, low: 1, high: 3 },
  { name: 'b', base: 1, low: 0, high: 2 },
  { name: 'x', base: 3, low: 1, high: 5 },
]
export function SensitivityWorkspace({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<'expression' | 'ode'>('ode')
  const [expression, setExpression] = useState('a*x+b')
  const [parameters, setParameters] = useState(initial)
  const [sweepName, setSweepName] = useState('a')
  const [samples, setSamples] = useState(9)
  const result = useMemo(() => {
    try {
      return { value: analyzeSensitivity(expression, parameters, sweepName, samples), error: '' }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'Could not evaluate this expression.',
      }
    }
  }, [expression, parameters, sweepName, samples])
  const update = (index: number, key: keyof SensitivityParameter, value: string) => {
    if (key === 'name' && parameters[index].name === sweepName) setSweepName(value)
    setParameters((current) =>
      current.map((p, i) => (i === index ? { ...p, [key]: key === 'name' ? value : Number(value) } : p)),
    )
  }
  const addParameter = () => {
    const used = new Set(parameters.map((p) => p.name))
    let name = 'p'
    for (let i = 1; used.has(name); i++) name = `p${i}`
    setParameters((current) => [...current, { name, base: 1, low: 0, high: 2 }])
    setSweepName(name)
  }
  const chart = result.value?.sweep ?? []
  const minY = Math.min(...chart.map((p) => p.output ?? 0)),
    maxY = Math.max(...chart.map((p) => p.output ?? 0))
  const span = maxY - minY || 1
  const path = chart
    .map((point, index) =>
      point.output === null
        ? ''
        : `${index === 0 || chart[index - 1].output === null ? 'M' : 'L'} ${chart.length === 1 ? 0 : (index * 300) / (chart.length - 1)} ${100 - ((point.output! - minY) * 90) / span}`,
    )
    .filter(Boolean)
    .join(' ')
  const magnitude = Math.max(1, ...(result.value?.effects.map((effect) => effect.magnitude) ?? []))
  const [ode, setOde] = useState({
    expression: 'p*y',
    parameter: 'p',
    parameterValue: '0.8',
    uncertainty: '0.15',
    t0: '0',
    y0: '1',
    tEnd: '2',
    steps: '100',
  })
  const odeResult = useMemo(() => {
    try {
      const number = (key: keyof typeof ode, label: string) => {
        if (!ode[key].trim() || !Number.isFinite(Number(ode[key])))
          throw new Error(`${label} must be a finite number.`)
        return Number(ode[key])
      }
      return {
        value: analyzeODESensitivity({
          expression: ode.expression,
          parameter: ode.parameter,
          parameterValue: number('parameterValue', 'Parameter value'),
          uncertainty: number('uncertainty', 'Uncertainty'),
          t0: number('t0', 'Initial t'),
          y0: number('y0', 'Initial y'),
          tEnd: number('tEnd', 'Final t'),
          steps: number('steps', 'Steps'),
        }),
        error: '',
      }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'Could not analyze this equation.',
      }
    }
  }, [ode])
  const band = odeResult.value?.points ?? []
  const chartPath = (key: 'value' | 'lower' | 'upper') => {
    if (!band.length) return ''
    const ys = band.map((point) => point[key]),
      min = Math.min(...band.map((point) => Math.min(point.lower, point.upper))),
      max = Math.max(...band.map((point) => Math.max(point.lower, point.upper)))
    const span = max - min || 1
    return ys
      .map(
        (value, index) =>
          `${index ? 'L' : 'M'} ${(index * 300) / Math.max(1, band.length - 1)} ${96 - ((value - min) * 84) / span}`,
      )
      .join(' ')
  }
  const field = (key: keyof typeof ode, label: string, type: 'text' | 'number' = 'number') => (
    <label key={key}>
      {label}
      <input
        aria-label={label}
        type={type}
        step="any"
        value={ode[key]}
        onChange={(event) => setOde((current) => ({ ...current, [key]: event.target.value }))}
        spellCheck={false}
      />
    </label>
  )
  return (
    <Modal title="Sensitivity analysis" onClose={onClose} extraWide>
      <div className="sensitivity-workspace">
        <div className="root-mode-switch" role="group" aria-label="Sensitivity model">
          <button type="button" aria-pressed={mode === 'ode'} onClick={() => setMode('ode')}>
            Differential equation
          </button>
          <button type="button" aria-pressed={mode === 'expression'} onClick={() => setMode('expression')}>
            Expression
          </button>
        </div>
        {mode === 'ode' ? (
          <>
            <p className="sensitivity-intro">
              Track how a parameter changes the solution of <code>y′ = f(t, y, p)</code>. The sensitivity
              equation is checked against two nearby solves.
            </p>
            <label className="sensitivity-expression">
              Derivative f(t, y, p)
              <FormattedInput
                aria-label="Derivative f(t, y, p)"
                value={ode.expression}
                onChange={(event) => setOde((current) => ({ ...current, expression: event.target.value }))}
                spellCheck={false}
              />
            </label>
            <div className="sensitivity-ode-fields">
              {field('parameter', 'Parameter name', 'text')}
              {field('parameterValue', 'Parameter value')}
              {field('uncertainty', 'Parameter uncertainty (±)')}
              {field('t0', 'Initial t')}
              {field('y0', 'Initial y')}
              {field('tEnd', 'Final t')}
              {field('steps', 'RK4 steps')}
            </div>
            {odeResult.error ? (
              <p className="sensitivity-error" role="alert">
                {odeResult.error}
              </p>
            ) : (
              odeResult.value && (
                <>
                  <div className="sensitivity-ode-summary" role="status" aria-live="polite">
                    <div>
                      <span>Final y({formatValue(Number(ode.tEnd))})</span>
                      <strong>{formatValue(odeResult.value.finalValue)}</strong>
                    </div>
                    <div>
                      <span>∂y / ∂{ode.parameter}</span>
                      <strong>{formatValue(odeResult.value.derivative)}</strong>
                    </div>
                    <div>
                      <span>Central finite difference</span>
                      <strong>{formatValue(odeResult.value.finiteDifference)}</strong>
                    </div>
                    <div>
                      <span>Absolute difference</span>
                      <strong>{formatValue(odeResult.value.absoluteDifference)}</strong>
                    </div>
                  </div>
                  <section className="sensitivity-chart" aria-labelledby="ode-band-title">
                    <h3 id="ode-band-title">Solution uncertainty band</h3>
                    <p>
                      Envelope of solutions at {ode.parameter} = {formatValue(odeResult.value.parameterLower)}{' '}
                      and {formatValue(odeResult.value.parameterUpper)}. It is a range, not a probability
                      interval.
                    </p>
                    <svg
                      viewBox="0 0 300 110"
                      role="img"
                      aria-label={`Solution uncertainty band from t ${ode.t0} to ${ode.tEnd}; final y ${formatValue(odeResult.value.finalValue)}, sensitivity ${formatValue(odeResult.value.derivative)} per unit ${ode.parameter}.`}
                      preserveAspectRatio="none"
                    >
                      <path
                        d={`${chartPath('lower')} ${band
                          .slice()
                          .reverse()
                          .map(
                            (point, index) =>
                              `L ${(index * 300) / Math.max(1, band.length - 1)} ${96 - ((point.upper - Math.min(...band.map((p) => Math.min(p.lower, p.upper)))) / (Math.max(...band.map((p) => Math.max(p.lower, p.upper))) - Math.min(...band.map((p) => Math.min(p.lower, p.upper))) || 1)) * 84}`,
                          )
                          .join(' ')} Z`}
                        fill="#dce5fb"
                      />
                      <path
                        d={chartPath('value')}
                        fill="none"
                        stroke="#315fa8"
                        strokeWidth="2.5"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                    <div className="sensitivity-band-legend">
                      <span>
                        <i /> Nominal solution
                      </span>
                      <span>
                        <i /> Endpoint envelope
                      </span>
                    </div>
                  </section>
                  <div className="sensitivity-table-wrap">
                    <table className="sensitivity-table">
                      <caption>Solution and sensitivity at selected times</caption>
                      <thead>
                        <tr>
                          <th scope="col">t</th>
                          <th scope="col">y(t)</th>
                          <th scope="col">∂y/∂{ode.parameter}</th>
                          <th scope="col">Lower envelope</th>
                          <th scope="col">Upper envelope</th>
                        </tr>
                      </thead>
                      <tbody>
                        {band
                          .filter(
                            (_, index) =>
                              index === 0 ||
                              index === band.length - 1 ||
                              index % Math.ceil(band.length / 8) === 0,
                          )
                          .map((point) => (
                            <tr key={point.t}>
                              <th scope="row">{formatValue(point.t)}</th>
                              <td>{formatValue(point.y)}</td>
                              <td>{formatValue(point.value)}</td>
                              <td>{formatValue(point.lower)}</td>
                              <td>{formatValue(point.upper)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )
            )}
            <p className="sensitivity-limit">
              The sensitivity equation uses symbolic derivatives and fixed-step RK4. The comparison is a
              central finite difference of two RK4 solves. The band uses only the nominal value and the two
              uncertainty endpoints; a nonlinear interior can fall outside it. It is not probabilistic and
              excludes solver error, initial-value uncertainty, and interactions with other uncertain inputs.
            </p>
          </>
        ) : (
          <>
            <p className="sensitivity-intro">
              Sweep one parameter and compare each parameter’s low and high output against the baseline.
            </p>
            <label className="sensitivity-expression">
              Output expression
              <FormattedInput
                aria-label="Output expression"
                value={expression}
                onChange={(event) => setExpression(event.target.value)}
                spellCheck={false}
              />
            </label>
            <div className="sensitivity-parameters">
              <div className="sensitivity-section-title">
                <h3>Parameters</h3>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={addParameter}
                  disabled={parameters.length >= 12}
                >
                  <Plus size={15} /> Add parameter
                </button>
              </div>
              <div className="sensitivity-parameter-head" aria-hidden="true">
                <span>Name</span>
                <span>Base</span>
                <span>Low</span>
                <span>High</span>
                <span>Remove</span>
              </div>
              {parameters.map((parameter, index) => (
                <div className="sensitivity-parameter" key={index}>
                  <label>
                    <span className="sr-only">Parameter {index + 1} name</span>
                    <input
                      aria-label={`Parameter ${index + 1} name`}
                      value={parameter.name}
                      onChange={(event) => update(index, 'name', event.target.value)}
                      maxLength={12}
                    />
                  </label>
                  {(['base', 'low', 'high'] as const).map((key) => (
                    <label key={key}>
                      <span className="sr-only">
                        {parameter.name || `Parameter ${index + 1}`} {key}
                      </span>
                      <input
                        aria-label={`${parameter.name || `Parameter ${index + 1}`} ${key}`}
                        type="number"
                        step="any"
                        value={parameter[key]}
                        onChange={(event) => update(index, key, event.target.value)}
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    className="sensitivity-remove"
                    aria-label={`Remove parameter ${parameter.name || index + 1}`}
                    onClick={() => {
                      setParameters((current) => current.filter((_, i) => i !== index))
                      if (sweepName === parameter.name)
                        setSweepName(parameters.find((p, i) => i !== index)?.name ?? '')
                    }}
                    disabled={parameters.length <= 1}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
            <div className="sensitivity-controls">
              <label>
                Sweep parameter
                <select
                  aria-label="Sweep parameter"
                  value={sweepName}
                  onChange={(event) => setSweepName(event.target.value)}
                >
                  {parameters.map((p, index) => (
                    <option key={`${p.name}-${index}`} value={p.name}>
                      {p.name || `Parameter ${index + 1}`}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Samples
                <select
                  aria-label="Sweep samples"
                  value={samples}
                  onChange={(event) => setSamples(Number(event.target.value))}
                >
                  {[5, 9, 17, 33, 65, 101].map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {result.error ? (
              <p className="sensitivity-error" role="alert">
                {result.error}
              </p>
            ) : (
              result.value && (
                <>
                  <div className="sensitivity-summary" aria-live="polite">
                    <span>Baseline output</span>
                    <strong>{formatValue(result.value.baseline)}</strong>
                  </div>
                  <section className="sensitivity-chart" aria-labelledby="sweep-chart-title">
                    <h3 id="sweep-chart-title">{sweepName} sweep</h3>
                    <p>
                      Output across {samples} evenly spaced values, from{' '}
                      {formatValue(parameters.find((p) => p.name === sweepName)!.low)} to{' '}
                      {formatValue(parameters.find((p) => p.name === sweepName)!.high)}.
                    </p>
                    <svg
                      viewBox="0 0 300 110"
                      role="img"
                      aria-label={`${sweepName} sweep output values: ${chart.map((point) => (point.output === null ? 'undefined' : formatValue(point.output))).join(', ')}`}
                      preserveAspectRatio="none"
                    >
                      <line x1="0" x2="300" y1="100" y2="100" stroke="#d9deea" />
                      <path
                        d={path}
                        fill="none"
                        stroke="#6254db"
                        strokeWidth="2.5"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                  </section>
                  <section className="sensitivity-tornado" aria-labelledby="tornado-title">
                    <h3 id="tornado-title">Tornado plot</h3>
                    <p>
                      Endpoint change from baseline; parameters are ranked by their largest absolute change.
                    </p>
                    <div className="tornado-rows">
                      {result.value.effects.map((effect) => {
                        const low = effect.lowDelta ?? 0,
                          high = effect.highDelta ?? 0
                        return (
                          <div className="tornado-row" key={effect.name}>
                            <strong>{effect.name}</strong>
                            <div className="tornado-track" aria-hidden="true">
                              <span className="tornado-zero" />
                              <span
                                className="tornado-bar low"
                                style={{
                                  left: `${50 + (Math.min(0, low) / magnitude) * 46}%`,
                                  width: `${(Math.abs(low) / magnitude) * 46}%`,
                                }}
                              />
                              <span
                                className="tornado-bar high"
                                style={{
                                  left: `${50 + (Math.min(0, high) / magnitude) * 46}%`,
                                  width: `${(Math.abs(high) / magnitude) * 46}%`,
                                }}
                              />
                            </div>
                            <span className="tornado-values">
                              Low {effect.lowDelta === null ? 'undefined' : formatValue(effect.lowDelta)} ·
                              High {effect.highDelta === null ? 'undefined' : formatValue(effect.highDelta)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                    <div className="tornado-legend">
                      <span>
                        <i className="low" /> Low endpoint
                      </span>
                      <span>
                        <i className="high" /> High endpoint
                      </span>
                    </div>
                    <div className="sensitivity-table-wrap">
                      <table className="sensitivity-table">
                        <caption>Endpoint outputs and changes from baseline</caption>
                        <thead>
                          <tr>
                            <th scope="col">Parameter</th>
                            <th scope="col">Low output</th>
                            <th scope="col">High output</th>
                            <th scope="col">Low change</th>
                            <th scope="col">High change</th>
                          </tr>
                        </thead>
                        <tbody>
                          {result.value.effects.map((effect) => (
                            <tr key={effect.name}>
                              <th scope="row">{effect.name}</th>
                              <td>
                                {effect.lowOutput === null ? 'Undefined' : formatValue(effect.lowOutput)}
                              </td>
                              <td>
                                {effect.highOutput === null ? 'Undefined' : formatValue(effect.highOutput)}
                              </td>
                              <td>{effect.lowDelta === null ? 'Undefined' : formatValue(effect.lowDelta)}</td>
                              <td>
                                {effect.highDelta === null ? 'Undefined' : formatValue(effect.highDelta)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )
            )}
            <p className="sensitivity-limit">
              One parameter varies at a time while all others stay at base. This does not model interactions,
              uncertainty distributions, or values outside the chosen bounds.
            </p>
          </>
        )}
      </div>
    </Modal>
  )
}
