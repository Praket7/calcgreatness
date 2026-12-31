import { useState } from 'react'
import { Calculator } from 'lucide-react'
import {
  estimateCondition,
  projectOntoColumnSpace,
  qrFactor,
  singularValueDecomposition,
  MAX_MATRIX_DIMENSION,
  type ConditionResult,
  type ProjectionResult,
  type QRResult,
  type SVDResult,
} from '../lib/linearAlgebra'
import type { Matrix } from '../lib/matrix'
import { Modal } from './Modal'

type Draft = string[][]
type Mode = 'svd' | 'qr' | 'conditioning'
const initial: Draft = [
  ['12', '-51'],
  ['6', '167'],
  ['-4', '24'],
]
const resize = (grid: Draft, rows: number, cols: number): Draft =>
  Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => grid[r]?.[c] ?? '0'))
const parse = (grid: Draft): Matrix =>
  grid.map((row, r) =>
    row.map((value, c) => {
      if (!value.trim() || !Number.isFinite(Number(value)))
        throw new Error(`Enter a finite number in row ${r + 1}, column ${c + 1}.`)
      return Number(value)
    }),
  )
const format = (value: number) => Number(value.toPrecision(7)).toString()

function MatrixEditor({ grid, onChange }: { grid: Draft; onChange: (value: Draft) => void }) {
  const rows = grid.length,
    cols = grid[0].length
  const setDimension = (axis: 'rows' | 'columns', value: string) => {
    if (!/^\d+$/.test(value)) return
    const count = Number(value)
    if (count >= 1 && count <= MAX_MATRIX_DIMENSION)
      onChange(resize(grid, axis === 'rows' ? count : rows, axis === 'columns' ? count : cols))
  }
  return (
    <section className="la-input" aria-label="Input matrix A">
      <div className="la-input-head">
        <strong>Matrix A</strong>
        <div className="matrix-dimensions">
          <label>
            Rows
            <input
              aria-label="Matrix A rows"
              type="number"
              min="1"
              max={MAX_MATRIX_DIMENSION}
              value={rows}
              onChange={(event) => setDimension('rows', event.target.value)}
            />
          </label>
          <span>×</span>
          <label>
            Columns
            <input
              aria-label="Matrix A columns"
              type="number"
              min="1"
              max={MAX_MATRIX_DIMENSION}
              value={cols}
              onChange={(event) => setDimension('columns', event.target.value)}
            />
          </label>
        </div>
      </div>
      <div className="la-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(52px, 1fr))` }}>
        {grid.flatMap((row, r) =>
          row.map((value, c) => (
            <input
              key={`${r}-${c}`}
              aria-label={`Matrix A row ${r + 1} column ${c + 1}`}
              inputMode="decimal"
              value={value}
              onChange={(event) => {
                const next = grid.map((line) => [...line])
                next[r][c] = event.target.value
                onChange(next)
              }}
            />
          )),
        )}
      </div>
      <p>Use 1 to {MAX_MATRIX_DIMENSION} rows and columns. Entries must be finite real numbers.</p>
    </section>
  )
}

function MatrixResult({ label, matrix }: { label: string; matrix: Matrix }) {
  return (
    <section className="la-result-matrix" aria-label={label}>
      <h3>
        {label}{' '}
        <span>
          {matrix.length} × {matrix[0].length}
        </span>
      </h3>
      <div
        className="la-grid"
        style={{ gridTemplateColumns: `repeat(${matrix[0].length}, minmax(52px, 1fr))` }}
      >
        {matrix.flatMap((row, r) =>
          row.map((value, c) => <output key={`${r}-${c}`}>{format(value)}</output>),
        )}
      </div>
    </section>
  )
}

function QRResults({ result }: { result: QRResult }) {
  return (
    <section className="la-results" aria-live="polite" aria-label="QR factorization results">
      <div className="la-summary">
        <div>
          <span>Numerical rank</span>
          <strong>{result.rank}</strong>
        </div>
        <div>
          <span>Relative reconstruction error</span>
          <strong>{result.reconstructionError.toExponential(2)}</strong>
        </div>
        <div>
          <span>Orthogonality error</span>
          <strong>{result.orthogonalityError.toExponential(2)}</strong>
        </div>
      </div>
      <div className="la-matrices">
        <MatrixResult label="Q · orthogonal basis" matrix={result.q} />
        <MatrixResult label="R · upper trapezoidal" matrix={result.r} />
      </div>
      <p className="la-note">
        Householder QR without column pivoting. Q is square; R has the same shape as A. Rank uses a
        scale-relative floating-point threshold.
      </p>
    </section>
  )
}

