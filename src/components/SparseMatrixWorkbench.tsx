import { useMemo, useState } from 'react'
import { Calculator } from 'lucide-react'
import {
  checkPositiveDefinite,
  solveConjugateGradient,
  solveJacobi,
  toCSR,
  type IterativeResult,
  type SparseEntry,
} from '../lib/sparseMatrix'

const example = '1,1,4\n1,2,-1\n2,1,-1\n2,2,4\n2,3,-1\n3,2,-1\n3,3,3'
const format = (value: number) => Number(value.toPrecision(7)).toString()

function parseEntries(text: string, rows: number, columns: number): SparseEntry[] {
  return text
    .split('\n')
    .map((line, index) => {
      if (!line.trim()) return null
      const parts = line.split(',').map((part) => part.trim())
      if (parts.length !== 3 || parts.some((part) => !part))
        throw new Error(`Line ${index + 1}: enter row, column, value.`)
      const [row, column, value] = parts.map(Number)
      if (!Number.isInteger(row) || !Number.isInteger(column) || !Number.isFinite(value))
        throw new Error(`Line ${index + 1}: row and column must be integers and value must be finite.`)
      return { row: row - 1, column: column - 1, value }
    })
    .filter((entry): entry is SparseEntry => entry !== null)
    .map((entry) => {
      if (entry.row < 0 || entry.row >= rows || entry.column < 0 || entry.column >= columns)
        throw new Error(`Coordinates use 1-based indices within ${rows} rows and ${columns} columns.`)
      return entry
    })
}

