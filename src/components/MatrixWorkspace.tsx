import { useState } from 'react'
import { Calculator, MoveUpRight } from 'lucide-react'
import {
  MAX_MATRIX_DIMENSION,
  operateMatrix,
  type EigenPair,
  type Matrix,
  type MatrixOperation,
  type MatrixStep,
} from '../lib/matrix'
import { Modal } from './Modal'
import { SparseMatrixWorkbench } from './SparseMatrixWorkbench'

type Draft = string[][]
const initialA = [
    ['1', '2'],
    ['3', '4'],
  ],
  initialB = [
    ['5', '6'],
    ['7', '8'],
  ]
const resize = (grid: Draft, rows: number, cols: number): Draft =>
  Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => grid[r]?.[c] ?? '0'))
const parse = (grid: Draft): Matrix =>
  grid.map((row, r) =>
    row.map((value, c) => {
      if (!value.trim() || !Number.isFinite(Number(value)))
        throw new Error(`Enter a finite number in ${String.fromCharCode(65 + c)}${r + 1}.`)
      return Number(value)
    }),
  )
const print = (matrix: Matrix) => matrix.map((row) => row.map((value) => Number(value.toPrecision(8))))
const scalarText = (value: EigenPair['value']) => {
  if (typeof value === 'number') return Number(value.toPrecision(7)).toString()
  const re = Math.abs(value.re) < 1e-10 ? 0 : Number(value.re.toPrecision(7))
  const im = Math.abs(value.im) < 1e-10 ? 0 : Number(value.im.toPrecision(7))
  if (!im) return String(re)
  const imaginary = `${Math.abs(im) === 1 ? '' : Math.abs(im)}i`
  return `${re || im < 0 ? re : ''}${re ? (im < 0 ? ' − ' : ' + ') : im < 0 ? '−' : ''}${imaginary}`
}

function TransformationView({ matrix }: { matrix: Matrix }) {
  const center = 120
  const corners = [
    [0, 0],
    [matrix[0][0], matrix[1][0]],
    [matrix[0][0] + matrix[0][1], matrix[1][0] + matrix[1][1]],
    [matrix[0][1], matrix[1][1]],
  ]
  const extent = Math.max(1, ...corners.flat().map(Math.abs)),
    scale = 100 / extent
  const point = (x: number, y: number) => `${center + x * scale},${center - y * scale}`
  return (
    <section className="matrix-geometry" aria-label="Two dimensional transformation preview">
      <div className="matrix-geometry-title">
        <div>
          <strong>Transformation in the plane</strong>
          <span>Basis vectors and the unit square after applying A</span>
        </div>
        <MoveUpRight size={17} />
      </div>
      <svg
        viewBox="0 0 240 240"
        role="img"
        aria-label={`The unit square maps to a parallelogram with corners ${corners.map(([x, y]) => `(${Number(x.toPrecision(3))}, ${Number(y.toPrecision(3))})`).join(', ')}`}
      >
        <defs>
          <pattern id="matrix-grid" width="15" height="15" patternUnits="userSpaceOnUse">
            <path d="M 15 0 L 0 0 0 15" fill="none" stroke="#edf0f5" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="240" height="240" fill="url(#matrix-grid)" />
        <line x1="0" y1={center} x2="240" y2={center} stroke="#aab2c0" />
        <line x1={center} y1="0" x2={center} y2="240" stroke="#aab2c0" />
        <polygon
          points={corners.map(([x, y]) => point(x, y)).join(' ')}
          fill="rgba(98,84,219,.12)"
          stroke="#6254db"
          strokeWidth="2"
        />
        <line
          x1={center}
          y1={center}
          x2={center + matrix[0][0] * scale}
          y2={center - matrix[1][0] * scale}
          stroke="#287b72"
          strokeWidth="3"
        />
        <line
          x1={center}
          y1={center}
          x2={center + matrix[0][1] * scale}
          y2={center - matrix[1][1] * scale}
          stroke="#d17d39"
          strokeWidth="3"
        />
        <circle cx={center} cy={center} r="3" fill="#465168" />
      </svg>
      <div className="matrix-geometry-legend">
        <span>
          <i className="basis-x" />A e₁
        </span>
        <span>
          <i className="basis-y" />A e₂
        </span>
        <span>
          <i className="unit-square" />
          Mapped unit square
        </span>
      </div>
    </section>
  )
}

