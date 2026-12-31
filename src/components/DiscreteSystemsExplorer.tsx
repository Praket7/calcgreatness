import { FormattedInput } from './FormattedInput'
import { useMemo, useState } from 'react'
import { Activity, Calculator, GitBranch } from 'lucide-react'
import {
  createMap,
  estimateLyapunov,
  findFixedPoints,
  iterateMap,
  sampleBifurcation,
  type LyapunovEstimate,
  type MapStep,
} from '../lib/discrete'
import { formatValue } from '../lib/math'
import { Modal } from './Modal'
import { LinearRecurrenceSolver } from './LinearRecurrenceSolver'

const initial = { expression: 'r*x*(1-x)', x0: '0.2', r: '2.8', iterations: '24', rMin: '2.5', rMax: '4' }
type Tab = 'orbit' | 'bifurcation' | 'linear'

function OrbitPlot({
  expression,
  r,
  orbit,
  fixed,
}: {
  expression: string
  r: number
  orbit: MapStep[]
  fixed: ReturnType<typeof findFixedPoints>
}) {
  const map = createMap(expression),
    width = 700,
    height = 350,
    pad = { left: 48, right: 18, top: 18, bottom: 34 }
  const values = [...orbit.map((point) => point.x), ...fixed.map((point) => point.x), 0, 1]
  const low = Math.min(...values),
    high = Math.max(...values),
    span = high - low || 1
  const min = low - span * 0.12,
    max = high + span * 0.12
  const x = (value: number) => pad.left + ((value - min) / (max - min)) * (width - pad.left - pad.right)
  const y = (value: number) =>
    height - pad.bottom - ((value - min) / (max - min)) * (height - pad.top - pad.bottom)
  const samples = Array.from({ length: 181 }, (_, index) => min + ((max - min) * index) / 180)
  const mapPath = samples
    .map((value, index) => {
      try {
        const output = map(value, r)
        return `${index ? 'L' : 'M'}${x(value).toFixed(1)},${y(output).toFixed(1)}`
      } catch {
        return ''
      }
    })
    .filter(Boolean)
    .join(' ')
  const cobweb = orbit.slice(0, -1).map((point, index) => {
    const next = orbit[index + 1]
    return (
      <g key={point.n}>
        <line x1={x(point.x)} y1={y(point.x)} x2={x(point.x)} y2={y(next.x)} />
        <line x1={x(point.x)} y1={y(next.x)} x2={x(next.x)} y2={y(next.x)} />
      </g>
    )
  })
  return (
    <svg
      className="discrete-plot"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Cobweb plot for x next equals ${expression}, r equals ${formatValue(r)}. ${fixed.length} fixed points detected.`}
    >
      <rect
        x={pad.left}
        y={pad.top}
        width={width - pad.left - pad.right}
        height={height - pad.top - pad.bottom}
        fill="#fcfcfe"
        stroke="#e5e8f0"
      />
      <line className="discrete-diagonal" x1={x(min)} y1={y(min)} x2={x(max)} y2={y(max)} />
      <path className="discrete-map-line" d={mapPath} />
      {cobweb}
      {fixed.map((point) => (
        <circle key={point.x} className={`fixed-${point.stability}`} cx={x(point.x)} cy={y(point.x)} r="5" />
      ))}
      <text x={pad.left} y={height - 9}>
        xₙ
      </text>
      <text x={width - pad.right} y={height - 9} textAnchor="end">
        xₙ₊₁
      </text>
    </svg>
  )
}

function BifurcationPlot({ expression, min, max }: { expression: string; min: number; max: number }) {
  const sampled = useMemo(() => {
    try {
      return { points: sampleBifurcation(createMap(expression), min, max), error: '' }
    } catch (cause) {
      return {
        points: [],
        error: cause instanceof Error ? cause.message.split('\n')[0] : 'Unable to sample this recurrence.',
      }
    }
  }, [expression, min, max])
  const { points } = sampled
  const width = 700,
    height = 350,
    pad = { left: 48, right: 18, top: 18, bottom: 34 }
  const visible = points.filter((point) => Math.abs(point.x) < 1e6)
  const rawMin = visible.length ? Math.min(...visible.map((point) => point.x)) : 0,
    rawMax = visible.length ? Math.max(...visible.map((point) => point.x)) : 1,
    yPad = (rawMax - rawMin) * 0.06 || 0.5,
    yMin = rawMin - yPad,
    yMax = rawMax + yPad
  const x = (r: number) => pad.left + ((r - min) / (max - min)) * (width - pad.left - pad.right)
  const y = (value: number) =>
    height - pad.bottom - ((value - yMin) / (yMax - yMin)) * (height - pad.top - pad.bottom)
  if (sampled.error)
    return (
      <div className="lab-error" role="alert">
        {sampled.error}
      </div>
    )
  return (
    <svg
      className="discrete-plot"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Bifurcation diagram for ${expression}, parameter r from ${formatValue(min)} to ${formatValue(max)}. Showing 36 iterates after a transient at 180 parameter values.`}
    >
      <rect
        x={pad.left}
        y={pad.top}
        width={width - pad.left - pad.right}
        height={height - pad.top - pad.bottom}
        fill="#fcfcfe"
        stroke="#e5e8f0"
      />
      {Array.from({ length: 5 }, (_, index) => yMin + ((yMax - yMin) * index) / 4).map((value) => (
        <g key={value}>
          <line
            className="discrete-gridline"
            x1={pad.left}
            x2={width - pad.right}
            y1={y(value)}
            y2={y(value)}
          />
          <text x={pad.left - 8} y={y(value) + 3} textAnchor="end">
            {formatValue(value)}
          </text>
        </g>
      ))}
      {visible.map((point, index) => (
        <circle key={index} cx={x(point.r)} cy={y(point.x)} r="1.15" fill="#5d50c8" opacity=".58" />
      ))}
      <text x={pad.left} y={height - 9}>
        r = {formatValue(min)}
      </text>
      <text x={width - pad.right} y={height - 9} textAnchor="end">
        r = {formatValue(max)}
      </text>
    </svg>
  )
}

