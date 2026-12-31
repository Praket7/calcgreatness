import { useMemo, useState } from 'react'
import { formatValue } from '../lib/math'
import {
  cumulative,
  distributionPlot,
  intervalProbability,
  validateDistribution,
  type DistributionInput,
  type DistributionKind,
} from '../lib/distributions'
import { Modal } from './Modal'

const labels: Record<DistributionKind, string> = {
  normal: 'Normal',
  uniform: 'Uniform',
  exponential: 'Exponential',
  binomial: 'Binomial',
  poisson: 'Poisson',
}
const defaults: Record<DistributionKind, [string, string]> = {
  normal: ['0', '1'],
  uniform: ['0', '1'],
  exponential: ['1', ''],
  binomial: ['10', '0.5'],
  poisson: ['4', ''],
}
function DistributionPlot({ input }: { input: DistributionInput }) {
  const points = useMemo(() => distributionPlot(input), [input])
  const width = 680,
    height = 270,
    pad = { left: 48, right: 16, top: 16, bottom: 34 }
  const xMin = points[0].x,
    xMax = points.at(-1)!.x
  const yMax = Math.max(...points.map((point) => point.y), 1e-9) * 1.12
  const x = (value: number) =>
    pad.left + ((value - xMin) / (xMax - xMin || 1)) * (width - pad.left - pad.right)
  const y = (value: number) => height - pad.bottom - (value / yMax) * (height - pad.top - pad.bottom)
  const discrete = input.kind === 'binomial' || input.kind === 'poisson'
  const path = points
    .map((point, i) => `${i ? 'L' : 'M'}${x(point.x).toFixed(2)},${y(point.y).toFixed(2)}`)
    .join(' ')
  return (
    <svg
      className="distribution-plot"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${labels[input.kind]} ${discrete ? 'probability mass' : 'probability density'} plot`}
    >
      <rect
        x={pad.left}
        y={pad.top}
        width={width - pad.left - pad.right}
        height={height - pad.top - pad.bottom}
        fill="#fcfcfe"
        stroke="#e5e8f0"
      />
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f} className="ode-grid">
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={pad.top + f * (height - pad.top - pad.bottom)}
            y2={pad.top + f * (height - pad.top - pad.bottom)}
          />
        </g>
      ))}
      {discrete ? (
        points.map((point) => (
          <line
            key={point.x}
            x1={x(point.x)}
            x2={x(point.x)}
            y1={y(point.y)}
            y2={height - pad.bottom}
            stroke="#6658d3"
            strokeWidth="2"
          />
        ))
      ) : (
        <path d={path} fill="none" stroke="#6658d3" strokeWidth="2.5" strokeLinejoin="round" />
      )}
      <text x={pad.left} y={height - 9}>
        {formatValue(xMin)}
      </text>
      <text x={width - pad.right} y={height - 9} textAnchor="end">
        {formatValue(xMax)}
      </text>
      <text x={pad.left - 8} y={pad.top + 4} textAnchor="end">
        {formatValue(yMax)}
      </text>
      <text x={pad.left - 8} y={height - pad.bottom + 4} textAnchor="end">
        0
      </text>
    </svg>
  )
}

export function DistributionExplorer({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<DistributionKind>('normal')
  const [parameters, setParameters] = useState(defaults.normal)
  const [bounds, setBounds] = useState(['-1', '1'])
  const [result, setResult] = useState<{ cdf: number; interval: number } | null>(null)
  const [error, setError] = useState('')
  const fieldNames =
    kind === 'normal'
      ? ['Mean μ', 'Std. deviation σ']
      : kind === 'uniform'
        ? ['Lower bound a', 'Upper bound b']
        : kind === 'exponential'
          ? ['Rate λ', 'Unused']
          : kind === 'binomial'
            ? ['Trials n', 'Success probability p']
            : ['Rate λ', 'Unused']
  const discrete = kind === 'binomial' || kind === 'poisson'
  const input = useMemo(
    () => ({
      kind,
      a: parameters[0].trim() ? Number(parameters[0]) : Number.NaN,
      b: parameters[1].trim()
        ? Number(parameters[1])
        : kind === 'exponential' || kind === 'poisson'
          ? 0
          : Number.NaN,
    }),
    [kind, parameters],
  )
  let valid = true
  try {
    validateDistribution(input)
  } catch {
    valid = false
  }
  const update = (index: number, value: string) => {
    setParameters((current) => current.map((item, i) => (i === index ? value : item)) as [string, string])
    setResult(null)
    setError('')
  }
  const changeKind = (value: DistributionKind) => {
    setKind(value)
    setParameters(defaults[value])
    setResult(null)
    setError('')
  }
  const calculate = () => {
    try {
      validateDistribution(input)
      if (bounds.some((value) => !value.trim() || !Number.isFinite(Number(value))))
        throw new Error('Enter finite probability bounds.')
      const [lower, upper] = bounds.map(Number)
      if (!Number.isFinite(upper)) throw new Error('Enter finite probability bounds.')
      setResult({ cdf: cumulative(input, upper), interval: intervalProbability(input, lower, upper) })
      setError('')
    } catch (cause) {
      setResult(null)
      setError(cause instanceof Error ? cause.message : 'Unable to calculate probabilities.')
    }
  }
  return (
    <Modal title="Probability distribution explorer" onClose={onClose} wide>
      <div className="distribution-body">
        <p className="ode-intro">
          Explore common continuous densities and discrete probability masses, then calculate cumulative and
          interval probabilities.
        </p>
        <div className="distribution-controls">
          <label>
            Distribution
            <select value={kind} onChange={(event) => changeKind(event.target.value as DistributionKind)}>
              {Object.entries(labels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {fieldNames.map((name, i) => (
            <label key={name}>
              {name}
              <input
                aria-label={name}
                type="number"
                step="any"
                value={parameters[i]}
                disabled={name === 'Unused'}
                onChange={(event) => update(i, event.target.value)}
              />
            </label>
          ))}
        </div>
        {!valid && (
          <div className="lab-error" role="alert">
            {(() => {
              try {
                validateDistribution(input)
                return ''
              } catch (cause) {
                return cause instanceof Error ? cause.message : 'Invalid parameters.'
              }
            })()}
          </div>
        )}
        {valid && (
          <section className="distribution-result">
            <div className="distribution-legend">
              {discrete ? 'Probability mass' : 'Probability density'} · horizontal axis x
            </div>
            <DistributionPlot input={input} />
          </section>
        )}
        <div className="distribution-probability">
          <strong>Probability calculator</strong>
          <div className="distribution-bounds">
            <label>
              Lower bound {discrete && '(integer)'}
              <input
                type="number"
                step={discrete ? '1' : 'any'}
                value={bounds[0]}
                onChange={(event) => {
                  setBounds([event.target.value, bounds[1]])
                  setResult(null)
                }}
              />
            </label>
            <label>
              Upper bound {discrete && '(integer)'}
              <input
                type="number"
                step={discrete ? '1' : 'any'}
                value={bounds[1]}
                onChange={(event) => {
                  setBounds([bounds[0], event.target.value])
                  setResult(null)
                }}
              />
            </label>
            <button className="primary-button" disabled={!valid} onClick={calculate}>
              Calculate probabilities
            </button>
          </div>
          <p className="ode-hint">
            Reports P(X ≤ upper) and P(lower ≤ X ≤ upper). Discrete intervals include both integer endpoints.
          </p>
          {error && (
            <div className="lab-error" role="alert">
              {error}
            </div>
          )}
          {result && (
            <div className="distribution-summary" role="status">
              <span>
                P(X ≤ {formatValue(Number(bounds[1]))}) <strong>{formatValue(result.cdf)}</strong>
              </span>
              <span>
                P({formatValue(Number(bounds[0]))} ≤ X ≤ {formatValue(Number(bounds[1]))}){' '}
                <strong>{formatValue(result.interval)}</strong>
              </span>
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
