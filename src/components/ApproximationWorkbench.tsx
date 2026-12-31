import { useMemo, useState } from 'react'
import {
  compareInterpolants,
  REFERENCE_FUNCTIONS,
  type ApproximationComparison,
  type PolynomialApproximationResult,
  type ReferenceFunctionId,
} from '../lib/polynomialApproximation'

const WIDTH = 760
const HEIGHT = 260
const PAD = { left: 42, right: 14, top: 14, bottom: 28 }

function pathFor(points: [number, number][], min: number, max: number, yMin: number, yMax: number): string {
  const plotWidth = WIDTH - PAD.left - PAD.right,
    plotHeight = HEIGHT - PAD.top - PAD.bottom
  return points
    .map(([x, y], index) => {
      const sx = PAD.left + ((x - min) / (max - min)) * plotWidth
      const sy = PAD.top + ((yMax - y) / (yMax - yMin || 1)) * plotHeight
      return `${index === 0 ? 'M' : 'L'}${sx.toFixed(2)},${sy.toFixed(2)}`
    })
    .join(' ')
}

function ChartAxes({ min, max, yMin, yMax }: { min: number; max: number; yMin: number; yMax: number }) {
  const y = HEIGHT - PAD.bottom
  return (
    <g className="pa-axes">
      <path d={`M${PAD.left} ${PAD.top}V${y}H${WIDTH - PAD.right}`} />
      <text x={PAD.left} y={HEIGHT - 7} textAnchor="middle">
        {min.toPrecision(3)}
      </text>
      <text x={WIDTH - PAD.right} y={HEIGHT - 7} textAnchor="end">
        {max.toPrecision(3)}
      </text>
      <text x={PAD.left - 7} y={PAD.top + 4} textAnchor="end">
        {yMax.toPrecision(3)}
      </text>
      <text x={PAD.left - 7} y={y + 3} textAnchor="end">
        {yMin.toPrecision(3)}
      </text>
    </g>
  )
}

function FunctionChart({ result }: { result: PolynomialApproximationResult }) {
  const values = result.reference.evaluate
  const range = result.sampleCount
  const truth = Array.from({ length: range }, (_, index) => {
    const x =
      index === range - 1 ? result.max : result.min + ((result.max - result.min) * index) / (range - 1)
    return [x, values(x)] as [number, number]
  })
  const allY = [
    ...truth.map(([, y]) => y),
    ...result.chebyshev.sampledValues.map(([, y]) => y),
    ...result.equallySpaced.sampledValues.map(([, y]) => y),
  ]
  const yMin = Math.min(...allY),
    yMax = Math.max(...allY),
    pad = Math.max((yMax - yMin) * 0.08, Math.abs(yMax) * 0.02, 0.05)
  return (
    <svg
      className="pa-chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-labelledby="pa-function-title pa-function-desc"
      preserveAspectRatio="xMidYMid meet"
    >
      <title id="pa-function-title">Reference function and polynomial interpolants</title>
      <desc id="pa-function-desc">
        The {result.reference.label} and both interpolants on [{result.min}, {result.max}].
      </desc>
      <ChartAxes min={result.min} max={result.max} yMin={yMin - pad} yMax={yMax + pad} />
      <path className="pa-truth" d={pathFor(truth, result.min, result.max, yMin - pad, yMax + pad)} />
      <path
        className="pa-cheb"
        d={pathFor(result.chebyshev.sampledValues, result.min, result.max, yMin - pad, yMax + pad)}
      />
      <path
        className="pa-equal"
        d={pathFor(result.equallySpaced.sampledValues, result.min, result.max, yMin - pad, yMax + pad)}
      />
    </svg>
  )
}

function ErrorChart({ result }: { result: PolynomialApproximationResult }) {
  const maxError = Math.max(
    ...result.chebyshev.errors.map(([, error]) => error),
    ...result.equallySpaced.errors.map(([, error]) => error),
    1e-14,
  )
  const yMax = maxError * 1.08
  return (
    <svg
      className="pa-chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-labelledby="pa-error-title pa-error-desc"
      preserveAspectRatio="xMidYMid meet"
    >
      <title id="pa-error-title">Absolute interpolation error across the interval</title>
      <desc id="pa-error-desc">
        Absolute error for Chebyshev nodes and equally spaced nodes, sampled at {result.sampleCount} evenly
        spaced points.
      </desc>
      <ChartAxes min={result.min} max={result.max} yMin={0} yMax={yMax} />
      <path className="pa-cheb" d={pathFor(result.chebyshev.errors, result.min, result.max, 0, yMax)} />
      <path className="pa-equal" d={pathFor(result.equallySpaced.errors, result.min, result.max, 0, yMax)} />
    </svg>
  )
}

