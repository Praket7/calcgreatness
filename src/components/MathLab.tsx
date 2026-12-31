import { useState } from 'react'
import { ArrowUpRight, Calculator } from 'lucide-react'
import {
  compileExpression,
  derivative,
  findRoots,
  formatValue,
  integrate,
  numeric,
  parseFiniteBounds,
  solvePolynomialEquation,
  type Scope,
} from '../lib/math'
import { simplifyPolynomial } from '../lib/simplify'
import { Modal } from './Modal'
type Mode = 'Evaluate' | 'Calculus' | 'Roots' | 'Algebra' | 'Simplify' | 'Matrices' | 'Statistics'
export function MathLab({
  scope,
  names,
  degrees,
  onClose,
  onInsert,
  onOpenMatrices,
}: {
  scope: Scope
  names: string[]
  degrees: boolean
  onClose: () => void
  onInsert: (s: string) => void
  onOpenMatrices: () => void
}) {
  const [mode, setMode] = useState<Mode>('Evaluate'),
    [source, setSource] = useState('sin(pi/4)')
  const [operation, setOperation] = useState('Derivative'),
    [a, setA] = useState('-5'),
    [b, setB] = useState('5')
  const [matrixOp, setMatrixOp] = useState('det'),
    [statOp, setStatOp] = useState('mean')
  const [result, setResult] = useState(''),
    [insert, setInsert] = useState(''),
    [error, setError] = useState(''),
    [steps, setSteps] = useState<string[]>([])
  const changeMode = (m: Mode) => {
    setMode(m)
    setResult('')
    setError('')
    setInsert('')
    setSteps([])
    setSource(
      m === 'Evaluate'
        ? 'sin(pi/4)'
        : m === 'Matrices'
          ? '[[1,2],[3,4]]'
          : m === 'Statistics'
            ? '[2,4,4,6,9]'
            : m === 'Algebra'
              ? 'x^2 - 5*x + 6 = 0'
              : m === 'Simplify'
                ? '(x + 2)*(x - 2) + x*x'
                : 'x^3-3*x',
    )
  }
  const run = () => {
    setError('')
    setResult('')
    setInsert('')
    setSteps([])
    try {
      let value = '',
        expression = ''
      if (mode === 'Simplify') {
        value = simplifyPolynomial(source)
        expression = value
      } else if (mode === 'Algebra') {
        const solved = solvePolynomialEquation(source)
        value = solved.answer
        setSteps(solved.steps)
      } else if (mode === 'Calculus' && operation === 'Derivative') {
        value = derivative(source, 'x', degrees)
        expression = value
      } else if (mode === 'Calculus') {
        const [lower, upper] = parseFiniteBounds(a, b)
        const n = integrate(source, lower, upper, scope, names)
        if (!Number.isFinite(n)) throw new Error('The integral is not finite on this interval.')
        value = formatValue(n)
        expression = value
      } else if (mode === 'Roots') {
        const [lower, upper] = parseFiniteBounds(a, b)
        const roots = findRoots(source, lower, upper, scope, names)
        value = roots.length
          ? roots.map((r) => formatValue(r)).join(', ')
          : 'No roots found in this interval.'
        if (roots.length === 1) expression = `(${formatValue(roots[0])},0)`
      } else {
        const input =
          mode === 'Matrices'
            ? `${matrixOp}(${source})`
            : mode === 'Statistics'
              ? `${statOp}(${source})`
              : source
        const output = compileExpression(input, names)(scope)
        value = formatValue(output)
        if (Number.isFinite(numeric(output))) expression = value
      }
      setResult(value)
      setInsert(expression)
    } catch (e) {
      setError(e instanceof Error ? e.message.split('\n')[0] : 'Unable to compute result.')
    }
  }
  return (
    <Modal title="Math tools" onClose={onClose} wide>
      <div className="lab-tabs" role="tablist" aria-label="Math tool mode">
        {(['Evaluate', 'Calculus', 'Roots', 'Algebra', 'Simplify', 'Matrices', 'Statistics'] as Mode[]).map(
          (m) => (
            <button
              id={`math-tab-${m.toLowerCase()}`}
              role="tab"
              aria-controls="math-panel"
              aria-selected={mode === m}
              tabIndex={mode === m ? 0 : -1}
              key={m}
              className={mode === m ? 'chosen' : ''}
              onClick={() => (m === 'Matrices' ? onOpenMatrices() : changeMode(m))}
              onKeyDown={(e) => {
                const tabs = [
                  ...e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
                ]
                const i = tabs.indexOf(e.currentTarget)
                const next =
                  e.key === 'ArrowRight'
                    ? (i + 1) % tabs.length
                    : e.key === 'ArrowLeft'
                      ? (i + tabs.length - 1) % tabs.length
                      : e.key === 'Home'
                        ? 0
                        : e.key === 'End'
                          ? tabs.length - 1
                          : -1
                if (next >= 0) {
                  e.preventDefault()
                  tabs[next].focus()
                  tabs[next].click()
                }
              }}
            >
              {m}
            </button>
          ),
        )}
      </div>
      <div
        className="lab-body"
        id="math-panel"
        role="tabpanel"
        aria-labelledby={`math-tab-${mode.toLowerCase()}`}
        tabIndex={0}
      >
        {mode === 'Calculus' && (
          <label>
            Operation
            <select value={operation} onChange={(e) => setOperation(e.target.value)}>
              <option>Derivative</option>
              <option>Definite integral</option>
            </select>
          </label>
        )}
        {mode === 'Matrices' && (
          <label>
            Operation
            <select value={matrixOp} onChange={(e) => setMatrixOp(e.target.value)}>
              {['det', 'inv', 'transpose', 'norm', 'trace'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        {mode === 'Statistics' && (
          <label>
            Operation
            <select value={statOp} onChange={(e) => setStatOp(e.target.value)}>
              {['mean', 'median', 'std', 'variance', 'sum', 'min', 'max'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          {mode === 'Algebra'
            ? 'Equation'
            : mode === 'Matrices'
              ? 'Matrix'
              : mode === 'Statistics'
                ? 'Data list'
                : 'Expression'}
          <textarea value={source} onChange={(e) => setSource(e.target.value)} rows={2} spellCheck={false} />
        </label>
        {(mode === 'Roots' || (mode === 'Calculus' && operation === 'Definite integral')) && (
          <div className="lab-bounds">
            <label>
              Lower bound
              <input type="number" step="any" value={a} onChange={(e) => setA(e.target.value)} />
            </label>
            <label>
              Upper bound
              <input type="number" step="any" value={b} onChange={(e) => setB(e.target.value)} />
            </label>
          </div>
        )}
        <p className="lab-hint">
          {mode === 'Simplify'
            ? 'Combines and expands polynomial expressions with numeric coefficients, variables, +, −, ×, and integer powers 0–8. Division and functions are excluded to avoid changing where an expression is defined. Coefficients use floating-point arithmetic, so results are approximate identities.'
            : mode === 'Algebra'
              ? 'Step through exact linear and quadratic equations in x with rational coefficients. Non-square discriminants show decimal roots.'
              : mode === 'Roots'
                ? 'Find real zeros or solve an equation such as x^2 = 4 in the selected interval.'
                : mode === 'Calculus'
                  ? 'Differentiate with respect to x or integrate numerically over an interval.'
                  : mode === 'Matrices'
                    ? 'Use nested lists, for example [[1,2],[3,4]].'
                    : mode === 'Statistics'
                      ? 'Enter a list of numbers, for example [2,4,4,6,9].'
                      : 'Evaluate an expression using your graph’s defined variables and functions.'}
        </p>
        <button className="primary-button" onClick={run}>
          <Calculator size={16} /> Calculate
        </button>
        {error && (
          <div className="lab-error" role="alert">
            {error}
          </div>
        )}
        {result && (
          <div className="lab-result" role="status" aria-live="polite" aria-atomic="true">
            <span>Result</span>
            <pre>{result}</pre>
            {steps.length > 0 && (
              <ol className="algebra-steps" aria-label="Solution steps">
                {steps.map((step, index) => (
                  <li key={index}>{step}</li>
                ))}
              </ol>
            )}
            {insert && (
              <button
                className="secondary-button"
                onClick={() => {
                  onInsert(insert)
                  onClose()
                }}
              >
                <ArrowUpRight size={15} /> Add to graph
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
