import { useMemo, useState } from 'react'
import { ChartNoAxesCombined, Plus, Trash2 } from 'lucide-react'
import { approximate, type ApproximationMethod, type DataPoint } from '../lib/approximation'
import { fitHuberPolynomial, fitWeightedPolynomial, regressionExpression } from '../lib/regression'
import { fitConstrainedPolynomial } from '../lib/constrainedRegression'
import { fitNonlinear, nonlinearExpression, type NonlinearParameter } from '../lib/nonlinearRegression'
import { newRow, type Row, type TablePoint } from '../lib/types'
import { MAX_TABLE_POINTS } from '../lib/workspace'
import { Modal } from './Modal'
import { TimeSeriesAnalysis } from './TimeSeriesAnalysis'

const WIDTH = 560,
  HEIGHT = 190
const format = (value: number) => Number(value.toPrecision(5)).toString()
const REGRESSION_EXAMPLE: TablePoint[] = [
  { x: '-4', y: '-7.1', weight: '1' },
  { x: '-3', y: '-4.9', weight: '1' },
  { x: '-2', y: '-3.2', weight: '1' },
  { x: '-1', y: '-0.8', weight: '1' },
  { x: '0', y: '1.1', weight: '1' },
  { x: '1', y: '3.2', weight: '1' },
  { x: '2', y: '4.8', weight: '1' },
  { x: '3', y: '7.1', weight: '1' },
  { x: '4', y: '17.5', weight: '1' },
  { x: '5', y: '11.2', weight: '1' },
]

function chartBounds(points: DataPoint[], values: number[]) {
  const xs = points.map(([x]) => x),
    ys = [...points.map(([, y]) => y), ...values].filter(Number.isFinite)
  const xMin = Math.min(...xs),
    xMax = Math.max(...xs),
    yMin = Math.min(...ys),
    yMax = Math.max(...ys)
  const xPad = xMax === xMin ? 1 : (xMax - xMin) * 0.06
  const yPad = yMax === yMin ? 1 : (yMax - yMin) * 0.12
  return { xMin: xMin - xPad, xMax: xMax + xPad, yMin: yMin - yPad, yMax: yMax + yPad }
}

function ApproximationPlot({
  points,
  evaluate,
  label,
  flags = [],
}: {
  points: DataPoint[]
  evaluate: (x: number) => number
  label: string
  flags?: boolean[]
}) {
  const curve = Array.from({ length: 181 }, (_, i) => {
    const x = points[0][0] + ((points.at(-1)![0] - points[0][0]) * i) / 180
    return [x, evaluate(x)] as DataPoint
  }).filter(([, y]) => Number.isFinite(y))
  const bounds = chartBounds(
    points,
    curve.map(([, y]) => y),
  )
  const px = (x: number) => 38 + ((x - bounds.xMin) / (bounds.xMax - bounds.xMin)) * (WIDTH - 52)
  const py = (y: number) => 12 + ((bounds.yMax - y) / (bounds.yMax - bounds.yMin)) * (HEIGHT - 38)
  return (
    <svg
      className="approximation-plot"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`${label} curve with ${points.length} data points`}
    >
      {[0, 0.5, 1].map((t, index) => (
        <g key={index}>
          <line
            x1="38"
            x2={WIDTH - 14}
            y1={12 + t * (HEIGHT - 38)}
            y2={12 + t * (HEIGHT - 38)}
            className="approx-grid"
          />
          <text x="32" y={16 + t * (HEIGHT - 38)} textAnchor="end">
            {format(bounds.yMax - t * (bounds.yMax - bounds.yMin))}
          </text>
        </g>
      ))}
      <line x1="38" x2={WIDTH - 14} y1={HEIGHT - 26} y2={HEIGHT - 26} className="approx-axis" />
      <polyline
        points={curve.map(([x, y]) => `${px(x)},${py(y)}`).join(' ')}
        fill="none"
        stroke="#6254db"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {points.map(([x, y], index) => (
        <circle
          key={index}
          cx={px(x)}
          cy={py(y)}
          r={flags[index] ? 5 : 4}
          fill={flags[index] ? '#fff4e5' : 'white'}
          stroke={flags[index] ? '#a95c08' : '#087f73'}
          strokeWidth="2"
        />
      ))}
      <text x="38" y={HEIGHT - 7}>
        {format(points[0][0])}
      </text>
      <text x={WIDTH - 14} y={HEIGHT - 7} textAnchor="end">
        x · {format(points.at(-1)![0])}
      </text>
    </svg>
  )
}

