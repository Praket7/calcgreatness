import { useMemo, useState } from 'react'
import { Modal } from './Modal'
import {
  amplificationMagnitude,
  runStabilityReference,
  STABILITY_METHODS,
  type StabilityMethod,
  type StabilityProblem,
} from '../lib/stability'

const bounds = { xmin: -4, xmax: 2, ymin: -3, ymax: 3 }

function RegionPlot({ method, point }: { method: StabilityMethod; point: { re: number; im: number } }) {
  const width = 600,
    height = 330,
    cols = 60,
    rows = 48
  const px = (x: number) => ((x - bounds.xmin) / (bounds.xmax - bounds.xmin)) * width
  const py = (y: number) => height - ((y - bounds.ymin) / (bounds.ymax - bounds.ymin)) * height
  const cells = []
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const re = bounds.xmin + ((col + 0.5) * (bounds.xmax - bounds.xmin)) / cols
      const im = bounds.ymax - ((row + 0.5) * (bounds.ymax - bounds.ymin)) / rows
      if (amplificationMagnitude(method, { re, im }) <= 1)
        cells.push(
          <rect
            key={`${row}-${col}`}
            x={(col * width) / cols}
            y={(row * height) / rows}
            width={width / cols + 0.3}
            height={height / rows + 0.3}
            fill="#d9e9df"
          />,
        )
    }
  const visible =
    point.re >= bounds.xmin && point.re <= bounds.xmax && point.im >= bounds.ymin && point.im <= bounds.ymax
  return (
    <svg
      className="stability-region"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-labelledby="stability-chart-title stability-chart-description"
    >
      <title id="stability-chart-title">Stability region for {STABILITY_METHODS[method].label}</title>
      <desc id="stability-chart-description">
        The pale green area marks complex z values where the amplification magnitude is at most one. The
        current problem’s hλ point is {visible ? 'shown as a purple marker' : 'outside this chart’s bounds'}.
      </desc>
      {cells}
      {[-2, 0, 2].map((x) => (
        <g key={`x${x}`}>
          <line
            x1={px(x)}
            x2={px(x)}
            y1="0"
            y2={height}
            stroke={x === 0 ? '#929caf' : '#e7eaf0'}
            strokeWidth={x === 0 ? 1.2 : 1}
          />
          <text x={px(x)} y={height - 6} textAnchor="middle">
            {x}
          </text>
        </g>
      ))}
      {[-2, 2].map((y) => (
        <g key={`y${y}`}>
          <line x1="0" x2={width} y1={py(y)} y2={py(y)} stroke="#e7eaf0" />
          <text x="5" y={py(y) - 4}>
            {y}i
          </text>
        </g>
      ))}
      <line x1="0" x2={width} y1={py(0)} y2={py(0)} stroke="#929caf" strokeWidth="1.2" />
      {visible && (
        <g>
          <circle cx={px(point.re)} cy={py(point.im)} r="6" fill="#6658d3" stroke="white" strokeWidth="2" />
          <circle
            cx={px(point.re)}
            cy={py(point.im)}
            r="10"
            fill="none"
            stroke="#6658d3"
            strokeOpacity=".35"
          />
        </g>
      )}
      <text x={width - 8} y={height - 8} textAnchor="end">
        Re(z)
      </text>
      <text x="8" y="15">
        Im(z)
      </text>
    </svg>
  )
}