function ResidualHistory({ history }: { history: number[] }) {
  const width = 560,
    height = 112,
    pad = 12
  const maxLog = Math.max(0, ...history.map((value) => Math.log10(Math.max(value, 1e-16))))
  const minLog = Math.min(-16, ...history.map((value) => Math.log10(Math.max(value, 1e-16))))
  const points = history
    .map((value, index) => {
      const x = history.length === 1 ? pad : pad + (index * (width - pad * 2)) / (history.length - 1)
      const y =
        pad +
        ((maxLog - Math.log10(Math.max(value, 1e-16))) * (height - pad * 2)) / Math.max(1, maxLog - minLog)
      return `${x},${y}`
    })
    .join(' ')
  return (
    <section className="sparse-history" aria-label="Residual history">
      <div className="sparse-section-heading">
        <h3>Residual history</h3>
        <span>{history.length - 1} iterations</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Relative residual decreased from ${history[0].toExponential(2)} to ${history.at(-1)!.toExponential(2)} over ${history.length - 1} iterations.`}
      >
        <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="#d8dce6" />
        <polyline
          points={points}
          fill="none"
          stroke="#6254db"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {history.length < 2 && <circle cx={pad} cy={height / 2} r="3" fill="#6254db" />}
      </svg>
      <div className="sparse-history-labels">
        <span>Iteration 0</span>
        <span>{history.at(-1)!.toExponential(2)} relative residual</span>
      </div>
    </section>
  )
}

export function SparseMatrixWorkbench() {
  const [rowsText, setRowsText] = useState('3'),
    [columnsText, setColumnsText] = useState('3')
  const [entriesText, setEntriesText] = useState(example),
    [rhsText, setRhsText] = useState('2, 4, 7')
  const [method, setMethod] = useState<'cg' | 'jacobi'>('cg'),
    [toleranceText, setToleranceText] = useState('1e-8'),
    [iterationsText, setIterationsText] = useState('100')
  const [result, setResult] = useState<IterativeResult | null>(null),
    [error, setError] = useState('')
  const parsed = useMemo(() => {
    try {
      const rows = Number(rowsText),
        columns = Number(columnsText)
      const matrix = toCSR(rows, columns, parseEntries(entriesText, rows, columns))
      return { matrix, error: '' }
    } catch (failure) {
      return {
        matrix: null,
        error: failure instanceof Error ? failure.message : 'Invalid sparse matrix input.',
      }
    }
  }, [rowsText, columnsText, entriesText])
  const positive = parsed.matrix ? checkPositiveDefinite(parsed.matrix) : null
  const solve = () => {
    setError('')
    setResult(null)
    try {
      if (!parsed.matrix) throw new Error(parsed.error)
      const rhs = rhsText
        .split(',')
        .map((value) => value.trim())
        .map(Number)
      if (
        rhsText.split(',').some((value) => !value.trim()) ||
        rhs.length !== parsed.matrix.rows ||
        rhs.some((value) => !Number.isFinite(value))
      )
        throw new Error(`Enter ${parsed.matrix.rows} finite comma-separated right-hand-side values.`)
      const options = { tolerance: Number(toleranceText), maxIterations: Number(iterationsText) }
      setResult(
        method === 'cg'
          ? solveConjugateGradient(parsed.matrix, rhs, options)
          : solveJacobi(parsed.matrix, rhs, options),
      )
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to solve this system.')
    }
  }
  const csr = parsed.matrix
  return (
    <section className="sparse-workbench" aria-label="Sparse matrix workbench">
      <p className="sparse-intro">
        Enter nonzero entries as row, column, value (1-based). Duplicate coordinates are summed and exact
        zeros are omitted from CSR storage.
      </p>
      <div className="sparse-input-layout">
        <section className="sparse-input-panel">
          <div className="sparse-dimensions">
            <label>
              Rows
              <input
                type="number"
                min="1"
                max="256"
                value={rowsText}
                onChange={(event) => {
                  setRowsText(event.target.value)
                  setResult(null)
                  setError('')
                }}
              />
            </label>
            <span aria-hidden="true">×</span>
            <label>
              Columns
              <input
                type="number"
                min="1"
                max="256"
                value={columnsText}
                onChange={(event) => {
                  setColumnsText(event.target.value)
                  setResult(null)
                  setError('')
                }}
              />
            </label>
          </div>
          <label className="sparse-entries-label" htmlFor="sparse-coordinates">
            Coordinate entries
          </label>
          <textarea
            id="sparse-coordinates"
            rows={7}
            spellCheck={false}
            value={entriesText}
            onChange={(event) => {
              setEntriesText(event.target.value)
              setResult(null)
              setError('')
            }}
            aria-describedby="sparse-entry-help"
          />
          <p id="sparse-entry-help">One entry per line: row, column, value. Blank lines are ignored.</p>
          <label className="sparse-rhs-label">
            Right-hand side b
            <input
              value={rhsText}
              onChange={(event) => {
                setRhsText(event.target.value)
                setResult(null)
                setError('')
              }}
              inputMode="decimal"
              aria-describedby="sparse-rhs-help"
            />
          </label>
          <p id="sparse-rhs-help">Comma-separated, one value per matrix row.</p>
        </section>
        <section className="sparse-storage" aria-label="Compressed sparse row storage">
          <div className="sparse-section-heading">
            <h3>CSR storage</h3>
            <span>{csr ? `${csr.values.length} stored values` : 'Waiting for valid input'}</span>
          </div>
          {csr ? (
            <>
              <p className="sparse-storage-line">
                <strong>values</strong>
                <code>[{csr.values.map(format).join(', ')}]</code>
              </p>
              <p className="sparse-storage-line">
                <strong>column indices</strong>
                <code>[{csr.columnIndices.join(', ')}]</code>
              </p>
              <p className="sparse-storage-line">
                <strong>row pointers</strong>
                <code>[{csr.rowPointers.join(', ')}]</code>
              </p>
              <p className="sparse-storage-foot">
                {csr.rows} × {csr.columns}: {csr.rows * csr.columns} dense slots → {csr.values.length} stored
                values
              </p>
              {positive && (
                <p className={`sparse-pd ${positive.positiveDefinite ? 'is-positive' : ''}`} role="status">
                  <strong>{positive.positiveDefinite ? 'Positive definite' : 'Not positive definite'}</strong>
                  <span>{positive.reason}</span>
                </p>
              )}
            </>
          ) : (
            <p className="sparse-inline-error" role="alert">
              {parsed.error}
            </p>
          )}
        </section>
      </div>
      <div className="sparse-solver-controls">
        <label>
          Solver
          <select
            value={method}
            onChange={(event) => {
              setMethod(event.target.value as 'cg' | 'jacobi')
              setResult(null)
              setError('')
            }}
          >
            <option value="cg">Conjugate gradient</option>
            <option value="jacobi">Jacobi iteration</option>
          </select>
        </label>
        <label>
          Relative tolerance
          <input
            value={toleranceText}
            onChange={(event) => {
              setToleranceText(event.target.value)
              setResult(null)
              setError('')
            }}
            inputMode="decimal"
          />
        </label>
        <label>
          Maximum iterations
          <input
            type="number"
            min="1"
            max="10000"
            value={iterationsText}
            onChange={(event) => {
              setIterationsText(event.target.value)
              setResult(null)
              setError('')
            }}
          />
        </label>
        <button type="button" className="primary-button" onClick={solve}>
          <Calculator size={16} />
          {method === 'cg' ? 'Solve with CG' : 'Run Jacobi'}
        </button>
      </div>
      {error && (
        <p className="lab-error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <section className="sparse-results" aria-live="polite" aria-label="Iterative solver results">
          <div className="sparse-result-summary">
            <div>
              <span>Status</span>
              <strong>{result.converged ? 'Converged' : 'Iteration limit reached'}</strong>
            </div>
            <div>
              <span>Iterations</span>
              <strong>{result.iterations}</strong>
            </div>
            <div>
              <span>Relative residual</span>
              <strong>{result.relativeResidual.toExponential(3)}</strong>
            </div>
          </div>
          <p className="sparse-solution">
            <strong>Approximate solution x</strong>
            <code>[{result.solution.map(format).join(', ')}]</code>
          </p>
          <ResidualHistory history={result.residualHistory} />
          <p className="sparse-limit">
            Residuals are recomputed from A·x − b in JavaScript double precision. Convergence is based on the
            relative 2-norm residual; this is not a certified error bound on x.
          </p>
        </section>
      )}
      <p className="sparse-limit">
        Positive-definite status uses symmetry and pivotless Cholesky with a scale-relative floating-point
        threshold. The check can be sensitive for ill-conditioned matrices; CSR input is retained, but this
        educational check may incur dense Cholesky fill and is intended for matrices up to 256 × 256.
      </p>
    </section>
  )
}
