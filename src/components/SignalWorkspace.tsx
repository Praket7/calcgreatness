import { useMemo } from 'react'
import { Activity, AlertTriangle, AudioLines, CircleHelp } from 'lucide-react'
import {
  aliasedFrequency,
  fftSpectrum,
  sampleSignal,
  signalComponents,
  type SignalComponent,
  type SignalKind,
  type WindowKind,
} from '../lib/signals'
import { useSpecializedState } from '../lib/specializedWorkspace'

const COLORS = ['#6254db', '#0b8f82']
const WIDTH = 720,
  HEIGHT = 250

function SignalPlot({ samples, sampleRate }: { samples: number[]; sampleRate: number }) {
  const range = Math.max(1.15, ...samples.map(Math.abs))
  const points = samples
    .map(
      (value, index) =>
        `${(index / Math.max(1, samples.length - 1)) * WIDTH},${HEIGHT / 2 - (value / range) * (HEIGHT * 0.38)}`,
    )
    .join(' ')
  return (
    <svg
      className="signal-chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Sampled time signal with ${samples.length} samples at ${sampleRate} hertz`}
    >
      {[0, 0.25, 0.5, 0.75, 1].map((value, index) => (
        <line
          key={index}
          x1="0"
          x2={WIDTH}
          y1={24 + value * (HEIGHT - 48)}
          y2={24 + value * (HEIGHT - 48)}
          className="signal-gridline"
        />
      ))}
      <line x1="0" x2={WIDTH} y1={HEIGHT / 2} y2={HEIGHT / 2} className="signal-axis" />
      <polyline points={points} fill="none" stroke={COLORS[0]} strokeWidth="2.2" strokeLinejoin="round" />
      {samples.map((value, index) => (
        <circle
          key={index}
          cx={(index / Math.max(1, samples.length - 1)) * WIDTH}
          cy={HEIGHT / 2 - (value / range) * (HEIGHT * 0.38)}
          r={samples.length > 256 ? 1.4 : 2.8}
          fill="#fff"
          stroke={COLORS[0]}
          strokeWidth="1.5"
        />
      ))}
      <text x="8" y="18">
        Amplitude
      </text>
      <text x={WIDTH - 8} y={HEIGHT - 6} textAnchor="end">
        Time →
      </text>
    </svg>
  )
}

function SpectrumPlot({
  spectrum,
  sampleRate,
  components,
}: {
  spectrum: ReturnType<typeof fftSpectrum>
  sampleRate: number
  components: SignalComponent[]
}) {
  const max = Math.max(0.01, ...spectrum.map((bin) => bin.amplitude))
  const barWidth = WIDTH / spectrum.length
  const aliases = components.map((component) => aliasedFrequency(component.frequency, sampleRate))
  return (
    <svg
      className="signal-chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Single-sided FFT amplitude spectrum from zero to ${sampleRate / 2} hertz`}
    >
      {[0, 0.25, 0.5, 0.75, 1].map((value, index) => (
        <line
          key={index}
          x1="0"
          x2={WIDTH}
          y1={24 + value * (HEIGHT - 48)}
          y2={24 + value * (HEIGHT - 48)}
          className="signal-gridline"
        />
      ))}
      {spectrum.map((bin, index) => (
        <rect
          key={index}
          x={index * barWidth}
          y={HEIGHT - 25 - (bin.amplitude / max) * (HEIGHT - 55)}
          width={Math.max(1, barWidth - 1)}
          height={(bin.amplitude / max) * (HEIGHT - 55)}
          fill={
            aliases.some((alias) => Math.abs(bin.frequency - alias) < (sampleRate / spectrum.length) * 0.55)
              ? COLORS[1]
              : '#b9c0ce'
          }
          rx="1"
        />
      ))}
      <text x="8" y="18">
        Amplitude
      </text>
      <text x="8" y={HEIGHT - 6}>
        0 Hz
      </text>
      <text x={WIDTH - 8} y={HEIGHT - 6} textAnchor="end">
        {(sampleRate / 2).toLocaleString()} Hz · Nyquist
      </text>
    </svg>
  )
}