function ResidualPlot({ residuals }: { residuals: DataPoint[] }) {
  const max = Math.max(1e-12, ...residuals.map(([, y]) => Math.abs(y)))
  const zero = 94,
    scale = 67 / max,
    xmin = Math.min(...residuals.map(([x]) => x)),
    xmax = Math.max(...residuals.map(([x]) => x))
  const px = (x: number) =>
    residuals.length < 2 || xmin === xmax ? WIDTH / 2 : 44 + ((x - xmin) / (xmax - xmin)) * (WIDTH - 64)
  return (
    <svg
      className="approximation-plot"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Residual plot with ${residuals.length} residuals`}
    >
      <line x1="38" x2={WIDTH - 14} y1={zero} y2={zero} className="approx-axis" />
      {residuals.map(([x, y], index) => {
        const xPosition = px(x)
        const py = zero - y * scale
        return (
          <g key={index}>
            <line x1={xPosition} x2={xPosition} y1={zero} y2={py} stroke="#c7c9d4" />
            <circle cx={xPosition} cy={py} r="4" fill={Math.abs(y) < max * 0.035 ? '#087f73' : '#d07724'} />
          </g>
        )
      })}
      <text x="32" y="25" textAnchor="end">
        {format(max)}
      </text>
      <text x="32" y={HEIGHT - 34} textAnchor="end">
        {format(-max)}
      </text>
      <text x="38" y={HEIGHT - 7}>
        x = {format(xmin)}
      </text>
      <text x={WIDTH - 14} y={HEIGHT - 7} textAnchor="end">
        x = {format(xmax)} · residual
      </text>
    </svg>
  )
}

export function DataAnalysis({
  rows,
  onUpdate,
  onAdd,
  onClose,
}: {
  rows: Row[]
  onUpdate: (id: string, points: TablePoint[]) => void
  onAdd: (row: Row) => void
  onClose: () => void
}) {
  const datasets = rows.filter((row) => row.kind === 'table')
  const [datasetId, setDatasetId] = useState(datasets[0]?.id ?? '')
  const [method, setMethod] = useState<ApproximationMethod>('least-squares')
  const [degree, setDegree] = useState(1)
  const [fitMode, setFitMode] = useState<'weighted' | 'huber' | 'constrained'>('huber')
  const [constraintsText, setConstraintsText] = useState('1, 0 = 0')
  const [nonlinear, setNonlinear] = useState(false)
  const [analysisView, setAnalysisView] = useState<'fit' | 'series'>('fit')
  const dataset = datasets.find((row) => row.id === datasetId) ?? datasets[0]
  const points = (dataset?.points ?? [])
    .filter((point) => point.x.trim() && point.y.trim())
    .map((point) => [Number(point.x), Number(point.y)] as DataPoint)
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
  const pointWeights = (dataset?.points ?? [])
    .filter((point) => point.x.trim() && point.y.trim())
    .map(
      (point) => [Number(point.x), Number(point.y), point.weight?.trim() ? Number(point.weight) : 1] as const,
    )
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    .map(([, , weight]) => weight)
  const fit = useMemo(() => {
    if (!dataset) return { error: 'Add a table to the graph to begin.' }
    try {
      if (method === 'least-squares') {
        if (fitMode === 'constrained') {
          const constraints = constraintsText
            .split(/\n|;/)
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line, index) => {
              const parts = line.split('=')
              if (parts.length !== 2)
                throw new Error(`Constraint row ${index + 1}: enter coefficients = value.`)
              const coefficients = parts[0]
                  .split(/[\s,]+/)
                  .filter(Boolean)
                  .map(Number),
                value = Number(parts[1].trim())
              if (
                coefficients.length !== degree + 1 ||
                !Number.isFinite(value) ||
                coefficients.some((item) => !Number.isFinite(item))
              )
                throw new Error(
                  `Constraint row ${index + 1}: enter ${degree + 1} finite coefficients and one finite value.`,
                )
              return { coefficients, value }
            })
          const regression = fitConstrainedPolynomial(points, degree, constraints, pointWeights)
          const evaluate = (x: number) =>
            regression.coefficients.reduceRight(
              (value, coefficient) => value * ((x - regression.center) / regression.scale) + coefficient,
              0,
            )
          return {
            result: { method, points, evaluate, residuals: regression.residuals, regression },
            constrained: true,
          }
        }
        const robust = fitMode === 'huber' ? fitHuberPolynomial(points, degree, pointWeights) : undefined
        const regression = robust ?? fitWeightedPolynomial(points, degree, pointWeights)
        const evaluate = (x: number) =>
          regression.coefficients.reduceRight(
            (value, coefficient) => value * ((x - regression.center) / regression.scale) + coefficient,
            0,
          )
        return {
          result: {
            method,
            points,
            evaluate,
            residuals: points.map(([x, y]) => [x, y - evaluate(x)] as DataPoint),
            regression,
          },
          robust,
        }
      }
      return { result: approximate(points, method, degree) }
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Unable to fit these data.' }
    }
  }, [
    dataset,
    points.map((pair) => pair.join(',')).join(';'),
    pointWeights.join(','),
    method,
    degree,
    fitMode,
    constraintsText,
  ])
  const update = (index: number, key: 'x' | 'y' | 'weight', value: string) => {
    if (!dataset) return
    const next = [...(dataset.points ?? [])]
    next[index] = { ...next[index], [key]: value }
    onUpdate(dataset.id, next)
  }
  const addPoint = () => {
    if (dataset && (dataset.points?.length ?? 0) < MAX_TABLE_POINTS)
      onUpdate(dataset.id, [...(dataset.points ?? []), { x: '', y: '' }])
  }
  const addDataset = () => {
    const row = newRow('table', rows.length)
    setDatasetId(row.id)
    onAdd(row)
  }
  const loadExample = () => {
    const row = newRow('table', rows.length)
    row.expr = 'Robust fit example · one high point'
    row.points = REGRESSION_EXAMPLE.map((point) => ({ ...point }))
    setDatasetId(row.id)
    onAdd(row)
  }
  if (nonlinear)
    return (
      <NonlinearAnalysis
        points={points}
        datasetName={dataset?.expr || 'Dataset'}
        onClose={onClose}
        onBack={() => setNonlinear(false)}
        onAdd={onAdd}
      />
    )
  if (analysisView === 'series')
    return (
      <Modal title="Data analysis" onClose={onClose} extraWide>
        <div className="analysis-view-switch" role="group" aria-label="Data analysis view">
          <button type="button" aria-pressed="false" onClick={() => setAnalysisView('fit')}>
            Curve fitting
          </button>
          <button type="button" aria-pressed="true">
            Time series
          </button>
        </div>
        <TimeSeriesAnalysis rows={rows} onAdd={onAdd} />
      </Modal>
    )
  const addFit = () => {
    if (!fit.result || !dataset) return
    if (method !== 'least-squares' || !fit.result.regression) return
    const expression = regressionExpression(fit.result.regression)
    onAdd({
      id: crypto.randomUUID(),
      kind: 'expression',
      latex: expression,
      expr: expression,
      color: '#6042a6',
      visible: true,
    })
  }
  const addResiduals = () => {
    if (!fit.result || !dataset) return
    onAdd({
      id: crypto.randomUUID(),
      kind: 'table',
      latex: '',
      expr: `${dataset.expr || 'Dataset'} residuals`,
      color: '#008d9c',
      visible: true,
      points: fit.result.residuals.map(([x, y]) => ({ x: format(x), y: format(y) })),
    })
  }
  const summary =
    method === 'least-squares' && fit.result?.regression
      ? `R² ${fit.result.regression.rSquared.toFixed(5)} · degree ${degree}`
      : method === 'interpolation'
        ? `Degree ${Math.max(0, points.length - 1)} polynomial · exact at each point`
        : `${Math.max(0, points.length - 1)} cubic segment${points.length === 2 ? '' : 's'} · natural endpoints`

  return (
    <Modal title="Data analysis" onClose={onClose} extraWide>
      <div className="analysis-view-switch" role="group" aria-label="Data analysis view">
        <button type="button" aria-pressed="true">
          Curve fitting
        </button>
        <button type="button" aria-pressed="false" onClick={() => setAnalysisView('series')}>
          Time series
        </button>
      </div>
      <div className="approximation-workspace">
        <div className="approximation-controls">
          <label>
            Dataset
            <select
              aria-label="Dataset"
              value={dataset?.id ?? ''}
              onChange={(event) => setDatasetId(event.target.value)}
            >
              {!datasets.length && <option value="">No datasets</option>}
              {datasets.map((row, index) => (
                <option key={row.id} value={row.id}>
                  {row.expr || `Dataset ${index + 1}`}
                </option>
              ))}
            </select>
          </label>
          <label>
            Method
            <select
              aria-label="Approximation method"
              value={method}
              onChange={(event) => setMethod(event.target.value as ApproximationMethod)}
            >
              <option value="interpolation">Polynomial interpolation</option>
              <option value="spline">Natural cubic spline</option>
              <option value="least-squares">Least squares</option>
            </select>
          </label>
          {method === 'least-squares' && (
            <label>
              Polynomial degree
              <select
                aria-label="Polynomial degree"
                value={degree}
                onChange={(event) => setDegree(Number(event.target.value))}
              >
                {[1, 2, 3, 4, 5, 6].map((value) => (
                  <option key={value} value={value}>
                    {value}
                    {value === 1 ? ' (linear)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {method === 'least-squares' && (
          <div className="regression-mode-row">
            <label>
              Fit method
              <select
                aria-label="Regression fit method"
                value={fitMode}
                onChange={(event) => setFitMode(event.target.value as 'weighted' | 'huber' | 'constrained')}
              >
                <option value="huber">Huber robust</option>
                <option value="weighted">Weighted least squares</option>
                <option value="constrained">Equality-constrained</option>
              </select>
            </label>
            <p>
              Weights are relative influence values: 1 is standard, 0 excludes a point, and larger values
              increase influence.
            </p>
          </div>
        )}
        {method === 'least-squares' && fitMode === 'constrained' && (
          <section className="constrained-editor" aria-labelledby="constraint-heading">
            <label id="constraint-heading" htmlFor="regression-constraints">
              Coefficient equalities
            </label>
            <textarea
              id="regression-constraints"
              value={constraintsText}
              onChange={(event) => setConstraintsText(event.target.value)}
              aria-describedby="constraint-help"
              spellCheck={false}
            />
            <p id="constraint-help">
              One row per equality: <code>c₀, c₁, …, c{degree} = value</code> in the normalized basis t = (x −
              center) / scale. Example: <code>1, 0 = 0</code> fixes the fitted value at the data center to
              zero.
            </p>
          </section>
        )}
        <button type="button" className="nonlinear-switch" onClick={() => setNonlinear(true)}>
          Fit a nonlinear model
        </button>
        {!dataset && (
          <div className="approximation-empty">
            <p>Add a data table to fit a curve.</p>
            <div>
              <button className="primary-button" onClick={addDataset}>
                <Plus size={15} /> Create data table
              </button>
              <button className="secondary-button" onClick={loadExample}>
                Load reproducible example
              </button>
            </div>
          </div>
        )}
        {dataset && (
          <button type="button" className="example-link" onClick={loadExample}>
            Add reproducible outlier example
          </button>
        )}
        {dataset && (
          <section className="approximation-data" aria-label="Editable dataset">
            <div className="approximation-data-heading">
              <strong>{dataset.expr || 'Dataset'}</strong>
              <span>{points.length} finite points</span>
            </div>
            <div className="approximation-table-wrap">
              <div className={`approximation-table-head${method === 'least-squares' ? ' has-weight' : ''}`}>
                <span>x</span>
                <span>y</span>
                {method === 'least-squares' && <span>Weight</span>}
                <span className="sr-only">Actions</span>
              </div>
              {(dataset.points ?? []).map((point, index) => (
                <div
                  className={`approximation-table-row${method === 'least-squares' ? ' has-weight' : ''}`}
                  key={index}
                >
                  <input
                    aria-label={`Dataset x row ${index + 1}`}
                    inputMode="decimal"
                    value={point.x}
                    onChange={(event) => update(index, 'x', event.target.value)}
                  />
                  <input
                    aria-label={`Dataset y row ${index + 1}`}
                    inputMode="decimal"
                    value={point.y}
                    onChange={(event) => update(index, 'y', event.target.value)}
                  />
                  {method === 'least-squares' && (
                    <input
                      aria-label={`Dataset weight row ${index + 1}`}
                      inputMode="decimal"
                      value={point.weight ?? '1'}
                      onChange={(event) => update(index, 'weight', event.target.value)}
                    />
                  )}
                  <button
                    className="icon-button"
                    aria-label={`Remove data point ${index + 1}`}
                    onClick={() =>
                      onUpdate(
                        dataset.id,
                        (dataset.points ?? []).filter((_, i) => i !== index),
                      )
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              <button
                className="add-point"
                disabled={(dataset.points?.length ?? 0) >= MAX_TABLE_POINTS}
                onClick={addPoint}
              >
                <Plus size={14} /> Add point
              </button>
            </div>
          </section>
        )}
        {!fit.result ? (
          <div className="lab-error" role="alert">
            {fit.error ?? 'Unable to fit these data.'}
          </div>
        ) : (
          <>
            <div className="approximation-summary" aria-live="polite">
              <strong>{summary}</strong>
              {fit.result.regression && <code>{regressionExpression(fit.result.regression)}</code>}
              <span>{fit.result.residuals.length} residuals</span>
            </div>
            {fit.robust && (
              <section className="robust-diagnostics" aria-label="Robust regression diagnostics">
                <strong>
                  {fit.robust.outlierFlags.filter(Boolean).length} point
                  {fit.robust.outlierFlags.filter(Boolean).length === 1 ? '' : 's'} flagged for review
                </strong>
                <span>
                  Huber scale {format(fit.robust.robustScale)} ·{' '}
                  {fit.robust.converged
                    ? `converged in ${fit.robust.iterations} iterations`
                    : `stopped after ${fit.robust.iterations} iterations`}
                </span>
                <p>
                  Flags mark |residual − median residual| / robust scale &gt; 1.345. They are screening cues,
                  not proof that a measurement is wrong.
                </p>
              </section>
            )}
            {fit.constrained && (
              <section className="robust-diagnostics" aria-label="Constrained fit diagnostics">
                <strong>{fit.result.regression.constraintRank} independent equality constraints</strong>
                <span>
                  Rank {fit.result.regression.designRank} · {fit.result.regression.degreesOfFreedom} residual
                  degrees of freedom · weighted SSE {format(fit.result.regression.weightedSse)}
                </span>
              </section>
            )}
            <div className="approximation-plots">
              <section className="approximation-chart-panel">
                <h3>Data and approximation</h3>
                <p>Curve is evaluated over the data range. Amber points are flagged for review.</p>
                <ApproximationPlot
                  points={fit.result.points}
                  evaluate={fit.result.evaluate}
                  flags={fit.robust?.outlierFlags}
                  label={
                    method === 'spline'
                      ? 'Natural cubic spline'
                      : method === 'interpolation'
                        ? 'Polynomial interpolation'
                        : 'Least squares'
                  }
                />
              </section>
              <section className="approximation-chart-panel">
                <h3>{method === 'least-squares' ? 'Weighted residuals' : 'Approximation error'}</h3>
                <p>
                  {fit.robust
                    ? 'Residual × square root of final Huber and user weight.'
                    : method === 'least-squares'
                      ? 'Residual × square root of the user weight.'
                      : 'Observed y minus estimated y at each data point.'}
                </p>
                <ResidualPlot
                  residuals={
                    method === 'least-squares'
                      ? fit.result.residuals.map(
                          ([x, residual], index) =>
                            [
                              x,
                              residual *
                                Math.sqrt(
                                  fit.robust?.robustWeights[index] ??
                                    fit.result.regression?.weights[index] ??
                                    1,
                                ),
                            ] as DataPoint,
                        )
                      : fit.result.residuals
                  }
                />
              </section>
            </div>
            <details className="approximation-residual-table">
              <summary>Residual values</summary>
              <div>
                <table>
                  <thead>
                    <tr>
                      <th>x</th>
                      <th>Residual</th>
                      {method === 'least-squares' && (
                        <>
                          <th>{fit.robust ? 'Final weight' : 'Weight'}</th>
                          <th>Weighted residual</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {fit.result.residuals.map(([x, residual], index) => (
                      <tr key={index}>
                        <td>{format(x)}</td>
                        <td>{format(residual)}</td>
                        {method === 'least-squares' && (
                          <>
                            <td>
                              {format(
                                fit.robust?.robustWeights[index] ??
                                  fit.result.regression?.weights[index] ??
                                  1,
                              )}
                            </td>
                            <td>
                              {format(
                                residual *
                                  Math.sqrt(
                                    fit.robust?.robustWeights[index] ??
                                      fit.result.regression?.weights[index] ??
                                      1,
                                  ),
                              )}
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <div className="approximation-actions">
              {method === 'least-squares' && (
                <button className="primary-button" onClick={addFit}>
                  <ChartNoAxesCombined size={16} /> Add fit to graph
                </button>
              )}
              <button
                className={method === 'least-squares' ? 'secondary-button' : 'primary-button'}
                onClick={addResiduals}
              >
                Add errors to graph
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}

function NonlinearAnalysis({
  points,
  datasetName,
  onClose,
  onBack,
  onAdd,
}: {
  points: DataPoint[]
  datasetName: string
  onClose: () => void
  onBack: () => void
  onAdd: (row: Row) => void
}) {
  const [model, setModel] = useState('p1*exp(-p2*x)+p3')
  const [params, setParams] = useState<NonlinearParameter[]>([
    { name: 'p1', initial: 1, lower: -1000, upper: 1000 },
    { name: 'p2', initial: 0.2, lower: -1000, upper: 1000 },
    { name: 'p3', initial: 0, lower: -1000, upper: 1000 },
  ])
  const [count, setCount] = useState(3)
  const parsed = params.slice(0, count)
  const fit = useMemo(() => {
    try {
      return { result: fitNonlinear(points, model, parsed) }
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Unable to fit this model.' }
    }
  }, [
    points.map((point) => point.join(',')).join(';'),
    model,
    parsed.map((p) => `${p.initial},${p.lower},${p.upper}`).join(';'),
  ])
  const change = (index: number, key: 'initial' | 'lower' | 'upper', value: string) =>
    setParams((current) =>
      current.map((p, i) => (i === index ? { ...p, [key]: value.trim() === '' ? NaN : Number(value) } : p)),
    )
  const addFit = () => {
    if (!fit.result) return
    try {
      const expression = nonlinearExpression(model, fit.result.parameters)
      onAdd({
        id: crypto.randomUUID(),
        kind: 'expression',
        latex: expression,
        expr: expression,
        color: '#6042a6',
        visible: true,
      })
    } catch {
      /* The fit expression is shown in the alert before graph insertion. */
    }
  }
  const addResiduals = () => {
    if (!fit.result) return
    onAdd({
      id: crypto.randomUUID(),
      kind: 'table',
      latex: '',
      expr: `${datasetName} nonlinear residuals`,
      color: '#008d9c',
      visible: true,
      points: fit.result.residuals.map(([x, y]) => ({ x: format(x), y: format(y) })),
    })
  }
  return (
    <Modal title="Nonlinear least squares" onClose={onClose} extraWide>
      <div className="approximation-workspace nonlinear-workspace">
        <button type="button" className="nonlinear-switch" onClick={onBack}>
          ← Back to interpolation & approximation
        </button>
        <label className="nonlinear-model">
          Model <span>Use x and parameters p1…p6</span>
          <input
            value={model}
            onChange={(event) => setModel(event.target.value)}
            aria-label="Nonlinear model expression"
            spellCheck={false}
          />
        </label>
        <label className="nonlinear-count">
          Number of parameters
          <select value={count} onChange={(event) => setCount(Number(event.target.value))}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="nonlinear-parameters" role="group" aria-label="Parameter starting values and bounds">
          <div className="nonlinear-parameter-head">
            <span>Parameter</span>
            <span>Start</span>
            <span>Lower bound</span>
            <span>Upper bound</span>
          </div>
          {parsed.map((p, index) => (
            <div className="nonlinear-parameter-row" key={p.name}>
              <strong>{p.name}</strong>
              {(['initial', 'lower', 'upper'] as const).map((key) => (
                <label key={key}>
                  <span className="sr-only">
                    {p.name} {key === 'initial' ? 'starting value' : `${key} bound`}
                  </span>
                  <input
                    inputMode="decimal"
                    type="number"
                    value={Number.isFinite(p[key]) ? p[key] : ''}
                    onChange={(event) => change(index, key, event.target.value)}
                  />
                </label>
              ))}
            </div>
          ))}
        </div>
        <p className="nonlinear-help">
          Example: <code>p1*exp(-p2*x)+p3</code>. Bounds and starting values must be finite; a good starting
          value can matter for nonlinear fits.
        </p>
        {!fit.result ? (
          <div className="lab-error" role="alert">
            {fit.error}
          </div>
        ) : (
          <>
            <div className="approximation-summary" aria-live="polite">
              <strong>
                {fit.result.converged ? 'Converged' : 'Stopped before convergence'} · R²{' '}
                {fit.result.rSquared.toPrecision(5)}
              </strong>
              <code>
                {fit.result.names
                  .map((name, i) => `${name}=${format(fit.result!.parameters[i])}`)
                  .join(' · ')}
              </code>
              <span>
                RMSE {fit.result.rmse.toPrecision(4)} · {fit.result.iterations} iterations
              </span>
            </div>
            <div className="approximation-plots">
              <section className="approximation-chart-panel">
                <h3>Data and fitted model</h3>
                <p>
                  {points.length} observed points · {fit.result.names.length} fitted parameters
                </p>
                <ApproximationPlot
                  points={fit.result.predictions}
                  evaluate={fit.result.evaluate}
                  label="Nonlinear least-squares fit"
                />
              </section>
              <section className="approximation-chart-panel">
                <h3>Residuals</h3>
                <p>Observed y minus model estimate; inspect for structure and changing spread.</p>
                <ResidualPlot residuals={fit.result.residuals} />
              </section>
            </div>
            <div className="nonlinear-diagnostics">
              <strong>Residual sum of squares: {fit.result.sse.toPrecision(5)}</strong>
              <span>Residual degrees of freedom: {fit.result.degreesOfFreedom}</span>
              <span>
                Local standard errors:{' '}
                {fit.result.standardErrors
                  .map(
                    (value, i) =>
                      `${fit.result!.names[i]} ${value == null ? 'unavailable' : value.toPrecision(4)}`,
                  )
                  .join(' · ')}
              </span>
            </div>
            <p className="nonlinear-caveat">
              Uncertainty is a local linear approximation from the Jacobian and residual variance. It assumes
              an appropriate model and independent, similarly distributed errors; it does not include
              model-selection or measurement uncertainty. Rank deficiency, an active bound, or no residual
              degrees of freedom makes standard errors unavailable. R² alone does not establish model quality.
            </p>
            <details className="approximation-residual-table">
              <summary>Residual values</summary>
              <div>
                <table>
                  <thead>
                    <tr>
                      <th>x</th>
                      <th>Residual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fit.result.residuals.map(([x, residual], i) => (
                      <tr key={i}>
                        <td>{format(x)}</td>
                        <td>{format(residual)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <div className="approximation-actions">
              <button className="primary-button" onClick={addFit}>
                <ChartNoAxesCombined size={16} /> Add fit to graph
              </button>
              <button className="secondary-button" onClick={addResiduals}>
                Add residuals to graph
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
