import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { analyzeTimeSeries, type ForecastMethod } from '../lib/timeSeries'
import { newRow, type Row } from '../lib/types'

const methodNames: Record<ForecastMethod, string> = { naive: 'Naive', mean: 'Mean', drift: 'Drift' }
const format = (value: number) => Number(value.toPrecision(5)).toString()
const SAMPLE = [
  18, 21, 20, 24, 22, 25, 23, 28, 27, 29, 28, 32, 30, 33, 31, 35, 34, 37, 35, 39, 38, 40, 39, 43, 41, 44, 43,
  47, 45, 48, 47, 51,
]

function SeriesChart({
  values,
  forecasts,
  testCount,
  horizon,
}: {
  values: number[]
  forecasts: ReturnType<typeof analyzeTimeSeries>['forecasts']
  testCount: number
  horizon: number
}) {
  const width = 680,
    height = 220,
    left = 38,
    right = 12,
    top = 15,
    bottom = 25
  const all = [...values, ...Object.values(forecasts).flat()]
  const low = Math.min(...all),
    high = Math.max(...all),
    span = Math.max(high - low, Math.abs(high) * 1e-6, 1e-9)
  const count = values.length + horizon
  const px = (index: number) => left + (index / Math.max(1, count - 1)) * (width - left - right)
  const py = (value: number) => top + ((high - value) / span) * (height - top - bottom)
  const line = (items: number[], offset: number) =>
    items.map((value, index) => `${px(index + offset)},${py(value)}`).join(' ')
  return (
    <svg
      className="ts-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Observed series of ${values.length} points and three baseline forecasts for ${horizon} future steps`}
    >
      {[0, 0.5, 1].map((fraction, index) => (
        <g key={index}>
          <line
            x1={left}
            x2={width - right}
            y1={top + fraction * (height - top - bottom)}
            y2={top + fraction * (height - top - bottom)}
            className="ts-grid"
          />
          <text x={left - 6} y={top + fraction * (height - top - bottom) + 3} textAnchor="end">
            {format(high - fraction * span)}
          </text>
        </g>
      ))}
      <line
        x1={px(values.length - testCount)}
        x2={px(values.length - testCount)}
        y1={top}
        y2={height - bottom}
        className="ts-split"
      />
      <polyline
        points={line(values, 0)}
        fill="none"
        stroke="#6254db"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {(['naive', 'mean', 'drift'] as ForecastMethod[]).map((method) => (
        <polyline
          key={method}
          points={line([values.at(-1)!, ...forecasts[method]], values.length - 1)}
          fill="none"
          stroke={method === 'naive' ? '#087f73' : method === 'mean' ? '#b56a14' : '#426da8'}
          strokeWidth="1.7"
          strokeDasharray="5 4"
        />
      ))}
      <text x={left} y={height - 5}>
        Observed
      </text>
      <text x={px(values.length - testCount) + 5} y={top + 12}>
        Validation starts
      </text>
      <text x={width - right} y={height - 5} textAnchor="end">
        Future →
      </text>
    </svg>
  )
}

function AcfChart({ values, confidence }: { values: number[]; confidence: number }) {
  const width = 680,
    height = 190,
    center = 85,
    left = 38,
    right = 12
  const plotWidth = width - left - right,
    step = plotWidth / values.length,
    scale = 62
  return (
    <svg
      className="ts-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Detrended autocorrelation for lags zero through ${values.length - 1}; approximate 95 percent reference bounds are plus and minus ${confidence.toPrecision(3)}`}
    >
      <line x1={left} x2={width - right} y1={center} y2={center} className="ts-axis" />
      <line
        x1={left}
        x2={width - right}
        y1={center - confidence * scale}
        y2={center - confidence * scale}
        className="ts-bound"
      />
      <line
        x1={left}
        x2={width - right}
        y1={center + confidence * scale}
        y2={center + confidence * scale}
        className="ts-bound"
      />
      {values.map((value, lag) => (
        <g key={lag}>
          <line
            x1={left + (lag + 0.5) * step}
            x2={left + (lag + 0.5) * step}
            y1={center}
            y2={center - value * scale}
            className={lag === 0 ? 'ts-bar ts-bar-zero' : 'ts-bar'}
          />
          <text x={left + (lag + 0.5) * step} y={height - 9} textAnchor="middle">
            {lag}
          </text>
        </g>
      ))}
      <text x={width - right} y="13" textAnchor="end">
        Approx. ±95% reference
      </text>
    </svg>
  )
}