function formatError(value: number): string {
  if (value === 0) return '0'
  return value.toExponential(3)
}

function ErrorTable({ result }: { result: PolynomialApproximationResult }) {
  const rows: [string, ApproximationComparison][] = [
    ['Chebyshev nodes', result.chebyshev],
    ['Equally spaced nodes', result.equallySpaced],
  ]
  return (
    <div className="pa-table-wrap">
      <table className="pa-table">
        <caption className="sr-only">Interpolation error comparison</caption>
        <thead>
          <tr>
            <th scope="col">Node placement</th>
            <th scope="col">Maximum error</th>
            <th scope="col">RMS error</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, comparison]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{formatError(comparison.maxAbsoluteError)}</td>
              <td>{formatError(comparison.rmsError)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ApproximationWorkbench() {
  const [functionId, setFunctionId] = useState<ReferenceFunctionId>('runge')
  const [nodeCount, setNodeCount] = useState(11)
  const reference = REFERENCE_FUNCTIONS.find((item) => item.id === functionId)!
  const calculation = useMemo(() => {
    try {
      return { result: compareInterpolants(reference, nodeCount), error: '' }
    } catch (reason) {
      return {
        result: null,
        error: reason instanceof Error ? reason.message : 'Could not calculate these interpolants.',
      }
    }
  }, [reference, nodeCount])
  const { result, error } = calculation

  return (
    <section className="pa-workspace" aria-labelledby="pa-heading">
      <header className="pa-heading">
        <div>
          <h1 id="pa-heading">Polynomial approximation</h1>
          <p>See how node placement changes interpolation error across an interval.</p>
        </div>
        <label className="pa-control pa-function-select">
          Reference function
          <select
            value={functionId}
            onChange={(event) => setFunctionId(event.target.value as ReferenceFunctionId)}
          >
            {REFERENCE_FUNCTIONS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </header>
      <div className="pa-controls">
        <div className="pa-function-note">
          <span>f(x)</span>
          <code>{reference.expression}</code>
          <small>Interval [−1, 1]</small>
        </div>
        <label className="pa-control pa-count">
          Interpolation nodes <output htmlFor="pa-node-count">{nodeCount}</output>
          <input
            id="pa-node-count"
            type="range"
            min="2"
            max="24"
            step="1"
            value={nodeCount}
            onChange={(event) => setNodeCount(Number(event.target.value))}
            aria-describedby="pa-count-help"
          />
          <small id="pa-count-help">Polynomial degree: {nodeCount - 1}</small>
        </label>
      </div>
      {error && (
        <p className="pf-error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <>
          <section className="pa-section" aria-labelledby="pa-curves-heading">
            <div className="pa-section-heading">
              <div>
                <h2 id="pa-curves-heading">Function and interpolants</h2>
                <p>Both curves pass through their own {nodeCount} sampled nodes.</p>
              </div>
              <div className="pa-legend" aria-label="Chart legend">
                <span>
                  <i className="pa-swatch pa-truth-swatch" />
                  Reference
                </span>
                <span>
                  <i className="pa-swatch pa-cheb-swatch" />
                  Chebyshev nodes
                </span>
                <span>
                  <i className="pa-swatch pa-equal-swatch" />
                  Equally spaced nodes
                </span>
              </div>
            </div>
            <FunctionChart result={result} />
          </section>
          <section className="pa-section" aria-labelledby="pa-errors-heading">
            <div className="pa-section-heading">
              <div>
                <h2 id="pa-errors-heading">Absolute error</h2>
                <p>Computed on {result.sampleCount} evenly spaced samples, including both endpoints.</p>
              </div>
            </div>
            <ErrorChart result={result} />
            <ErrorTable result={result} />
          </section>
          <p className="pa-limit-note">
            <strong>How to read this:</strong> The plotted maximum and RMS errors are estimates on the
            displayed sample grid, not proofs of the continuous maximum error. Chebyshev nodes here are roots
            of the degree-{nodeCount} Chebyshev polynomial, so they do not include interval endpoints; equally
            spaced nodes include both. Interpolation can still behave poorly for nonsmooth functions or very
            high degrees.
          </p>
        </>
      )}
    </section>
  )
}
