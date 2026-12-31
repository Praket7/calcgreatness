import { useMemo, useState } from 'react'
import { WandSparkles } from 'lucide-react'
import { fitSmoothingSpline, selectSmoothingByCrossValidation, type CurvePoint } from '../lib/smoothingSpline'

const examples = {
  'Noisy sine': [
    [0, 0.08],
    [0.5, 0.46],
    [1, 0.79],
    [1.5, 0.92],
    [2, 0.88],
    [2.5, 0.62],
    [3, 0.13],
    [3.5, -0.37],
    [4, -0.78],
    [4.5, -0.94],
    [5, -0.91],
    [5.5, -0.62],
    [6, -0.2],
  ] as CurvePoint[],
  Quadratic: [
    [-2, 4],
    [-1.5, 2.25],
    [-1, 1],
    [-0.5, 0.25],
    [0, 0],
    [0.5, 0.25],
    [1, 1],
    [1.5, 2.25],
    [2, 4],
  ] as CurvePoint[],
  Exponential: [
    [0, 1],
    [0.25, 1.28],
    [0.5, 1.65],
    [0.75, 2.12],
    [1, 2.72],
    [1.25, 3.49],
    [1.5, 4.48],
    [1.75, 5.75],
    [2, 7.39],
  ] as CurvePoint[],
}
type ExampleName = keyof typeof examples
const serialize = (points: CurvePoint[]) => points.map(([x, y]) => `${x}, ${y}`).join('\n')

function parsePoints(text: string): CurvePoint[] {
  const points = text
    .split(/\n|;/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const values = line.split(/[\s,\t]+/).filter(Boolean)
      if (values.length !== 2 || values.some((value) => !Number.isFinite(Number(value))))
        throw new Error(`Row ${index + 1}: enter two finite numbers as x, y.`)
      return [Number(values[0]), Number(values[1])] as CurvePoint
    })
  if (points.length < 3) throw new Error('Enter at least 3 points to fit a spline.')
  if (points.length > 200) throw new Error('This tool supports at most 200 points.')
  return points
}

