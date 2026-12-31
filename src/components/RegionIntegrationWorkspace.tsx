import { FormattedInput } from './FormattedInput'
import { useMemo, useState } from 'react'
import { integrateRegion } from '../lib/regionIntegration'

const fmt = (value: number) => Number(value.toPrecision(7)).toString()
export function RegionIntegrationWorkspace() {
  const [lower, setLower] = useState('x^2'),
    [upper, setUpper] = useState('4'),
    [xMin, setXMin] = useState('-2'),
    [xMax, setXMax] = useState('2'),
    [order, setOrder] = useState<'vertical' | 'horizontal'>('vertical')
  const calculation = useMemo(() => {
    try {
      return { result: integrateRegion({ lower, upper, xMin: Number(xMin), xMax: Number(xMax) }), error: '' }
    } catch (error) {
      return {
        result: null,
        error: error instanceof Error ? error.message : 'Could not evaluate this region.',
      }
    }
  }, [lower, upper, xMin, xMax])
  const result = calculation.result
  const domain = result
    ? {
        x0: Number(xMin),
        x1: Number(xMax),
        y0: Math.min(...result.polygon.map((p) => p.y)),
        y1: Math.max(...result.polygon.map((p) => p.y)),
      }
    : null
  const map = (x: number, y: number) =>
    domain
      ? `${40 + ((x - domain.x0) / (domain.x1 - domain.x0)) * 520},${360 - ((y - domain.y0) / (domain.y1 - domain.y0 || 1)) * 320}`
      : '0,0'
  const path = result ? `${result.polygon.map((p, i) => `${i ? 'L' : 'M'}${map(p.x, p.y)}`).join(' ')} Z` : ''
  return (
    <section className="region-workspace" aria-label="Parametric region integration workspace">
      <header className="region-heading">
        <div>
          <span className="eyebrow">DOUBLE INTEGRALS</span>
          <h1>Region integration</h1>
          <p>Describe a bounded region between two curves, then compare both slicing directions.</p>
        </div>
        <span className="surface-badge">∬R 1 dA</span>
      </header>
      <div className="region-layout">
        <aside className="region-controls">
          <label className="calculus-control">
            Lower boundary y = f(x)
            <FormattedInput
              aria-label="Lower boundary function of x"
              value={lower}
              onChange={(e) => setLower(e.target.value)}
              spellCheck={false}
            />
          </label>
          <label className="calculus-control">
            Upper boundary y = g(x)
            <FormattedInput
              aria-label="Upper boundary function of x"
              value={upper}
              onChange={(e) => setUpper(e.target.value)}
              spellCheck={false}
            />
          </label>
          <div className="region-bound-fields">
            <label className="calculus-control">
              x minimum
              <input
                aria-label="x minimum"
                type="number"
                step="any"
                value={xMin}
                onChange={(e) => setXMin(e.target.value)}
              />
            </label>
            <label className="calculus-control">
              x maximum
              <input
                aria-label="x maximum"
                type="number"
                step="any"
                value={xMax}
                onChange={(e) => setXMax(e.target.value)}
              />
            </label>
          </div>
          <fieldset className="region-order">
            <legend>Order of integration</legend>
            <label>
              <input
                type="radio"
                name="region-order"
                checked={order === 'vertical'}
                onChange={() => setOrder('vertical')}
              />{' '}
              dy dx <span>vertical slices</span>
            </label>
            <label>
              <input
                type="radio"
                name="region-order"
                checked={order === 'horizontal'}
                onChange={() => setOrder('horizontal')}
              />{' '}
              dx dy <span>horizontal slices</span>
            </label>
          </fieldset>
          <p className="region-scope">
            Supported region: one x interval with continuous, single-valued lower and upper boundaries. The
            curves must not cross.
          </p>
          {calculation.error && (
            <p className="workspace-error" role="alert">
              {calculation.error}
            </p>
          )}
        </aside>
        <div className="region-results">
          {result && domain ? (
            <>
              <svg
                className="region-plot"
                viewBox="0 0 600 400"
                role="img"
                aria-label={`Shaded region between y equals ${lower} and y equals ${upper}, from x ${xMin} to ${xMax}`}
              >
                <rect width="600" height="400" fill="#fff" />
                {Array.from({ length: 11 }, (_, i) => (
                  <g key={i}>
                    <line x1={40 + i * 52} y1="30" x2={40 + i * 52} y2="360" stroke="#edf0f5" />
                    <line x1="40" y1={30 + i * 33} x2="560" y2={30 + i * 33} stroke="#edf0f5" />
                  </g>
                ))}
                <path d={path} fill="#6254db" fillOpacity=".18" stroke="#6254db" strokeWidth="2" />
                <text x="40" y="385" fill="#778196" fontSize="12">
                  x = {fmt(domain.x0)}
                </text>
                <text x="560" y="385" textAnchor="end" fill="#778196" fontSize="12">
                  x = {fmt(domain.x1)}
                </text>
              </svg>
              <div className="region-estimates" aria-live="polite">
                <h2>Numerical area check</h2>
                <div className={order === 'vertical' ? 'chosen' : ''}>
                  <span>Vertical slices · ∫(g − f) dx</span>
                  <strong>{fmt(result.area)}</strong>
                </div>
                <div className={order === 'horizontal' ? 'chosen' : ''}>
                  <span>Horizontal slices · ∫ width(y) dy</span>
                  <strong>{fmt(result.reversedArea)}</strong>
                </div>
                <p>
                  Absolute difference: <code>{fmt(result.discrepancy)}</code> ·{' '}
                  {result.samples.toLocaleString()} sample slices
                </p>
              </div>
            </>
          ) : (
            <div className="region-empty" role="status">
              Enter two valid boundaries and an interval to plot the region.
            </div>
          )}
          <p className="region-limit-note">
            These are numerical checks using sampled boundaries and cross-sections. They are not symbolic
            antiderivatives or certified error bounds; narrow features between samples may be missed.
          </p>
        </div>
      </div>
    </section>
  )
}
