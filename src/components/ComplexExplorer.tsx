import { FormattedInput } from './FormattedInput'
import { useEffect, useMemo, useRef, useState } from 'react'
import { compileComplexFunction, domainColor, type ComplexPoint } from '../lib/domainColoring'
import {
  complexArgument,
  complexMagnitude,
  complexResult,
  type Complex,
  type ComplexOperation,
} from '../lib/complex'
import { formatValue } from '../lib/math'
import { Modal } from './Modal'
import { analyzeRationalResidues } from '../lib/residues'

const examples = [
  {
    label: '1 / z · simple pole',
    expression: '1/z',
    note: 'A simple pole at z = 0. The color cycles rapidly as |f(z)| grows without bound near the origin.',
    poles: [{ re: 0, im: 0 }],
    cut: '',
  },
  {
    label: '1 / (z² + 1) · two poles',
    expression: '1/(z^2+1)',
    note: 'Simple poles at z = i and z = −i, where the denominator vanishes. The dark cross marks show their exact locations.',
    poles: [
      { re: 0, im: 1 },
      { re: 0, im: -1 },
    ],
    cut: '',
  },
  {
    label: '√z · branch point',
    expression: 'sqrt(z)',
    note: 'The principal square root has a branch point at 0. Its principal branch cut lies on the negative real axis so the output stays single valued.',
    poles: [],
    cut: 'principal',
  },
  {
    label: 'log(z) · branch point',
    expression: 'log(z)',
    note: 'The principal logarithm is log|z| + i arg(z), with arg(z) in (−π, π]. The negative real axis is its branch cut; 0 is undefined.',
    poles: [{ re: 0, im: 0 }],
    cut: 'principal',
  },
  {
    label: 'z² · polynomial',
    expression: 'z^2',
    note: 'A polynomial has no poles or branch cuts. Watch the angle double as you move once around the origin.',
    poles: [],
    cut: '',
  },
  {
    label: 'Custom expression',
    expression: 'sin(z)/z',
    note: 'Enter a complex expression in z. Singularities and branch cuts are not inferred for custom expressions.',
    poles: [],
    cut: '',
  },
]
const operations: { value: ComplexOperation; label: string }[] = [
  { value: 'add', label: 'Add' },
  { value: 'subtract', label: 'Subtract' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'divide', label: 'Divide' },
]
const fmtPoint = (z: ComplexPoint) =>
  `${formatValue(z.re)} ${z.im < 0 ? '−' : '+'} ${formatValue(Math.abs(z.im))}i`