function MatrixEditor({
  name,
  grid,
  onChange,
}: {
  name: string
  grid: Draft
  onChange: (grid: Draft) => void
}) {
  const rows = grid.length,
    cols = grid[0].length
  const dimension = (axis: 'rows' | 'columns', value: string) => {
    if (!/^\d+$/.test(value)) return
    const count = Number(value)
    if (count < 1 || count > MAX_MATRIX_DIMENSION) return
    onChange(resize(grid, axis === 'rows' ? count : rows, axis === 'columns' ? count : cols))
  }
  return (
    <section className="matrix-card" aria-label={`Matrix ${name}`}>
      <div className="matrix-card-head">
        <strong>Matrix {name}</strong>
        <div className="matrix-dimensions">
          <label>
            Rows
            <input
              aria-label={`Matrix ${name} rows`}
              type="number"
              min="1"
              max={MAX_MATRIX_DIMENSION}
              value={rows}
              onChange={(e) => dimension('rows', e.target.value)}
            />
          </label>
          <span>×</span>
          <label>
            Columns
            <input
              aria-label={`Matrix ${name} columns`}
              type="number"
              min="1"
              max={MAX_MATRIX_DIMENSION}
              value={cols}
              onChange={(e) => dimension('columns', e.target.value)}
            />
          </label>
        </div>
      </div>
      <div className="matrix-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(52px, 1fr))` }}>
        {grid.flatMap((row, r) =>
          row.map((value, c) => (
            <input
              key={`${r}-${c}`}
              aria-label={`Matrix ${name} row ${r + 1} column ${c + 1}`}
              inputMode="decimal"
              value={value}
              onChange={(e) => {
                const next = grid.map((line) => [...line])
                next[r][c] = e.target.value
                onChange(next)
              }}
            />
          )),
        )}
      </div>
    </section>
  )
}

function MatrixView({ matrix, label }: { matrix: Matrix; label?: string }) {
  return (
    <div className="matrix-view" aria-label={label ?? 'Matrix result'}>
      {label && <strong>{label}</strong>}
      <div
        className="matrix-grid read-only"
        style={{ gridTemplateColumns: `repeat(${matrix[0].length}, minmax(52px, 1fr))` }}
      >
        {matrix.flatMap((row, r) =>
          row.map((value, c) => <output key={`${r}-${c}`}>{Number(value.toPrecision(7))}</output>),
        )}
      </div>
    </div>
  )
}

const operations: { value: MatrixOperation; label: string; usesB?: boolean }[] = [
  { value: 'add', label: 'A + B', usesB: true },
  { value: 'subtract', label: 'A − B', usesB: true },
  { value: 'multiply', label: 'A × B', usesB: true },
  { value: 'transpose', label: 'Transpose A' },
  { value: 'determinant', label: 'Determinant of A' },
  { value: 'inverse', label: 'Inverse of A' },
  { value: 'rref', label: 'Row reduce A (RREF)' },
  { value: 'eigen', label: 'Eigenvalues & eigenvectors' },
]