function ConditionResults({ result }: { result: ConditionResult }) {
  return (
    <section className="la-results" aria-live="polite" aria-label="Condition number results">
      <h3>Norm condition numbers</h3>
      <dl className="la-condition-values">
        <div>
          <dt>κ₁(A)</dt>
          <dd>{result.condition1.toPrecision(7)}</dd>
          <dt>‖A‖₁</dt>
          <dd>{result.norm1.toPrecision(7)}</dd>
        </div>
        <div>
          <dt>κ∞(A)</dt>
          <dd>{result.conditionInfinity.toPrecision(7)}</dd>
          <dt>‖A‖∞</dt>
          <dd>{result.normInfinity.toPrecision(7)}</dd>
        </div>
      </dl>
      <p className="la-note">
        Computed as ‖A‖ · ‖A⁻¹‖ using partial-pivoting elimination in JavaScript floating-point arithmetic.
        These are norm-specific condition numbers, not a 2-norm/SVD estimate; rounding can be significant for
        ill-conditioned matrices.
      </p>
    </section>
  )
}

function VectorEditor({ values, onChange }: { values: Draft; onChange: (values: Draft) => void }) {
  return (
    <fieldset className="svd-vector">
      <legend>Vector b</legend>
      <p>Project b onto the column space of A and find the least-squares solution.</p>
      <div className="svd-vector-grid">
        {values.map(([value], index) => (
          <label key={index}>
            b{index + 1}
            <input
              aria-label={`Vector b value ${index + 1}`}
              inputMode="decimal"
              value={value}
              onChange={(event) => {
                const next = values.map((row) => [...row])
                next[index][0] = event.target.value
                onChange(next)
              }}
            />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function ProjectionResults({ result }: { result: ProjectionResult }) {
  const vector = (values: number[]) => `[${values.map(format).join(', ')}]`
  const geometry =
    result.projection.length === 2
      ? (() => {
          const [bx, by] = result.projection.map(
            (_, index) => result.projection[index] + result.residual[index],
          )
          const [px, py] = result.projection
          const extent = Math.max(1, Math.abs(bx), Math.abs(by), Math.abs(px), Math.abs(py))
          const scale = 82 / extent,
            origin = 110
          const point = (x: number, y: number) => `${origin + x * scale},${origin - y * scale}`
          return (
            <svg
              className="svd-projection-plot"
              viewBox="0 0 220 220"
              role="img"
              aria-label={`In the plane, b is (${format(bx)}, ${format(by)}), its projection onto the column space is (${format(px)}, ${format(py)}), and the residual connects the projection to b.`}
            >
              <defs>
                <marker id="svd-arrow-b" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                  <path d="M0,0 L7,3.5 L0,7 z" fill="#6254db" />
                </marker>
                <marker id="svd-arrow-p" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                  <path d="M0,0 L7,3.5 L0,7 z" fill="#287b72" />
                </marker>
                <marker id="svd-arrow-r" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                  <path d="M0,0 L7,3.5 L0,7 z" fill="#d17d39" />
                </marker>
              </defs>
              <line x1="12" y1={origin} x2="208" y2={origin} stroke="#c8ced8" />
              <line x1={origin} y1="12" x2={origin} y2="208" stroke="#c8ced8" />
              <line
                x1={origin}
                y1={origin}
                x2={point(px, py).split(',')[0]}
                y2={point(px, py).split(',')[1]}
                stroke="#287b72"
                strokeWidth="3"
                markerEnd="url(#svd-arrow-p)"
              />
              <line
                x1={origin}
                y1={origin}
                x2={point(bx, by).split(',')[0]}
                y2={point(bx, by).split(',')[1]}
                stroke="#6254db"
                strokeWidth="2.5"
                markerEnd="url(#svd-arrow-b)"
              />
              <line
                x1={point(px, py).split(',')[0]}
                y1={point(px, py).split(',')[1]}
                x2={point(bx, by).split(',')[0]}
                y2={point(bx, by).split(',')[1]}
                stroke="#d17d39"
                strokeWidth="2"
                strokeDasharray="5 4"
                markerEnd="url(#svd-arrow-r)"
              />
            </svg>
          )
        })()
      : null
  return (
    <section className="svd-projection" aria-label="Geometric projection results">
      <h3>Projection onto col(A)</h3>
      <dl>
        <dt>Least-squares coefficients x = A⁺b</dt>
        <dd>{vector(result.coefficients)}</dd>
        <dt>Projected vector Ax</dt>
        <dd>{vector(result.projection)}</dd>
        <dt>Residual b − Ax</dt>
        <dd>{vector(result.residual)}</dd>
        <dt>Residual length ‖b − Ax‖₂</dt>
        <dd>{format(result.residualNorm)}</dd>
      </dl>
      {geometry && (
        <div className="svd-projection-visual">
          <span>In the plane</span>
          {geometry}
          <div>
            <span>
              <i className="svd-b" />b
            </span>
            <span>
              <i className="svd-p" />
              projection
            </span>
            <span>
              <i className="svd-r" />
              residual
            </span>
          </div>
        </div>
      )}
      <p>
        The residual is perpendicular to every column of A (up to floating-point rounding). For rank-deficient
        A, x is the minimum-length least-squares solution.
      </p>
    </section>
  )
}

function SVDResults({ result, projection }: { result: SVDResult; projection: ProjectionResult }) {
  const sigma = result.singularValues.map((value, row) =>
    result.singularValues.map((_, col) => (row === col ? value : 0)),
  )
  return (
    <section className="la-results" aria-live="polite" aria-label="Singular value decomposition results">
      <div className="la-summary">
        <div>
          <span>Numerical rank</span>
          <strong>
            {result.rank} of {result.singularValues.length}
          </strong>
        </div>
        <div>
          <span>Singular values</span>
          <strong>{result.singularValues.map(format).join(', ')}</strong>
        </div>
        <div>
          <span>Relative reconstruction error</span>
          <strong>{result.reconstructionError.toExponential(2)}</strong>
        </div>
        <div>
          <span>U orthogonality error</span>
          <strong>{result.orthogonalityError.toExponential(2)}</strong>
        </div>
        <div>
          <span>Rank tolerance</span>
          <strong>{result.tolerance.toExponential(2)}</strong>
        </div>
      </div>
      <p className="svd-identity">
        A = UΣVᵀ · Σ keeps {result.rank} singular value{result.rank === 1 ? '' : 's'} above the numerical rank
        tolerance.
      </p>
      <div className="la-matrices">
        <MatrixResult label="U · left singular vectors" matrix={result.u} />
        <MatrixResult label="Σ · singular values" matrix={sigma} />
        <MatrixResult label="Vᵀ · right singular vectors" matrix={result.vt} />
        <MatrixResult label="A⁺ · Moore–Penrose pseudoinverse" matrix={result.pseudoinverse} />
      </div>
      <ProjectionResults result={projection} />
      <p className="la-note">
        Thin real SVD by one-sided Jacobi rotations in JavaScript floating-point arithmetic. Rank uses max(σ)
        × machine epsilon × max(rows, columns) × 8; values at or below this threshold are treated as zero.
        This is intended for small educational matrices, not high-precision or large-scale numerical work.
      </p>
    </section>
  )
}

export function LinearAlgebraWorkspace({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('svd'),
    [grid, setGrid] = useState<Draft>(initial)
  const [vector, setVector] = useState<Draft>([['1'], ['2'], ['4']])
  const [result, setResult] = useState<
      QRResult | ConditionResult | { svd: SVDResult; projection: ProjectionResult } | null
    >(null),
    [error, setError] = useState('')
  const run = () => {
    setError('')
    setResult(null)
    try {
      const matrix = parse(grid)
      if (mode === 'svd') {
        const decomposition = singularValueDecomposition(matrix)
        setResult({
          svd: decomposition,
          projection: projectOntoColumnSpace(
            matrix,
            parse(vector).map((row) => row[0]),
            decomposition,
          ),
        })
      } else setResult(mode === 'qr' ? qrFactor(matrix) : estimateCondition(matrix))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not calculate this result.')
    }
  }
  const changeGrid = (value: Draft) => {
    setGrid(value)
    setVector((current) => resize(current, value.length, 1))
    setResult(null)
    setError('')
  }
  const changeMode = (next: Mode) => {
    setMode(next)
    setResult(null)
    setError('')
  }
  return (
    <Modal title="Linear algebra workbench" onClose={onClose} wide>
      <div className="linear-algebra-workspace">
        <p className="la-intro">
          Explore matrix structure, solve least-squares problems, or estimate sensitivity.
        </p>
        <div className="la-tabs" role="group" aria-label="Linear algebra operation">
          <button type="button" aria-pressed={mode === 'svd'} onClick={() => changeMode('svd')}>
            SVD explorer
          </button>
          <button type="button" aria-pressed={mode === 'qr'} onClick={() => changeMode('qr')}>
            QR factorization
          </button>
          <button
            type="button"
            aria-pressed={mode === 'conditioning'}
            onClick={() => changeMode('conditioning')}
          >
            Conditioning
          </button>
        </div>
        <MatrixEditor grid={grid} onChange={changeGrid} />
        {mode === 'svd' && (
          <VectorEditor
            values={vector}
            onChange={(value) => {
              setVector(value)
              setResult(null)
              setError('')
            }}
          />
        )}
        <div className="la-actions">
          <p>
            {mode === 'svd'
              ? 'Works for rectangular and rank-deficient matrices.'
              : mode === 'qr'
                ? 'Works for rectangular matrices, including rank-deficient inputs.'
                : 'Requires a square, nonsingular matrix.'}
          </p>
          <button type="button" className="primary-button" onClick={run}>
            <Calculator size={16} />
            {mode === 'svd' ? 'Decompose matrix' : mode === 'qr' ? 'Factor matrix' : 'Estimate conditioning'}
          </button>
        </div>
        {error && (
          <p className="lab-error" role="alert">
            {error}
          </p>
        )}
        {result &&
          (mode === 'svd' ? (
            <SVDResults
              result={(result as { svd: SVDResult; projection: ProjectionResult }).svd}
              projection={(result as { svd: SVDResult; projection: ProjectionResult }).projection}
            />
          ) : mode === 'qr' ? (
            <QRResults result={result as QRResult} />
          ) : (
            <ConditionResults result={result as ConditionResult} />
          ))}
      </div>
    </Modal>
  )
}