function Coloring({
  evaluate,
  expression,
  singularities,
  showCut,
  bound,
}: {
  evaluate: (z: ComplexPoint) => ComplexPoint | null
  expression: string
  singularities: ComplexPoint[]
  showCut: boolean
  bound: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d', { alpha: false })
    if (!element || !context) return
    const width = Math.min(
      680,
      Math.max(300, Math.round(element.clientWidth * Math.min(window.devicePixelRatio || 1, 1.5))),
    )
    const height = Math.round(width * 0.62)
    element.width = width
    element.height = height
    const image = context.createImageData(width, height)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const z = { re: ((x / (width - 1)) * 2 - 1) * bound, im: (1 - (y / (height - 1)) * 2) * bound }
        const [r, g, b] = domainColor(evaluate(z)),
          index = (y * width + x) * 4
        image.data[index] = r
        image.data[index + 1] = g
        image.data[index + 2] = b
        image.data[index + 3] = 255
      }
    context.putImageData(image, 0, 0)
  }, [evaluate, expression, bound])
  return (
    <div
      className="domain-plot"
      aria-label={`Domain coloring plot of ${expression}; horizontal axis is real z and vertical axis is imaginary z, each from minus ${bound} to ${bound}.`}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Domain coloring of f(z) = ${expression}. Hue shows output argument; brightness contours show output magnitude.`}
      />
      <svg className="domain-overlay" viewBox="0 0 500 310" preserveAspectRatio="none" aria-hidden="true">
        <path className="domain-axis" d="M0 155H500M250 0V310" />
        <text x="486" y="148">
          Re z
        </text>
        <text x="257" y="14">
          Im z
        </text>
        {showCut && <path className="domain-cut" d="M250 155H7" />}
        {singularities
          .filter((point) => Math.abs(point.re) <= bound && Math.abs(point.im) <= bound)
          .map((point, i) => (
            <g
              key={i}
              className="domain-pole"
              transform={`translate(${250 + (point.re * 250) / bound},${155 - (point.im * 155) / bound})`}
            >
              <circle r="7" />
              <path d="M-4-4L4 4M4-4L-4 4" />
            </g>
          ))}
      </svg>
    </div>
  )
}

export function ComplexExplorer({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'coloring' | 'arithmetic' | 'residues'>('coloring')
  const [example, setExample] = useState(0)
  const [expression, setExpression] = useState(examples[0].expression)
  const [range, setRange] = useState('2.5')
  const [a, setA] = useState({ re: 2, im: 1 }),
    [b, setB] = useState({ re: -1, im: 2 })
  const [operation, setOperation] = useState<ComplexOperation>('add')
  const [error, setError] = useState('')
  const [residueExpression, setResidueExpression] = useState('1/z')
  const [contourCenter, setContourCenter] = useState({ re: 0, im: 0 })
  const [contourRadius, setContourRadius] = useState('1.5')
  const [orientation, setOrientation] = useState<'ccw' | 'cw'>('ccw')
  const parsedRange = Number(range)
  const validRange = Number.isFinite(parsedRange) && parsedRange >= 0.25 && parsedRange <= 10
  const compiled = useMemo(() => {
    try {
      return { evaluate: compileComplexFunction(expression), error: '' }
    } catch (caught) {
      return {
        evaluate: (_: ComplexPoint) => null,
        error: caught instanceof Error ? caught.message : 'Expression could not be parsed.',
      }
    }
  }, [expression])
  const current = examples[example]
  const poles = example === 5 ? [] : current.poles
  const result = complexResult(a, b, operation)
  const residueResult = useMemo(() => {
    try {
      return {
        value: analyzeRationalResidues(residueExpression, contourCenter, Number(contourRadius), orientation),
        error: '',
      }
    } catch (caught) {
      return {
        value: null,
        error: caught instanceof Error ? caught.message : 'Could not analyze this rational function.',
      }
    }
  }, [residueExpression, contourCenter, contourRadius, orientation])
  const displayedRadius = Number(contourRadius)
  const residueExtent = residueResult.value
    ? Math.max(
        3.4,
        Math.abs(contourCenter.re) + displayedRadius,
        Math.abs(contourCenter.im) + displayedRadius,
        ...residueResult.value.poles.map((pole) =>
          Math.max(Math.abs(pole.point.re), Math.abs(pole.point.im)),
        ),
      ) * 1.08
    : 3.4
  const enclosedPoles =
    residueResult.value?.poles.filter(
      (p) => Math.hypot(p.point.re - contourCenter.re, p.point.im - contourCenter.im) < displayedRadius,
    ) ?? []
  const theoremIntegral = {
    re: enclosedPoles.reduce((s, p) => s + p.residue.re, 0) * 2 * Math.PI * (orientation === 'ccw' ? 1 : -1),
    im: enclosedPoles.reduce((s, p) => s + p.residue.im, 0) * 2 * Math.PI * (orientation === 'ccw' ? 1 : -1),
  }
  const commitExample = (index: number) => {
    setExample(index)
    setExpression(examples[index].expression)
  }
  const updateCoordinate = (which: 'a' | 'b', axis: 're' | 'im', value: string) => {
    const parsed = Number(value)
    if (!value.trim() || !Number.isFinite(parsed) || Math.abs(parsed) > 1e6) {
      setError('Enter a finite coordinate with absolute value at most 1,000,000.')
      return
    }
    setError('')
    ;(which === 'a' ? setA : setB)((previous) => ({ ...previous, [axis]: parsed }))
  }
  return (
    <Modal title="Complex function explorer" onClose={onClose} extraWide>
      <div className="domain-workspace">
        <div className="domain-tabs" role="group" aria-label="Complex explorer views">
          <button type="button" aria-pressed={tab === 'coloring'} onClick={() => setTab('coloring')}>
            Domain coloring
          </button>
          <button type="button" aria-pressed={tab === 'arithmetic'} onClick={() => setTab('arithmetic')}>
            Complex arithmetic
          </button>
          <button type="button" aria-pressed={tab === 'residues'} onClick={() => setTab('residues')}>
            Residue explorer
          </button>
        </div>
        {tab === 'residues' ? (
          <section className="residue-explorer" aria-label="Residue explorer">
            <div className="residue-controls">
              <label className="residue-function">
                Rational function f(z)
                <FormattedInput
                  aria-label="Rational function f of z"
                  value={residueExpression}
                  maxLength={180}
                  spellCheck={false}
                  onChange={(e) => setResidueExpression(e.target.value)}
                />
              </label>
              <label>
                Contour center · Re
                <input
                  aria-label="Contour center real part"
                  type="number"
                  step="any"
                  value={contourCenter.re}
                  onChange={(e) => setContourCenter((c) => ({ ...c, re: Number(e.target.value) }))}
                />
              </label>
              <label>
                Im
                <input
                  aria-label="Contour center imaginary part"
                  type="number"
                  step="any"
                  value={contourCenter.im}
                  onChange={(e) => setContourCenter((c) => ({ ...c, im: Number(e.target.value) }))}
                />
              </label>
              <label>
                Radius
                <input
                  aria-label="Contour radius"
                  type="number"
                  min="0.001"
                  max="100"
                  step="any"
                  value={contourRadius}
                  onChange={(e) => setContourRadius(e.target.value)}
                />
              </label>
              <label>
                Orientation
                <select
                  aria-label="Contour orientation"
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as 'ccw' | 'cw')}
                >
                  <option value="ccw">Counterclockwise</option>
                  <option value="cw">Clockwise</option>
                </select>
              </label>
            </div>
            <div className="residue-examples" aria-label="Load an example">
              <span>Examples</span>
              <button
                type="button"
                onClick={() => {
                  setResidueExpression('1/z')
                  setContourCenter({ re: 0, im: 0 })
                  setContourRadius('1.5')
                  setOrientation('ccw')
                }}
              >
                Simple pole · 1/z
              </button>
              <button
                type="button"
                onClick={() => {
                  setResidueExpression('1/(z-1)^2')
                  setContourCenter({ re: 1, im: 0 })
                  setContourRadius('0.8')
                  setOrientation('ccw')
                }}
              >
                Repeated pole · 1/(z−1)²
              </button>
              <button
                type="button"
                onClick={() => {
                  setResidueExpression('1/(z^2+1)')
                  setContourCenter({ re: 0, im: 0 })
                  setContourRadius('1.5')
                  setOrientation('ccw')
                }}
              >
                Two poles · 1/(z²+1)
              </button>
            </div>
            {residueResult.error && (
              <p className="domain-error" role="alert">
                {residueResult.error}
              </p>
            )}
            {residueResult.value && (
              <>
                <div
                  className="residue-visual"
                  role="img"
                  aria-label={`Complex plane with ${residueResult.value.enclosed} poles inside the ${orientation === 'ccw' ? 'counterclockwise' : 'clockwise'} circular contour.`}
                >
                  <svg
                    viewBox={`${-residueExtent} ${-residueExtent} ${residueExtent * 2} ${residueExtent * 2}`}
                    aria-hidden="true"
                  >
                    <path
                      className="residue-axis"
                      d={`M${-residueExtent * 0.97} 0H${residueExtent * 0.97}M0${-residueExtent * 0.97}V${residueExtent * 0.97}`}
                    />
                    <circle
                      className="residue-contour"
                      cx={contourCenter.re}
                      cy={-contourCenter.im}
                      r={Number(contourRadius)}
                    />
                    {residueResult.value.poles.map((pole, index) => (
                      <g
                        key={index}
                        className={
                          Math.hypot(pole.point.re - contourCenter.re, pole.point.im - contourCenter.im) <
                          Number(contourRadius)
                            ? 'residue-pole inside'
                            : 'residue-pole'
                        }
                        transform={`translate(${pole.point.re} ${-pole.point.im})`}
                      >
                        <circle r=".09" />
                        <path d="M-.13-.13L.13.13M.13-.13L-.13.13" />
                      </g>
                    ))}
                    <path
                      className="residue-arrow"
                      d={
                        orientation === 'ccw'
                          ? `M${contourCenter.re + displayedRadius * 0.7} ${-contourCenter.im - displayedRadius * 0.7}l${displayedRadius * 0.05} ${-displayedRadius * 0.1} ${displayedRadius * 0.12} ${displayedRadius * 0.09}`
                          : `M${contourCenter.re + displayedRadius * 0.7} ${-contourCenter.im - displayedRadius * 0.7}l${displayedRadius * 0.12} ${-displayedRadius * 0.09} ${displayedRadius * 0.05} ${displayedRadius * 0.1}`
                      }
                    />
                    <text x={residueExtent * 0.9} y="-.1">
                      Re z
                    </text>
                    <text x=".08" y={-residueExtent * 0.9}>
                      Im z
                    </text>
                  </svg>
                </div>
                <div className="residue-summary" aria-live="polite">
                  <div>
                    <span>Poles inside</span>
                    <strong>{residueResult.value.enclosed}</strong>
                  </div>
                  <div>
                    <span>Contour integral</span>
                    <code>{fmtPoint(residueResult.value.integral)}</code>
                  </div>
                  <div>
                    <span>Residue theorem estimate</span>
                    <code>{fmtPoint(theoremIntegral)}</code>
                  </div>
                </div>
                <div className="residue-table-wrap">
                  <table className="residue-table">
                    <caption>Detected poles and numerical residues</caption>
                    <thead>
                      <tr>
                        <th scope="col">Pole</th>
                        <th scope="col">Order</th>
                        <th scope="col">Residue</th>
                        <th scope="col">Contour</th>
                      </tr>
                    </thead>
                    <tbody>
                      {residueResult.value.poles.map((pole, index) => (
                        <tr key={index}>
                          <td>{fmtPoint(pole.point)}</td>
                          <td>{pole.order}</td>
                          <td>{fmtPoint(pole.residue)}</td>
                          <td>
                            {Math.hypot(pole.point.re - contourCenter.re, pole.point.im - contourCenter.im) <
                            Number(contourRadius)
                              ? 'Inside'
                              : 'Outside'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="residue-note">
                  Supports rational expressions in z with arithmetic and integer powers; denominator degree is
                  limited to 8. Pole locations and residues use floating-point root finding and numerical
                  contour integration. Very close poles or ill-conditioned denominators can be misclassified,
                  so verify delicate results independently. A contour through a pole is undefined; the residue
                  theorem requires no poles on the contour.
                </p>
              </>
            )}
          </section>
        ) : tab === 'coloring' ? (
          <>
            <div className="domain-controls">
              <label>
                Example
                <select value={example} onChange={(e) => commitExample(Number(e.target.value))}>
                  {examples.map((item, index) => (
                    <option value={index} key={item.label}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="domain-expression">
                Function f(z)
                <FormattedInput
                  value={expression}
                  maxLength={180}
                  spellCheck={false}
                  aria-describedby="domain-expression-help"
                  onChange={(e) => {
                    setExample(5)
                    setExpression(e.target.value)
                  }}
                />
              </label>
              <label>
                Half-width
                <input
                  inputMode="decimal"
                  value={range}
                  aria-label="Plot half-width"
                  onChange={(e) => setRange(e.target.value)}
                />
              </label>
              <p id="domain-expression-help">
                Use z, arithmetic, powers, and functions such as sin, sqrt, exp, and log.
              </p>
            </div>
            {compiled.error && (
              <p className="domain-error" role="alert">
                {compiled.error}
              </p>
            )}
            {!validRange && (
              <p className="domain-error" role="alert">
                Half-width must be a finite number from 0.25 to 10.
              </p>
            )}
            <Coloring
              evaluate={compiled.evaluate}
              expression={expression}
              singularities={poles}
              showCut={current.cut === 'principal'}
              bound={validRange ? parsedRange : 2.5}
            />
            <div className="domain-legend" aria-label="Color legend">
              <span>
                <i className="legend-angle" /> Hue · arg f(z)
              </span>
              <span>
                <i className="legend-magnitude" /> Contours · log magnitude
              </span>
              <span>
                <i className="legend-pole">×</i> Marked singularity
              </span>
              {current.cut && (
                <span>
                  <i className="legend-cut" /> Principal branch cut
                </span>
              )}
            </div>
            <section className="domain-explanation" aria-live="polite">
              <h3>{current.label.split(' · ')[1] ?? 'Function behavior'}</h3>
              <p>{current.note}</p>
              <details>
                <summary>How to read this plot</summary>
                <p>
                  Each point in the rectangle is an input z. Its output argument controls the hue; light and
                  dark contour bands repeat with logarithmic magnitude. Sampling is finite, so sharp features
                  can be missed between pixels.
                </p>
              </details>
            </section>
          </>
        ) : (
          <div className="domain-arithmetic">
            <p>
              Enter two complex numbers as real and imaginary parts. Result magnitude and principal argument
              update with each edit.
            </p>
            <div className="domain-arithmetic-inputs">
              {(
                [
                  { key: 'a', label: 'z₁', value: a },
                  { key: 'b', label: 'z₂', value: b },
                ] as const
              ).map(({ key, label, value }) => (
                <fieldset key={key}>
                  <legend>{label}</legend>
                  {(['re', 'im'] as const).map((axis) => (
                    <label key={axis}>
                      {axis === 're' ? 'Real' : 'Imaginary'}
                      <input
                        type="number"
                        step="any"
                        value={value[axis]}
                        onChange={(e) => updateCoordinate(key, axis, e.target.value)}
                      />
                    </label>
                  ))}
                </fieldset>
              ))}
              <label>
                Operation
                <select value={operation} onChange={(e) => setOperation(e.target.value as ComplexOperation)}>
                  {operations.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {error && (
              <p role="alert" className="domain-error">
                {error}
              </p>
            )}
            <section className="domain-arithmetic-result" aria-live="polite">
              <div>
                <span>Result</span>
                <strong>{fmtPoint(result)}</strong>
              </div>
              <div>
                <span>Magnitude</span>
                <strong>{formatValue(complexMagnitude(result))}</strong>
              </div>
              <div>
                <span>Principal argument</span>
                <strong>{formatValue(complexArgument(result))} rad</strong>
              </div>
            </section>
          </div>
        )}
      </div>
    </Modal>
  )
}