export function StabilityExplorer({ onClose }: { onClose: () => void }) {
  const [method, setMethod] = useState<StabilityMethod>('euler')
  const [problem, setProblem] = useState<StabilityProblem>('decay')
  const [step, setStep] = useState('0.25'),
    [rate, setRate] = useState('1'),
    [steps, setSteps] = useState('20')
  const computed = useMemo(() => {
    try {
      return {
        result: runStabilityReference(method, problem, Number(step), Number(rate), Number(steps)),
        error: '',
      }
    } catch (cause) {
      return { result: null, error: cause instanceof Error ? cause.message : 'Check the numerical inputs.' }
    }
  }, [method, problem, step, rate, steps])
  const { result, error } = computed
  const plot = useMemo(() => {
    if (!result) return null
    const samples = result.samples,
      maxY = Math.max(
        1,
        ...samples.map((s) => Math.abs(s.exact)),
        ...samples.map((s) => Math.abs(s.numerical)),
      )
    const w = 600,
      h = 180,
      p = 18,
      x = (i: number) => p + (i / (samples.length - 1)) * (w - 2 * p),
      y = (v: number) => h / 2 - (v / maxY) * (h / 2 - p)
    const path = (key: 'exact' | 'numerical') =>
      samples.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)},${y(s[key]).toFixed(2)}`).join(' ')
    return (
      <svg
        className="stability-trace"
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={`Reference solution and ${STABILITY_METHODS[method].label} approximation for ${problem === 'decay' ? 'exponential decay' : 'a harmonic oscillator'}`}
      >
        <line x1="0" x2={w} y1={h / 2} y2={h / 2} stroke="#e6e9ef" />
        <path d={path('exact')} fill="none" stroke="#252f41" strokeWidth="2" />
        <path d={path('numerical')} fill="none" stroke="#6658d3" strokeWidth="2" strokeDasharray="5 3" />
      </svg>
    )
  }, [result, method, problem])
  const final = result?.samples.at(-1)
  return (
    <Modal title="Time stepping stability" onClose={onClose} wide>
      <div className="stability-workspace">
        <p className="stability-intro">
          Inspect a method’s stability region, then compare its steps with an exact reference solution.
        </p>
        <div className="stability-controls">
          <label>
            Method
            <select value={method} onChange={(e) => setMethod(e.target.value as StabilityMethod)}>
              {Object.entries(STABILITY_METHODS).map(([key, value]) => (
                <option key={key} value={key}>
                  {value.label} · {value.kind}
                </option>
              ))}
            </select>
          </label>
          <label>
            Reference problem
            <select value={problem} onChange={(e) => setProblem(e.target.value as StabilityProblem)}>
              <option value="decay">Exponential decay: y′ = −λy</option>
              <option value="oscillator">Harmonic oscillator: y′ = iωy</option>
            </select>
          </label>
          <label>
            Step size h
            <input
              type="number"
              min="0.000001"
              step="any"
              value={step}
              onChange={(e) => setStep(e.target.value)}
            />
          </label>
          <label>
            {problem === 'decay' ? 'Decay rate λ' : 'Frequency ω'}
            <input
              type="number"
              min="0.000001"
              step="any"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          </label>
          <label>
            Step count
            <input
              type="number"
              min="1"
              max="500"
              step="1"
              value={steps}
              onChange={(e) => setSteps(e.target.value)}
            />
          </label>
        </div>
        {error && (
          <p className="lab-error" role="alert">
            {error}
          </p>
        )}
        {result && (
          <>
            <section className="stability-region-section" aria-label="Stability region plot">
              <div className="stability-section-heading">
                <h3>Absolute stability</h3>
                <span>Green: |R(z)| ≤ 1</span>
              </div>
              <RegionPlot method={method} point={result.z} />
              <div className="stability-metrics" role="status">
                <span>
                  z = hλ{' '}
                  <strong>
                    {result.z.re.toPrecision(4)} {result.z.im < 0 ? '−' : '+'}{' '}
                    {Math.abs(result.z.im).toPrecision(3)}i
                  </strong>
                </span>
                <span>
                  |R(z)| <strong>{result.amplification.toPrecision(5)}</strong>
                </span>
                <span>
                  Step behavior{' '}
                  <strong className={result.stable ? 'stable-text' : 'unstable-text'}>
                    {result.stable ? 'stable' : 'unstable'}
                  </strong>
                </span>
              </div>
              <p className="stability-hint">
                For decay the point lies on the negative real axis; for the oscillator it lies on the
                imaginary axis. Region view is limited to −4 ≤ Re(z) ≤ 2 and −3 ≤ Im(z) ≤ 3.
              </p>
            </section>
            <section className="stability-reference" aria-label="Reference solution comparison">
              <div className="stability-section-heading">
                <h3>Reference solution</h3>
                <span>Exact · solid &nbsp; Numerical · dashed</span>
              </div>
              {plot}
              <p className="stability-summary">
                At t = {final?.t.toPrecision(4)}, exact y = <strong>{final?.exact.toPrecision(6)}</strong>;
                numerical y = <strong>{final?.numerical.toPrecision(6)}</strong>.
              </p>
            </section>
          </>
        )}
        <p className="stability-caveat">
          This scalar test uses the method’s stability function. It demonstrates linear stability and error on
          two constant-coefficient references; it does not predict nonlinear solver behavior or adaptive-step
          accuracy.
        </p>
      </div>
    </Modal>
  )
}