function CurveChart({ points, curve }: { points: CurvePoint[]; curve: CurvePoint[] }) {
  const width = 760,
    height = 310,
    pad = { left: 52, right: 18, top: 18, bottom: 34 }
  const xmin = points[0][0],
    xmax = points.at(-1)![0]
  const values = [...points.map(([, y]) => y), ...curve.map(([, y]) => y)]
  const spread = Math.max(...values) - Math.min(...values) || 1
  const ymin = Math.min(...values) - spread * 0.1,
    ymax = Math.max(...values) + spread * 0.1
  const sx = (x: number) => pad.left + ((x - xmin) / (xmax - xmin)) * (width - pad.left - pad.right)
  const sy = (y: number) => pad.top + ((ymax - y) / (ymax - ymin)) * (height - pad.top - pad.bottom)
  const path = curve.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x).toFixed(2)},${sy(y).toFixed(2)}`).join(' ')
  return (
    <svg
      className="cf-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-labelledby="cf-chart-title cf-chart-description"
    >
      <title id="cf-chart-title">Data points and fitted smoothing spline</title>
      <desc id="cf-chart-description">
        The spline is drawn only between x = {xmin} and x = {xmax}. Circles mark the {points.length} observed
        data points.
      </desc>
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t} className="cf-grid">
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={pad.top + t * (height - pad.top - pad.bottom)}
            y2={pad.top + t * (height - pad.top - pad.bottom)}
          />
          <line
            y1={pad.top}
            y2={height - pad.bottom}
            x1={pad.left + t * (width - pad.left - pad.right)}
            x2={pad.left + t * (width - pad.left - pad.right)}
          />
        </g>
      ))}
      <path className="cf-curve" d={path} />
      {points.map(([x, y], i) => (
        <circle key={`${x}-${i}`} className="cf-point" cx={sx(x)} cy={sy(y)} r="4" />
      ))}
      <text className="cf-tick" x={pad.left} y={height - 8}>
        {xmin.toPrecision(4)}
      </text>
      <text className="cf-tick" x={width - pad.right} y={height - 8} textAnchor="end">
        {xmax.toPrecision(4)}
      </text>
      <text className="cf-tick" x={pad.left - 8} y={pad.top + 4} textAnchor="end">
        {ymax.toPrecision(4)}
      </text>
      <text className="cf-tick" x={pad.left - 8} y={height - pad.bottom + 4} textAnchor="end">
        {ymin.toPrecision(4)}
      </text>
    </svg>
  )
}

export function CurveFitWorkbench() {
  const [example, setExample] = useState<ExampleName>('Noisy sine')
  const [raw, setRaw] = useState(() => serialize(examples['Noisy sine']))
  const [logLambda, setLogLambda] = useState(-1)
  const [auto, setAuto] = useState(true)
  const [error, setError] = useState('')
  const calculation = useMemo(() => {
    try {
      const points = parsePoints(raw)
      const cv = auto ? selectSmoothingByCrossValidation(points) : null
      const lambda = cv?.lambda ?? 10 ** logLambda
      const fit = fitSmoothingSpline(points, lambda)
      const curve: CurvePoint[] = Array.from({ length: 241 }, (_, i) => {
        const x = fit.points[0][0] + ((fit.points.at(-1)![0] - fit.points[0][0]) * i) / 240
        return [x, fit.evaluate(x)]
      })
      return { fit, curve, cv, error: '' }
    } catch (reason) {
      return {
        fit: null,
        curve: [],
        cv: null,
        error: reason instanceof Error ? reason.message : 'Could not fit these points.',
      }
    }
  }, [raw, auto, logLambda])
  const updateRaw = (value: string) => {
    setRaw(value)
    setExample('' as ExampleName)
    setError('')
  }
  const useExample = (name: ExampleName) => {
    setExample(name)
    setRaw(serialize(examples[name]))
    setError('')
  }

  return (
    <section className="cf-workspace" aria-labelledby="cf-heading">
      <header className="cf-heading">
        <div>
          <h1 id="cf-heading">Constrained curve fitting</h1>
          <p>Fit a smooth curve to measured points and choose its roughness with cross validation.</p>
        </div>
        <label className="cf-example">
          Known function data
          <select value={example} onChange={(event) => useExample(event.target.value as ExampleName)}>
            {Object.keys(examples).map((name) => (
              <option key={name}>{name}</option>
            ))}
            <option value="">Custom data</option>
          </select>
        </label>
      </header>
      <div className="cf-layout">
        <section className="cf-input" aria-labelledby="cf-data-heading">
          <h2 id="cf-data-heading">Observed points</h2>
          <label className="cf-data-label" htmlFor="cf-data">
            One x, y pair per line
          </label>
          <textarea
            id="cf-data"
            spellCheck={false}
            value={raw}
            onChange={(event) => updateRaw(event.target.value)}
            aria-describedby="cf-data-help"
          />
          <p id="cf-data-help" className="cf-help">
            Use finite numbers separated by a comma or space. x values must be distinct.
          </p>
          <fieldset className="cf-smoothing">
            <legend>Smoothing strength</legend>
            <label className="cf-auto">
              <input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} />{' '}
              Choose by leave one out cross validation
            </label>
            <label htmlFor="cf-lambda">
              Manual λ: {auto ? 'selected automatically' : (10 ** logLambda).toExponential(1)}
            </label>
            <input
              id="cf-lambda"
              type="range"
              min="-6"
              max="4"
              step="0.1"
              value={logLambda}
              disabled={auto}
              onChange={(event) => {
                setLogLambda(Number(event.target.value))
                setAuto(false)
              }}
            />
            <div className="cf-range-labels">
              <span>Closer to interpolation</span>
              <span>Smoother fit</span>
            </div>
          </fieldset>
          <p className="cf-boundary">
            <strong>Boundary conditions:</strong> natural cubic ends (zero second derivative). The curve is
            defined only from the smallest to largest observed x; no extrapolation is returned.
          </p>
        </section>
        <section className="cf-result" aria-labelledby="cf-result-heading">
          <div className="cf-result-head">
            <div>
              <h2 id="cf-result-heading">Smoothing spline</h2>
              <p>Natural cubic spline over the observed interval</p>
            </div>
            <span className="cf-legend">
              <i /> Fitted curve <b /> Data
            </span>
          </div>
          {calculation.error ? (
            <p className="cf-error" role="alert">
              {calculation.error}
            </p>
          ) : (
            calculation.fit && (
              <>
                <CurveChart points={calculation.fit.points} curve={calculation.curve} />
                <div className="cf-metrics" role="status" aria-live="polite">
                  <span>
                    λ <strong>{calculation.fit.lambda.toPrecision(3)}</strong>
                  </span>
                  <span>
                    Data RMSE <strong>{calculation.fit.rmse.toPrecision(4)}</strong>
                  </span>
                  {calculation.cv ? (
                    <span>
                      LOO CV RMSE <strong>{calculation.cv.score.toPrecision(4)}</strong>
                    </span>
                  ) : null}
                  <span>
                    Points <strong>{calculation.fit.points.length}</strong>
                  </span>
                </div>
                {calculation.cv && (
                  <details className="cf-cv">
                    <summary>
                      <WandSparkles size={15} aria-hidden="true" /> Cross validation scores
                    </summary>
                    <div>
                      {calculation.cv.candidates.map((candidate) => (
                        <span key={candidate.lambda}>
                          λ {candidate.lambda.toExponential(0)}: {candidate.score.toPrecision(3)}
                        </span>
                      ))}
                    </div>
                  </details>
                )}
              </>
            )
          )}
        </section>
      </div>
      <p className="cf-limit">
        <strong>Numerical scope:</strong> λ is selected from 12 fixed candidates; cross validation supports up
        to 40 points, while manual fitting supports up to 200. Leave one out endpoint scores use the nearest
        training spline segment extended to the held out x; the final curve itself is never evaluated outside
        the observed interval. CV estimates predictive error for this dataset, not a confidence interval. The
        fit is unconstrained in y and can overshoot between points; it does not enforce monotonicity or
        bounds.
      </p>
    </section>
  )
}
