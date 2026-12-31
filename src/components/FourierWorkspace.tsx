import { FormattedInput } from './FormattedInput'
import { useMemo, useState } from 'react'
import { AudioLines } from 'lucide-react'
import { analyzeFourier, analyzeTransform, type FourierAnalysis } from '../lib/fourier'
import { useSpecializedState } from '../lib/specializedWorkspace'
import type { WindowKind } from '../lib/signals'

const WIDTH = 720,
  HEIGHT = 250
type View = 'series' | 'spectrum'

function SeriesPlot({
  analysis,
  terms,
  maxError,
}: {
  analysis: FourierAnalysis
  terms: number
  maxError: number
}) {
  const partial = analysis.samples.map((_, index) => {
    const phase = 2 * Math.PI * (index / analysis.samples.length - 0.5)
    return analysis.terms
      .slice(0, terms)
      .reduce(
        (sum, term) =>
          sum + term.a * Math.cos(term.harmonic * phase) + term.b * Math.sin(term.harmonic * phase),
        analysis.mean,
      )
  })
  const peak = Math.max(1, ...analysis.samples.map(Math.abs), ...partial.map(Math.abs)) * 1.12
  const y = (value: number) => HEIGHT / 2 - (value / peak) * (HEIGHT * 0.39)
  const points = (values: number[]) =>
    values.map((value, index) => `${(index / Math.max(1, values.length - 1)) * WIDTH},${y(value)}`).join(' ')
  const jumpSeen = analysis.samples.some(
    (value, index) => index > 0 && Math.abs(value - analysis.samples[index - 1]) > peak * 0.5,
  )
  return (
    <svg
      className="signal-chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Function and ${terms}-harmonic Fourier partial sum across one period. Sampled maximum absolute error ${maxError.toPrecision(4)}${jumpSeen ? '. A sampled jump is present; ringing near it illustrates Gibbs behavior.' : '.'}`}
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
      <line className="signal-axis" x1="0" x2={WIDTH} y1={HEIGHT / 2} y2={HEIGHT / 2} />
      <polyline
        points={points(analysis.samples)}
        fill="none"
        stroke="#0b8f82"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <polyline
        points={points(partial)}
        fill="none"
        stroke="#6254db"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <text x="8" y="18">
        Amplitude
      </text>
      <text x="8" y={HEIGHT - 6}>
        −½ period
      </text>
      <text x={WIDTH - 8} y={HEIGHT - 6} textAnchor="end">
        ½ period →
      </text>
    </svg>
  )
}

function ErrorPlot({ errors, selected }: { errors: number[]; selected: number }) {
  const max = Math.max(1e-12, ...errors)
  const points = errors
    .map(
      (error, index) =>
        `${8 + (index / Math.max(1, errors.length - 1)) * (WIDTH - 16)},${HEIGHT - 30 - (error / max) * (HEIGHT - 58)}`,
    )
    .join(' ')
  const selectedX = 8 + ((selected - 1) / Math.max(1, errors.length - 1)) * (WIDTH - 16)
  return (
    <svg
      className="signal-chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Sampled RMS error by harmonic count from 1 to ${errors.length}. At ${selected} harmonics, RMS error is ${errors[selected - 1].toPrecision(4)}.`}
    >
      <line className="signal-gridline" x1="0" x2={WIDTH} y1={HEIGHT - 30} y2={HEIGHT - 30} />
      <line className="signal-gridline" x1="0" x2={WIDTH} y1="28" y2="28" />
      <polyline points={points} fill="none" stroke="#0b8f82" strokeWidth="2" strokeLinejoin="round" />
      <line x1={selectedX} x2={selectedX} y1="22" y2={HEIGHT - 30} stroke="#6254db" strokeDasharray="4 4" />
      <circle
        cx={selectedX}
        cy={HEIGHT - 30 - (errors[selected - 1] / max) * (HEIGHT - 58)}
        r="4"
        fill="#6254db"
      />
      <text x="8" y="18">
        RMS error
      </text>
      <text x="8" y={HEIGHT - 6}>
        1 term
      </text>
      <text x={WIDTH - 8} y={HEIGHT - 6} textAnchor="end">
        {errors.length} terms →
      </text>
    </svg>
  )
}

function SpectrumPlot({
  spectrum,
  period,
}: {
  spectrum: ReturnType<typeof analyzeTransform>['spectrum']
  period: number
}) {
  const max = Math.max(1e-9, ...spectrum.map((bin) => bin.amplitude)),
    barWidth = WIDTH / spectrum.length
  return (
    <svg
      className="signal-chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Single-sided discrete Fourier transform amplitude spectrum with ${spectrum.length} frequency bins, from zero to ${Math.floor(spectrum.length - 1) / period} cycles per x unit`}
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
      {spectrum.map((bin, index) => {
        const height = (bin.amplitude / max) * (HEIGHT - 55)
        return (
          <rect
            key={index}
            x={index * barWidth}
            y={HEIGHT - 25 - height}
            width={Math.max(1, barWidth - 1)}
            height={height}
            fill="#0b8f82"
            rx="1"
          />
        )
      })}
      <text x="8" y="18">
        Amplitude
      </text>
      <text x="8" y={HEIGHT - 6}>
        0
      </text>
      <text x={WIDTH - 8} y={HEIGHT - 6} textAnchor="end">
        {(Math.floor(spectrum.length - 1) / period).toPrecision(3)} cycles / x unit
      </text>
    </svg>
  )
}