export function SignalWorkspace() {
  const [saved, setSaved] = useSpecializedState('signal')
  const { kind, frequency, sampleRate, length, window } = saved
  const setKind = (kind: SignalKind) => setSaved((current) => ({ ...current, kind }))
  const setFrequency = (frequency: number) => setSaved((current) => ({ ...current, frequency }))
  const setSampleRate = (sampleRate: number) => setSaved((current) => ({ ...current, sampleRate }))
  const setLength = (length: number) => setSaved((current) => ({ ...current, length }))
  const setWindow = (window: WindowKind) => setSaved((current) => ({ ...current, window }))
  const samples = useMemo(
    () => sampleSignal(kind, frequency, sampleRate, length),
    [kind, frequency, sampleRate, length],
  )
  const spectrum = useMemo(() => fftSpectrum(samples, sampleRate, window), [samples, sampleRate, window])
  const components = signalComponents(kind, frequency)
  const aboveNyquist = components.filter((component) => component.frequency >= sampleRate / 2)
  const resolution = sampleRate / length

  return (
    <section className="signal-workspace" aria-label="Signal analysis workspace">
      <aside className="signal-panel" aria-label="Signal and sampling controls">
        <div className="signal-heading">
          <span className="signal-icon">
            <AudioLines size={19} />
          </span>
          <div>
            <h1>Signal analysis</h1>
            <p>Sample a waveform and inspect its spectrum.</p>
          </div>
        </div>
        <label className="signal-control">
          Signal
          <select value={kind} onChange={(event) => setKind(event.target.value as SignalKind)}>
            <option value="sine">Pure sine</option>
            <option value="two-tone">Two tones</option>
            <option value="square">Square wave</option>
          </select>
        </label>
        <label className="signal-control">
          Base frequency{' '}
          <span className="signal-input-wrap">
            <input
              type="number"
              min="1"
              max="10000"
              step="1"
              value={frequency}
              onChange={(event) =>
                setFrequency(Math.max(1, Math.min(10000, Number(event.target.value) || 1)))
              }
            />
            <span>Hz</span>
          </span>
        </label>
        <label className="signal-control">
          Sample rate{' '}
          <span className="signal-input-wrap">
            <input
              type="number"
              min="10"
              max="20000"
              step="10"
              value={sampleRate}
              onChange={(event) =>
                setSampleRate(Math.max(10, Math.min(20000, Number(event.target.value) || 10)))
              }
            />
            <span>Hz</span>
          </span>
        </label>
        <label className="signal-control">
          Samples per frame
          <select value={length} onChange={(event) => setLength(Number(event.target.value))}>
            {[64, 128, 256, 512, 1024].map((size) => (
              <option key={size} value={size}>
                {size} samples
              </option>
            ))}
          </select>
        </label>
        <label className="signal-control">
          Window function
          <select value={window} onChange={(event) => setWindow(event.target.value as WindowKind)}>
            <option value="rectangular">Rectangular</option>
            <option value="hann">Hann</option>
            <option value="hamming">Hamming</option>
          </select>
        </label>
        <div className="signal-metrics" aria-label="Sampling summary">
          <div>
            <span>Nyquist limit</span>
            <strong>{(sampleRate / 2).toLocaleString()} Hz</strong>
          </div>
          <div>
            <span>Bin spacing</span>
            <strong>{resolution.toLocaleString(undefined, { maximumFractionDigits: 2 })} Hz</strong>
          </div>
        </div>
        {aboveNyquist.length > 0 ? (
          <div className="alias-warning" role="status">
            <AlertTriangle size={17} />
            <span>
              <strong>Aliasing detected</strong>
              {aboveNyquist.map((component) => (
                <small key={component.frequency}>
                  {component.frequency} Hz appears at{' '}
                  {aliasedFrequency(component.frequency, sampleRate).toFixed(1)} Hz.
                </small>
              ))}
            </span>
          </div>
        ) : (
          <div className="alias-ok" role="status">
            <Activity size={16} />
            <span>All signal tones are below Nyquist.</span>
          </div>
        )}
        <p className="signal-note">
          <CircleHelp size={14} />
          Windowing reduces spectral leakage. Bin spacing is sample rate ÷ sample count.
        </p>
      </aside>
      <div className="signal-results">
        <section className="signal-plot-panel" aria-labelledby="sampled-title">
          <div className="signal-plot-heading">
            <div>
              <h2 id="sampled-title">Sampled signal</h2>
              <p>
                {length} points across {((length / sampleRate) * 1000).toFixed(1)} ms
              </p>
            </div>
            <span className="signal-key">
              <i />
              Samples
            </span>
          </div>
          <SignalPlot samples={samples} sampleRate={sampleRate} />
        </section>
        <section className="signal-plot-panel" aria-labelledby="spectrum-title">
          <div className="signal-plot-heading">
            <div>
              <h2 id="spectrum-title">FFT spectrum</h2>
              <p>Single-sided amplitude · {window} window</p>
            </div>
            <span className="signal-key">
              <i className="spectrum-key" />
              Signal components
            </span>
          </div>
          <SpectrumPlot spectrum={spectrum} sampleRate={sampleRate} components={components} />
        </section>
      </div>
    </section>
  )
}
