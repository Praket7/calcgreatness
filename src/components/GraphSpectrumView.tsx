import { useMemo, useState } from 'react'
import { formatValue } from '../lib/math'
import { analyzeGraphSpectrum, type LaplacianKind } from '../lib/graphSpectral'
import type { Network } from '../lib/graphTheory'

export function GraphSpectrumView({ network }: { network: Network }) {
  const [kind, setKind] = useState<LaplacianKind>('combinatorial')
  const [modeIndex, setModeIndex] = useState(1)
  const result = useMemo(() => {
    try {
      return { value: analyzeGraphSpectrum(network, kind), error: '' }
    } catch (cause) {
      return { value: null, error: cause instanceof Error ? cause.message : 'Could not analyze this graph.' }
    }
  }, [network, kind])
  const spectrum = result.value
  const selected = spectrum?.modes[Math.min(modeIndex, (spectrum?.modes.length ?? 1) - 1)]
  const labels = network.nodes.map((node) => node.label)
  const points = selected?.vector ?? []
  const min = Math.min(-1e-9, ...points),
    max = Math.max(1e-9, ...points)
  const y = (value: number) => 18 + ((max - value) / (max - min)) * 174
  const x = (index: number) => (labels.length < 2 ? 300 : 38 + (index * 524) / (labels.length - 1))
  const polyline = points.map((value, index) => `${x(index)},${y(value)}`).join(' ')
  return (
    <section className="spectrum-view" aria-labelledby="spectrum-title">
      <header className="spectrum-heading">
        <div>
          <h2 id="spectrum-title">Laplacian spectrum</h2>
          <p>Eigenvalues describe connectivity; eigenvectors show how each mode varies across nodes.</p>
        </div>
        <label>
          Laplacian
          <select
            value={kind}
            onChange={(event) => {
              setKind(event.target.value as LaplacianKind)
              setModeIndex(1)
            }}
          >
            <option value="combinatorial">Combinatorial</option>
            <option value="normalized">Normalized</option>
          </select>
        </label>
      </header>
      {result.error ? (
        <p className="network-error" role="alert">
          {result.error}
        </p>
      ) : (
        spectrum && (
          <>
            <div className="spectrum-summary" aria-live="polite">
              <strong>
                {spectrum.components.length} connected component{spectrum.components.length === 1 ? '' : 's'}
              </strong>
              <span>{spectrum.components.map((component) => component.join(', ')).join(' · ')}</span>
            </div>
            <div
              className="spectrum-eigenvalues"
              role="group"
              aria-label="Sorted eigenvalues, select a mode to plot"
            >
              {spectrum.modes.map((mode, index) => (
                <button
                  key={index}
                  className={
                    index === Math.min(modeIndex, spectrum.modes.length - 1)
                      ? 'spectrum-eigenvalue selected'
                      : 'spectrum-eigenvalue'
                  }
                  onClick={() => setModeIndex(index)}
                  aria-pressed={index === Math.min(modeIndex, spectrum.modes.length - 1)}
                >
                  <span>λ{index}</span>
                  <strong>{formatValue(mode.value)}</strong>
                </button>
              ))}
            </div>
            {selected && (
              <section className="spectrum-plot-section">
                <div className="spectrum-plot-heading">
                  <div>
                    <h3>Mode {Math.min(modeIndex, spectrum.modes.length - 1)} across nodes</h3>
                    <p>Each point is the eigenvector value for the node below it.</p>
                  </div>
                  <span>λ = {formatValue(selected.value)}</span>
                </div>
                <div className="spectrum-plot-scroll">
                  <svg
                    className="spectrum-plot"
                    viewBox="0 0 600 240"
                    role="img"
                    aria-label={`Eigenvector mode ${Math.min(modeIndex, spectrum.modes.length - 1)} for nodes ${labels.join(', ')}`}
                  >
                    <line x1="38" x2="562" y1={y(0)} y2={y(0)} className="spectrum-zero" />
                    <polyline points={polyline} className="spectrum-line" />
                    {points.map((value, index) => (
                      <g key={network.nodes[index]!.id}>
                        <circle cx={x(index)} cy={y(value)} r="4" className="spectrum-point" />
                        <text x={x(index)} y="220" textAnchor="middle" className="spectrum-label">
                          {labels[index]}
                        </text>
                        <text x={x(index)} y={y(value) - 9} textAnchor="middle" className="spectrum-value">
                          {formatValue(value)}
                        </text>
                      </g>
                    ))}
                    <text x="38" y="12" className="spectrum-axis-label">
                      eigenvector value
                    </text>
                  </svg>
                </div>
              </section>
            )}
            <p className="spectrum-note">
              <strong>Reading the result.</strong> The number of zero eigenvalues equals the number of
              connected components (up to numerical tolerance). For a connected graph, the second-smallest
              eigenvalue is algebraic connectivity; a larger value indicates stronger connectivity under this
              Laplacian. Eigenvector signs are arbitrary, and repeated eigenvalues can have different valid
              bases.
            </p>
            <p className="spectrum-note">
              This uses a symmetric Jacobi eigensolver in JavaScript (up to 80 nodes). Weights are
              non-negative and undirected; zero-weight connections do not join components. Values are
              floating-point estimates.
            </p>
          </>
        )
      )}
    </section>
  )
}