export function FourierWorkspace() {
  const [state, setState] = useSpecializedState('fourier')
  const [view, setView] = useState<View>('series')
  const { sampleCount, window } = state
  const series = useMemo(() => {
    try {
      return {
        value: analyzeFourier(state.expression, state.period, state.harmonics, sampleCount),
        error: '',
      }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'Could not approximate this function.',
      }
    }
  }, [state.expression, state.period, state.harmonics, sampleCount])
  const transform = useMemo(() => {
    try {
      return { value: analyzeTransform(state.expression, state.period, sampleCount, window), error: '' }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'Could not analyze this function.',
      }
    }
  }, [state.expression, state.period, sampleCount, window])
  const result = series.value,
    spectrum = transform.value
  const selectedError = result?.errors[state.harmonics - 1] ?? 0
  const selectedReconstruction =
    result?.samples.map((_, index) => {
      const phase = 2 * Math.PI * (index / (result?.samples.length ?? 1) - 0.5)
      return (
        result?.terms
          .slice(0, state.harmonics)
          .reduce(
            (sum, term) =>
              sum + term.a * Math.cos(term.harmonic * phase) + term.b * Math.sin(term.harmonic * phase),
            result.mean,
          ) ?? 0
      )
    }) ?? []
  const maxError = result
    ? Math.max(...result.samples.map((value, index) => Math.abs(value - selectedReconstruction[index])))
    : 0
  const examples = [
    ['Sine', 'sin(2*pi*x)'],
    ['Two tones', 'sin(2*pi*x) + 0.5*sin(6*pi*x)'],
    ['Square wave', 'sign(sin(2*pi*x))'],
    ['Sawtooth', '2*x - floor(2*x + 0.5)'],
  ]
  return (
    <section className="signal-workspace fourier-workspace" aria-label="Fourier approximation workspace">
      <aside className="signal-panel" aria-label="Approximation controls">
        <div className="signal-heading">
          <span className="signal-icon">
            <AudioLines size={19} />
          </span>
          <div>
            <h1>Fourier series</h1>
            <p>Build a periodic function from sampled sine and cosine terms.</p>
          </div>
        </div>
        <label className="signal-control">
          Function f(x)
          <FormattedInput
            className="fourier-expression"
            aria-label="Function of x"
            value={state.expression}
            onChange={(event) => setState((current) => ({ ...current, expression: event.target.value }))}
          />
        </label>
        <div className="fourier-examples" aria-label="Example functions">
          {examples.map(([label, expression]) => (
            <button
              type="button"
              key={label}
              onClick={() => setState((current) => ({ ...current, expression }))}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="signal-control">
          Period{' '}
          <span className="signal-input-wrap">
            <input
              aria-label="Period in x units"
              type="number"
              min="0.001"
              max="1000000"
              step="any"
              value={state.period}
              onChange={(event) => {
                const value = Number(event.target.value)
                if (Number.isFinite(value) && value >= 0.001 && value <= 1e6)
                  setState((current) => ({ ...current, period: value }))
              }}
            />
            <span>x units</span>
          </span>
        </label>
        <label className="signal-control">
          Samples per period
          <select
            aria-label="Samples per period"
            value={sampleCount}
            onChange={(event) => {
              const count = Number(event.target.value)
              setState((current) => ({
                ...current,
                sampleCount: count,
                harmonics: Math.min(current.harmonics, Math.floor((count - 1) / 2), 40),
              }))
            }}
          >
            {[32, 64, 128, 256, 512, 1024].map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
        </label>
        {view === 'series' ? (
          <label className="signal-control">
            Included harmonics{' '}
            <span className="fourier-range-value">
              {state.harmonics} / {Math.min(40, Math.floor((sampleCount - 1) / 2))}
            </span>
            <input
              className="fourier-range"
              aria-label="Included harmonics"
              type="range"
              min="1"
              max={Math.min(40, Math.floor((sampleCount - 1) / 2))}
              step="1"
              value={state.harmonics}
              onChange={(event) =>
                setState((current) => ({ ...current, harmonics: Number(event.target.value) }))
              }
            />
          </label>
        ) : (
          <label className="signal-control">
            Spectrum window
            <select
              aria-label="Spectrum window"
              value={window}
              onChange={(event) =>
                setState((current) => ({ ...current, window: event.target.value as WindowKind }))
              }
            >
              <option value="rectangular">Rectangular</option>
              <option value="hann">Hann</option>
              <option value="hamming">Hamming</option>
            </select>
          </label>
        )}
        <div className="fourier-view-switch" role="group" aria-label="Fourier result view">
          <button type="button" aria-pressed={view === 'series'} onClick={() => setView('series')}>
            Approximation
          </button>
          <button type="button" aria-pressed={view === 'spectrum'} onClick={() => setView('spectrum')}>
            Spectrum
          </button>
        </div>
        {view === 'series' && result ? (
          <div className="signal-metrics" aria-label="Reconstruction error checks">
            <div>
              <span>Sampled RMS error</span>
              <strong>{selectedError.toPrecision(4)}</strong>
            </div>
            <div>
              <span>Maximum absolute error</span>
              <strong>{maxError.toPrecision(4)}</strong>
            </div>
            <div>
              <span>Mean coefficient a₀</span>
              <strong>{result.mean.toPrecision(4)}</strong>
            </div>
          </div>
        ) : view === 'spectrum' && spectrum ? (
          <div className="signal-metrics" aria-label="Spectrum summary">
            <div>
              <span>Frequency spacing</span>
              <strong>{(1 / state.period).toPrecision(3)} / x</strong>
            </div>
            <div>
              <span>Window gain</span>
              <strong>{spectrum.windowGain.toFixed(3)}</strong>
            </div>
          </div>
        ) : null}
        {!result && (
          <p className="fourier-error" role="alert">
            {series.error}
          </p>
        )}
      </aside>
      <div className="signal-results fourier-results">
        {view === 'series' && result ? (
          <>
            <section className="signal-plot-panel" aria-labelledby="fourier-series-title">
              <div className="signal-plot-heading">
                <div>
                  <h2 id="fourier-series-title">Function and partial sum</h2>
                  <p>
                    {sampleCount} samples · {state.harmonics} of 40 available terms
                  </p>
                </div>
                <div className="signal-key">
                  <span>
                    <i className="fourier-source-key" />
                    f(x)
                  </span>
                  <span>
                    <i />
                    Partial sum
                  </span>
                </div>
              </div>
              <SeriesPlot analysis={result} terms={state.harmonics} maxError={maxError} />
            </section>
            <section className="signal-plot-panel">
              <div className="signal-plot-heading">
                <div>
                  <h2>Reconstruction error</h2>
                  <p>RMS error at each harmonic count, evaluated on the same samples</p>
                </div>
              </div>
              <ErrorPlot errors={result.errors} selected={state.harmonics} />
            </section>
            <section className="signal-plot-panel fourier-coefficients">
              <div className="signal-plot-heading">
                <div>
                  <h2>Discrete Fourier coefficients</h2>
                  <p>f(x) ≈ a₀ + Σ[aₙ cos(2πnx/T) + bₙ sin(2πnx/T)]</p>
                </div>
              </div>
              <div
                className="fourier-table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Fourier coefficient table"
              >
                <table>
                  <thead>
                    <tr>
                      <th scope="col">n</th>
                      <th scope="col">aₙ (cosine)</th>
                      <th scope="col">bₙ (sine)</th>
                      <th scope="col">Amplitude</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.terms.slice(0, Math.min(12, state.harmonics)).map((term) => (
                      <tr key={term.harmonic}>
                        <th scope="row">{term.harmonic}</th>
                        <td>{term.a.toPrecision(5)}</td>
                        <td>{term.b.toPrecision(5)}</td>
                        <td>{term.amplitude.toPrecision(5)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <p className="fourier-limit">
              Coefficients use equally spaced rectangular samples over one period. A square wave rings near
              its jumps (Gibbs behavior); increasing terms narrows the ringing region but does not remove its
              limiting overshoot. Errors are sampled estimates, so a narrow feature between samples can be
              missed.
            </p>
          </>
        ) : view === 'spectrum' && spectrum ? (
          <>
            <section className="signal-plot-panel">
              <div className="signal-plot-heading">
                <div>
                  <h2>Frequency domain</h2>
                  <p>Single-sided discrete transform · {window} window</p>
                </div>
                <span className="signal-key">
                  <i className="spectrum-key" />
                  Magnitude
                </span>
              </div>
              <SpectrumPlot spectrum={spectrum.spectrum} period={state.period} />
            </section>
            <p className="fourier-limit">
              Amplitude is normalized by the selected window gain. Windowing reduces leakage but broadens
              peaks. This direct DFT is a finite sampled estimate, not a continuous transform or an analytic
              result.
            </p>
          </>
        ) : (
          <section className="signal-plot-panel fourier-invalid">
            <h2>Function needs attention</h2>
            <p>{series.error}</p>
          </section>
        )}
      </div>
    </section>
  )
}
