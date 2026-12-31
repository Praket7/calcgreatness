import { FormattedInput } from './FormattedInput'
import { useMemo, useState } from 'react'
import { analyzeRealDomain } from '../lib/realDomain'
import { Modal } from './Modal'

const examples = [
  { label: 'Rational function', expression: '(x^2-1)/(x-1)' },
  { label: 'Square root', expression: 'sqrt(x+2)' },
  { label: 'Logarithm', expression: 'ln(x^2-4)' },
  { label: 'Two restrictions', expression: 'sqrt(x+1)/(x-2)' },
]
const X0 = 46,
  X1 = 654,
  Y0 = 18,
  Y1 = 258

export function RealDomainInspector({ onClose }: { onClose: () => void }) {
  const [expression, setExpression] = useState(examples[0].expression)
  const [range, setRange] = useState('6')
  const parsedRange = Number(range)
  const validRange = Number.isFinite(parsedRange) && parsedRange >= 1 && parsedRange <= 100
  const analysis = useMemo(() => {
    try {
      return { value: analyzeRealDomain(expression), error: '' }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'Could not analyze this expression.',
      }
    }
  }, [expression])
  const bound = validRange ? parsedRange : 6
  const yBound = Math.max(4, Math.min(100, bound * 2))
  const xPixel = (x: number) => X0 + ((x + bound) / (2 * bound)) * (X1 - X0)
  const yPixel = (y: number) => Y1 - ((y + yBound) / (2 * yBound)) * (Y1 - Y0)
  const path = useMemo(() => {
    if (!analysis.value) return ''
    let d = '',
      open = false
    for (let i = 0; i <= 1000; i++) {
      const x = -bound + (2 * bound * i) / 1000,
        y = analysis.value.evaluate(x)
      if (y === null || Math.abs(y) > yBound * 1.08) {
        open = false
        continue
      }
      d += `${open ? 'L' : 'M'}${xPixel(x).toFixed(2)},${yPixel(y).toFixed(2)} `
      open = true
    }
    return d
  }, [analysis.value, bound, yBound])
  return (
    <Modal title="Real function domain inspector" onClose={onClose} extraWide>
      <main className="real-domain">
        <div className="rd-controls">
          <label>
            Example
            <select
              value={examples.findIndex((item) => item.expression === expression)}
              onChange={(event) =>
                setExpression(examples[Number(event.target.value)]?.expression ?? expression)
              }
            >
              {examples.map((item, index) => (
                <option value={index} key={item.label}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="rd-expression">
            Function f(x)
            <FormattedInput
              value={expression}
              maxLength={180}
              spellCheck={false}
              aria-describedby="rd-help"
              onChange={(event) => setExpression(event.target.value)}
            />
          </label>
          <label>
            Graph half-width
            <input
              type="number"
              min="1"
              max="100"
              step="any"
              value={range}
              onChange={(event) => setRange(event.target.value)}
            />
          </label>
          <p id="rd-help">
            Use x, arithmetic, integer powers, sqrt, ln/log, abs, sin/cos, inverse trig, and exp.
          </p>
        </div>
        {!validRange && (
          <p className="rd-error" role="alert">
            Graph half-width must be a finite number from 1 to 100.
          </p>
        )}
        {analysis.error && (
          <p className="rd-error" role="alert">
            {analysis.error}
          </p>
        )}
        {analysis.value && (
          <>
            <figure
              className="rd-graph"
              aria-label={`Graph of ${analysis.value.expression}, x from minus ${bound} to ${bound}. Dashed vertical lines mark excluded inputs.`}
            >
              <svg
                viewBox="0 0 680 290"
                role="img"
                aria-label={`Graph of f of x equals ${analysis.value.expression}.`}
              >
                <rect x="0" y="0" width="680" height="290" fill="#fff" />
                {[0, 1, 2, 3, 4, 5, 6].map((i) => {
                  const x = X0 + ((X1 - X0) * i) / 6,
                    y = Y0 + ((Y1 - Y0) * i) / 4
                  return (
                    <g key={i}>
                      <line x1={x} x2={x} y1={Y0} y2={Y1} className="rd-grid" />
                      <line x1={X0} x2={X1} y1={y} y2={y} className="rd-grid" />
                    </g>
                  )
                })}
                <line x1={X0} x2={X1} y1={yPixel(0)} y2={yPixel(0)} className="rd-axis" />
                <line x1={xPixel(0)} x2={xPixel(0)} y1={Y0} y2={Y1} className="rd-axis" />
                {analysis.value.excludedPoints
                  .filter((x) => x >= -bound && x <= bound)
                  .map((x) => (
                    <g key={x}>
                      <line x1={xPixel(x)} x2={xPixel(x)} y1={Y0} y2={Y1} className="rd-hole-line" />
                      <circle cx={xPixel(x)} cy={yPixel(0)} r="5" className="rd-hole" />
                      <text x={xPixel(x)} y={Y1 + 18} textAnchor="middle">
                        {Number(x.toPrecision(5))}
                      </text>
                    </g>
                  ))}
                <path d={path} className="rd-function" />
                <text x={X0} y="282" textAnchor="middle">
                  −{bound}
                </text>
                <text x={X1} y="282" textAnchor="middle">
                  {bound}
                </text>
              </svg>
              <figcaption>
                Dashed lines show excluded inputs. The curve is sampled for display; it does not determine the
                interval result.
              </figcaption>
            </figure>
            <section className="rd-results" aria-live="polite">
              <div>
                <h2>Real domain</h2>
                <p className="rd-intervals">
                  {analysis.value.intervals.length ? analysis.value.intervals.join(' ∪ ') : '∅'}
                </p>
              </div>
              <div>
                <h2>Excluded points</h2>
                <p>
                  {analysis.value.excludedPoints.length
                    ? analysis.value.excludedPoints.map((x) => `x = ${Number(x.toPrecision(8))}`).join(', ')
                    : 'None'}
                </p>
              </div>
              <div>
                <h2>Restrictions found</h2>
                <p>
                  {analysis.value.restrictions.length
                    ? analysis.value.restrictions.join('; ')
                    : 'No real-domain restrictions found.'}
                </p>
              </div>
            </section>
            <p className="rd-limit">
              This inspector derives restrictions from denominators, square roots, logarithms, and inverse
              trig, then solves their boundary equations when they are polynomial of degree at most 2.
              Higher-degree or non-polynomial restriction boundaries are reported as unsupported. Tangent is
              excluded because its periodic poles need a separate interval model. Floating-point roots can be
              imprecise near repeated roots.
            </p>
          </>
        )}
      </main>
    </Modal>
  )
}