export function TimeSeriesAnalysis({ rows, onAdd }: { rows: Row[]; onAdd: (row: Row) => void }) {
  const datasets = rows.filter((row) => row.kind === 'table')
  const [datasetId, setDatasetId] = useState(datasets[0]?.id ?? '')
  const [horizon, setHorizon] = useState(6)
  const [holdout, setHoldout] = useState(0.25)
  const dataset = datasets.find((row) => row.id === datasetId) ?? datasets[0]
  const points = useMemo(
    () => (dataset?.points ?? []).map((point) => ({ x: Number(point.x), y: Number(point.y) })),
    [dataset],
  )
  const analysis = useMemo(() => {
    try {
      return { result: analyzeTimeSeries(points, horizon, holdout) }
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Could not analyze this time series.' }
    }
  }, [points, horizon, holdout])
  const addExample = () => {
    const row = newRow('table', rows.length)
    row.expr = 'Monthly index · example'
    row.points = SAMPLE.map((value, index) => ({ x: String(index + 1), y: String(value) }))
    setDatasetId(row.id)
    onAdd(row)
  }
  const addForecast = () => {
    if (!analysis.result || !dataset) return
    const method = [...analysis.result.validation.scores].sort((a, b) => a.rmse - b.rmse)[0].method
    const start = Math.max(...points.map((point) => point.x))
    const pointsOut = analysis.result.forecasts[method].map((value, index) => ({
      x: format(start + analysis.result!.interval * (index + 1)),
      y: format(value),
    }))
    onAdd({
      ...newRow('table', rows.length),
      expr: `${dataset.expr || 'Series'} · ${methodNames[method]} baseline`,
      points: pointsOut,
    })
  }
  return (
    <div className="ts-workspace">
      <div className="ts-controls">
        <label>
          Series
          <select
            aria-label="Time series dataset"
            value={dataset?.id ?? ''}
            onChange={(event) => setDatasetId(event.target.value)}
          >
            {!datasets.length && <option value="">No data tables</option>}
            {datasets.map((row, index) => (
              <option key={row.id} value={row.id}>
                {row.expr || `Dataset ${index + 1}`}
              </option>
            ))}
          </select>
        </label>
        <label>
          Forecast steps
          <input
            aria-label="Forecast steps"
            type="number"
            min="1"
            max="100"
            step="1"
            value={horizon}
            onChange={(event) => setHorizon(Number(event.target.value))}
          />
        </label>
        <label>
          Validation holdout
          <select
            aria-label="Validation holdout"
            value={holdout}
            onChange={(event) => setHoldout(Number(event.target.value))}
          >
            <option value="0.15">15%</option>
            <option value="0.2">20%</option>
            <option value="0.25">25%</option>
            <option value="0.3">30%</option>
            <option value="0.35">35%</option>
            <option value="0.4">40%</option>
          </select>
        </label>
        {!datasets.length && (
          <button type="button" className="secondary-button" onClick={addExample}>
            <Plus size={15} /> Load example series
          </button>
        )}
      </div>
      <p className="ts-data-note">
        {dataset
          ? `${dataset.expr || 'Selected table'} · ${points.length} rows. Edit values in its table row on the graph.`
          : 'Choose a table from the graph or load the example series.'}
      </p>
      {analysis.error ? (
        <div className="ts-error" role="alert">
          {analysis.error}
        </div>
      ) : (
        analysis.result && (
          <>
            <section className="ts-panel" aria-labelledby="ts-plot-heading">
              <div className="ts-panel-heading">
                <div>
                  <h3 id="ts-plot-heading">Series and forecast baselines</h3>
                  <p>Linear trend is removed for each baseline, then projected back into forecast values.</p>
                </div>
                <span>Trend / unit: {format(analysis.result.trend.slope)}</span>
              </div>
              <SeriesChart
                values={points.map((point) => point.y)}
                forecasts={analysis.result.forecasts}
                testCount={analysis.result.validation.testCount}
                horizon={horizon}
              />
              <div className="ts-legend">
                <span>Observed</span>
                <span>Naive</span>
                <span>Mean</span>
                <span>Drift</span>
              </div>
            </section>
            <div className="ts-results-grid">
              <section className="ts-panel">
                <div className="ts-panel-heading">
                  <div>
                    <h3>Detrended autocorrelation</h3>
                    <p>ACF of values after removing a least-squares linear trend.</p>
                  </div>
                </div>
                <AcfChart values={analysis.result.acf} confidence={analysis.result.confidence} />
                <p className="ts-footnote">
                  Dashed bounds use ±1.96/√n as a rough reference. They are not adjusted for trend estimation
                  or multiple lag inspection.
                </p>
              </section>
              <section className="ts-panel">
                <div className="ts-panel-heading">
                  <div>
                    <h3>Chronological validation</h3>
                    <p>
                      {analysis.result.validation.trainCount} train · {analysis.result.validation.testCount}{' '}
                      later observations held out
                    </p>
                  </div>
                </div>
                <div className="ts-score-table-wrap">
                  <table className="ts-score-table">
                    <thead>
                      <tr>
                        <th scope="col">Baseline</th>
                        <th scope="col">MAE</th>
                        <th scope="col">RMSE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...analysis.result.validation.scores]
                        .sort((a, b) => a.rmse - b.rmse)
                        .map((score, index) => (
                          <tr key={score.method}>
                            <th scope="row">
                              {methodNames[score.method]}
                              {index === 0 ? ' · lowest RMSE' : ''}
                            </th>
                            <td>{format(score.mae)}</td>
                            <td>{format(score.rmse)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <button type="button" className="primary-button ts-add" onClick={addForecast}>
                  Add lowest RMSE forecast to graph
                </button>
              </section>
            </div>
            <p className="ts-caveat">
              <strong>Scope:</strong> naive, mean and drift are simple baselines. One holdout split can be
              noisy; the lowest holdout RMSE is not evidence of future accuracy. The linear detrend and
              seasonal patterns are not separately validated. Forecast intervals and uncertainty estimates are
              not provided.
            </p>
          </>
        )
      )}
    </div>
  )
}