export function MatrixWorkspace({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<'matrix' | 'sparse'>('matrix')
  const [a, setA] = useState<Draft>(initialA),
    [b, setB] = useState<Draft>(initialB)
  const [operation, setOperation] = useState<MatrixOperation>('rref')
  const [result, setResult] = useState<Matrix | number | MatrixStep[] | EigenPair[] | null>(null),
    [error, setError] = useState('')
  const selected = operations.find((item) => item.value === operation)!
  let transformation: Matrix | null = null
  if (a.length === 2 && a[0].length === 2) {
    try {
      transformation = parse(a)
    } catch {
      /* Keep the preview hidden while entries are incomplete. */
    }
  }
  const run = () => {
    setError('')
    setResult(null)
    try {
      setResult(operateMatrix(parse(a), operation, selected.usesB ? parse(b) : undefined))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to calculate this matrix operation.')
    }
  }
  return (
    <Modal title="Matrix workspace" onClose={onClose} wide>
      <div className="matrix-workspace">
        <div className="matrix-workspace-tabs" role="group" aria-label="Matrix tools">
          <button type="button" aria-pressed={view === 'matrix'} onClick={() => setView('matrix')}>
            Matrix operations
          </button>
          <button type="button" aria-pressed={view === 'sparse'} onClick={() => setView('sparse')}>
            Sparse solver
          </button>
        </div>
        {view === 'sparse' ? (
          <SparseMatrixWorkbench />
        ) : (
          <>
            <p className="matrix-intro">
              Edit matrix entries and dimensions, then choose an operation. Matrices are limited to{' '}
              {MAX_MATRIX_DIMENSION} × {MAX_MATRIX_DIMENSION}.
            </p>
            <div className="matrix-editors">
              <MatrixEditor name="A" grid={a} onChange={setA} />
              {selected.usesB && <MatrixEditor name="B" grid={b} onChange={setB} />}
            </div>
            <div className="matrix-operation">
              <label>
                Operation
                <select
                  value={operation}
                  onChange={(e) => {
                    setOperation(e.target.value as MatrixOperation)
                    setResult(null)
                    setError('')
                  }}
                >
                  {operations.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <button className="primary-button" onClick={run}>
                <Calculator size={16} /> Calculate
              </button>
            </div>
            {error && (
              <div className="lab-error" role="alert">
                {error}
              </div>
            )}
            {operation === 'eigen' && Array.isArray(result) && result.length > 0 && 'value' in result[0] && (
              <section
                className="matrix-eigen-results"
                aria-live="polite"
                aria-label="Eigenvalue and eigenvector results"
              >
                <div className="matrix-eigen-heading">
                  <div>
                    <h3>Eigenpairs</h3>
                    <p>Each vector v satisfies Av = λv. Values are approximate.</p>
                  </div>
                  <span>
                    {a.length} × {a.length}
                  </span>
                </div>
                <div className="matrix-eigen-list">
                  {(result as EigenPair[]).map((pair, index) => (
                    <article className="matrix-eigen-pair" key={index}>
                      <div className="matrix-eigen-value">
                        <span>Eigenvalue λ{index + 1}</span>
                        <strong>{scalarText(pair.value)}</strong>
                      </div>
                      <div className="matrix-eigen-vector">
                        <span>Eigenvector v{index + 1}</span>
                        <code>[{pair.vector.map(scalarText).join(', ')}]</code>
                      </div>
                    </article>
                  ))}
                </div>
                {result.length < a.length && (
                  <p className="matrix-eigen-note">
                    This matrix has fewer independent eigenvectors than its dimension.
                  </p>
                )}
              </section>
            )}
            {typeof result === 'number' && (
              <section className="matrix-output" role="status">
                <strong>Determinant</strong>
                <output>{Number(result.toPrecision(10))}</output>
              </section>
            )}
            {operation === 'rref' &&
              Array.isArray(result) &&
              result.length > 0 &&
              'explanation' in result[0] && (
                <section className="matrix-steps" aria-label="Row reduction steps" role="status">
                  <h3>
                    Row reduction steps <span>{(result as MatrixStep[]).length - 1} row operations</span>
                  </h3>
                  {(result as MatrixStep[]).map((step, index) => (
                    <article className="matrix-step" key={index}>
                      <p>
                        <span>{index + 1}</span>
                        {step.explanation}
                      </p>
                      <MatrixView matrix={print(step.matrix)} />
                    </article>
                  ))}
                </section>
              )}
            {operation !== 'rref' &&
              Array.isArray(result) &&
              result.length > 0 &&
              Array.isArray(result[0]) && <MatrixView matrix={print(result as Matrix)} label="Result" />}
            {transformation && <TransformationView matrix={transformation} />}
          </>
        )}
      </div>
    </Modal>
  )
}