export function DiscreteSystemsExplorer({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState(initial),
    [tab, setTab] = useState<Tab>('orbit'),
    [result, setResult] = useState<{
      orbit: MapStep[]
      fixed: ReturnType<typeof findFixedPoints>
      lyapunov: LyapunovEstimate
      r: number
    } | null>(null),
    [range, setRange] = useState<[number, number]>([2.5, 4]),
    [error, setError] = useState('')
  const update = (key: keyof typeof initial, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    if (key === 'expression') setResult(null)
    setError('')
  }
  const run = () => {
    try {
      const number = (name: string, value: string) => {
        if (!value.trim() || !Number.isFinite(Number(value)))
          throw new Error(`${name} must be a finite number.`)
        return Number(value)
      }
      const r = number('Parameter r', form.r),
        iterations = number('Iteration count', form.iterations),
        rMin = number('Minimum r', form.rMin),
        rMax = number('Maximum r', form.rMax),
        map = createMap(form.expression)
      if (rMin >= rMax) throw new Error('Minimum r must be less than maximum r.')
      const orbit = iterateMap(map, number('Initial x', form.x0), r, iterations)
      const x0 = number('Initial x', form.x0)
      setResult({
        orbit,
        fixed: findFixedPoints(
          map,
          r,
          Math.min(-4, ...orbit.map((item) => item.x)),
          Math.max(4, ...orbit.map((item) => item.x)),
        ),
        lyapunov: estimateLyapunov(map, x0, r, iterations),
        r,
      })
      setRange([rMin, rMax])
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message.split('\n')[0] : 'Unable to analyze this recurrence.')
    }
  }
  return (
    <Modal title="Discrete systems explorer" onClose={onClose} extraWide>
      <div className="discrete-body">
        <p className="discrete-intro">
          Study a recurrence <code>xₙ₊₁ = f(xₙ, r)</code> with an orbit, fixed points, a finite-time Lyapunov
          estimate, and a parameter diagram.
        </p>
        <label className="discrete-expression">
          Recurrence{' '}
          <FormattedInput
            aria-label="Recurrence f(x, r)"
            value={form.expression}
            onChange={(event) => update('expression', event.target.value)}
            spellCheck={false}
          />
        </label>
        <div className="discrete-controls">
          {(
            [
              ['x0', 'Start x₀'],
              ['r', 'Parameter r'],
              ['iterations', 'Iterations'],
              ['rMin', 'Minimum r'],
              ['rMax', 'Maximum r'],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                aria-label={label}
                type="number"
                step={key === 'iterations' ? '1' : 'any'}
                value={form[key]}
                onChange={(event) => update(key, event.target.value)}
              />
            </label>
          ))}
          <button className="primary-button discrete-run" onClick={run}>
            <Calculator size={16} /> Analyze map
          </button>
        </div>
        <p className="discrete-help">
          Use x for the current state and r for the parameter. Example:{' '}
          <button
            className="inline-example"
            onClick={() => {
              update('expression', 'r*x*(1-x)')
              update('rMin', '2.5')
              update('rMax', '4')
            }}
          >
            logistic map
          </button>
          . Iterations: 1–1,000. The bifurcation view discards a transient before plotting.
        </p>
        {error && (
          <div className="lab-error" role="alert">
            {error}
          </div>
        )}
        <div className="discrete-tabs" role="group" aria-label="Discrete system views">
          <button
            type="button"
            aria-pressed={tab === 'orbit'}
            className={tab === 'orbit' ? 'selected' : ''}
            onClick={() => setTab('orbit')}
          >
            <GitBranch size={15} /> Orbit &amp; fixed points
          </button>
          <button
            type="button"
            aria-pressed={tab === 'bifurcation'}
            className={tab === 'bifurcation' ? 'selected' : ''}
            onClick={() => setTab('bifurcation')}
          >
            <Activity size={15} /> Bifurcation
          </button>
          <button
            type="button"
            aria-pressed={tab === 'linear'}
            className={tab === 'linear' ? 'selected' : ''}
            onClick={() => setTab('linear')}
          >
            Linear recurrence
          </button>
        </div>
        {tab === 'linear' ? (
          <LinearRecurrenceSolver />
        ) : tab === 'orbit' ? (
          result ? (
            <section className="discrete-result">
              <div className="discrete-summary" role="status">
                <strong>{result.fixed.length}</strong> fixed points at r = {formatValue(result.r)}
                <span>·</span>
                {result.fixed.filter((point) => point.stability === 'stable').length} stable
              </div>
              <OrbitPlot
                expression={form.expression}
                r={result.r}
                orbit={result.orbit}
                fixed={result.fixed}
              />
              <div className="discrete-key">
                <span>
                  <i className="map-key" />
                  f(x)
                </span>
                <span>
                  <i className="diagonal-key" />y = x
                </span>
                <span>
                  <i className="stable-key" />
                  Stable fixed point
                </span>
                <span>
                  <i className="unstable-key" />
                  Unstable fixed point
                </span>
                <span>
                  <i className="neutral-key" />
                  Neutral
                </span>
              </div>
              <div className="fixed-list" aria-label="Fixed point details">
                {result.fixed.map((point) => (
                  <div key={point.x}>
                    <code>x* = {formatValue(point.x)}</code>
                    <span>
                      {point.stability === 'neutral'
                        ? 'Neutral or inconclusive'
                        : point.stability[0].toUpperCase() + point.stability.slice(1)}{' '}
                      · f′(x*) = {formatValue(point.multiplier)}
                    </span>
                  </div>
                ))}
              </div>
              <section className="lyapunov-result" aria-labelledby="lyapunov-heading">
                <div>
                  <h2 id="lyapunov-heading">Finite-time Lyapunov estimate</h2>
                  <strong>
                    {result.lyapunov.exponent === Number.NEGATIVE_INFINITY
                      ? '−∞'
                      : formatValue(result.lyapunov.exponent)}
                  </strong>
                </div>
                <p>
                  {result.lyapunov.exponent < 0
                    ? 'Nearby trajectories contract on average over this sampled orbit.'
                    : result.lyapunov.exponent > 0
                      ? 'Nearby trajectories separate on average over this sampled orbit.'
                      : 'The sampled orbit has near-zero average expansion.'}{' '}
                  Estimate uses {result.lyapunov.samples} steps and a central finite difference.
                </p>
                <p className="discrete-limit">
                  This is a finite-orbit numerical estimate, not proof of asymptotic stability or chaos.
                  Results can depend on the initial state, iteration count, floating-point precision, and
                  derivative step size; a zero estimated derivative is shown as −∞.
                </p>
              </section>
            </section>
          ) : (
            <div className="discrete-empty">
              Choose a recurrence and select <strong>Analyze map</strong> to see its cobweb and fixed points.
            </div>
          )
        ) : (
          <section className="discrete-result">
            <p className="discrete-bifurcation-note">
              Each column starts at x₀ = 0.37 and samples 36 states after a fixed 120-step transient at one of
              180 parameter values. The vertical range is fitted to finite sampled states; other attractor
              basins, fast transients, narrow parameter windows, and escaped or undefined orbits may be
              missed.
            </p>
            <BifurcationPlot expression={form.expression} min={range[0]} max={range[1]} />
            <p className="discrete-bifurcation-caption">
              180 parameter values · 120 transient iterations removed · 36 states shown per value
            </p>
          </section>
        )}
      </div>
    </Modal>
  )
}
