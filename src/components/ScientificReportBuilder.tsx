import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, FileText, X } from 'lucide-react'
import {
  createScientificReport,
  reportCalculationSummary,
  validateScientificReport,
  type ScientificReport,
} from '../lib/report'
import type { Workspace } from '../lib/types'

function download(report: ScientificReport) {
  const blob = new Blob([`${JSON.stringify(report, null, 2)}\n`], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${
    report.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'scientific-report'
  }.calcgreatness-report.json`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

export function ScientificReportBuilder({
  workspace,
  onClose,
}: {
  workspace: Workspace
  onClose: () => void
}) {
  const [purpose, setPurpose] = useState('')
  const [assumptions, setAssumptions] = useState('')
  const [preview, setPreview] = useState<ScientificReport | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const report = useMemo(() => {
    try {
      return createScientificReport(workspace, { purpose, assumptions })
    } catch {
      return null
    }
  }, [workspace, purpose, assumptions])

  const importFile = async (file?: File) => {
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      setError(true)
      setMessage('Report file must be 10 MB or smaller.')
      return
    }
    try {
      const validation = validateScientificReport(JSON.parse(await file.text()))
      if (!validation.ok) {
        setError(true)
        setMessage(validation.message)
        setPreview(null)
        return
      }
      setPreview(validation.report)
      setError(false)
      setMessage(
        `Validated version ${validation.report.version} · ${reportCalculationSummary(validation.report)}`,
      )
    } catch {
      setError(true)
      setMessage('Could not read this JSON report. Check that the file is complete and valid JSON.')
      setPreview(null)
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const sourceTables = workspace.rows.filter((row) => row.kind === 'table')
  const sourceExpressions = workspace.rows.filter((row) => row.kind === 'expression' && row.expr.trim())
  const failed = report?.calculations.filter((item) => item.error) ?? []

  useEffect(() => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const dialog = document.querySelector<HTMLElement>('.report-workspace')
      const focusable = dialog
        ? [
            ...dialog.querySelectorAll<HTMLElement>(
              'button:not([disabled]), textarea:not([disabled]), input:not([disabled])',
            ),
          ].filter((element) => element.offsetParent !== null)
        : []
      if (!focusable.length) return
      const first = focusable[0],
        last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      returnFocusRef.current?.focus()
    }
  }, [onClose])

  return (
    <section className="report-workspace" aria-labelledby="report-title" role="dialog" aria-modal="true">
      <header className="report-heading">
        <div>
          <p className="report-kicker">CALCGREATNESS / EXPORT</p>
          <h1 id="report-title">Scientific report</h1>
          <p>Package the current graph with its calculations, plot data, datasets, and assumptions.</p>
        </div>
        <button
          ref={closeRef}
          className="tool-button report-close"
          onClick={onClose}
          aria-label="Close scientific report builder"
        >
          <X size={20} />
        </button>
      </header>

      <div className="report-layout">
        <section className="report-form" aria-label="Report details">
          <div className="report-context">
            <FileText size={19} />
            <div>
              <strong>{workspace.title}</strong>
              <span>
                {sourceExpressions.length} expression{sourceExpressions.length === 1 ? '' : 's'} ·{' '}
                {sourceTables.length} dataset{sourceTables.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>
          <label className="report-field">
            Purpose
            <textarea
              value={purpose}
              maxLength={2_000}
              rows={3}
              placeholder="What question does this calculation address?"
              onChange={(event) => setPurpose(event.target.value)}
            />
            <small>{purpose.length}/2,000</small>
          </label>
          <label className="report-field">
            Assumptions and method notes
            <textarea
              value={assumptions}
              maxLength={20_000}
              rows={7}
              placeholder="Record units, input conditions, exclusions, and choices that affect interpretation."
              onChange={(event) => setAssumptions(event.target.value)}
            />
            <small>{assumptions.length.toLocaleString()}/20,000</small>
          </label>
          <div className="report-includes">
            <h2>Included in the export</h2>
            <ul>
              <li>Expression source, evaluated results, and any calculation errors</li>
              <li>Graph bounds, angle mode, annotations, and original table values</li>
              <li>{report?.reproducibility.sampleCount ?? 201} samples per explicit or parametric plot</li>
            </ul>
            {failed.length > 0 && (
              <p className="report-warning" role="status">
                {failed.length} expression{failed.length === 1 ? '' : 's'} could not be evaluated. Their
                source and error messages will still be included.
              </p>
            )}
          </div>
          <div className="report-actions">
            <button className="primary-button" disabled={!report} onClick={() => report && download(report)}>
              <ArrowDownToLine size={17} /> Export report JSON
            </button>
            <button className="secondary-button" onClick={() => fileRef.current?.click()}>
              <ArrowUpFromLine size={17} /> Validate an import
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(event) => void importFile(event.target.files?.[0])}
            />
          </div>
          <p className="report-help">
            Imports are checked and previewed here. They do not overwrite the current graph.
          </p>
        </section>

        <aside className="report-preview" aria-label="Report preview">
          <div className="report-preview-top">
            <span>REPORT CONTENTS</span>
            <span>Format v1</span>
          </div>
          <h2>{preview ? preview.title : workspace.title}</h2>
          {(preview?.purpose || purpose) && <p className="report-purpose">{preview?.purpose || purpose}</p>}
          <dl>
            <div>
              <dt>Expressions</dt>
              <dd>{preview?.calculations.length ?? report?.calculations.length ?? 0}</dd>
            </div>
            <div>
              <dt>Plots</dt>
              <dd>{preview?.plots.length ?? report?.plots.length ?? 0}</dd>
            </div>
            <div>
              <dt>Datasets</dt>
              <dd>{(preview?.workspace ?? workspace).rows.filter((row) => row.kind === 'table').length}</dd>
            </div>
            <div>
              <dt>Annotations</dt>
              <dd>{(preview?.workspace ?? workspace).annotations.points.length}</dd>
            </div>
            <div>
              <dt>Plot samples</dt>
              <dd>
                {preview?.plots.reduce((total, plot) => total + (plot.samples?.length ?? 0), 0) ??
                  report?.plots.reduce((total, plot) => total + (plot.samples?.length ?? 0), 0) ??
                  0}
              </dd>
            </div>
          </dl>
          {preview?.assumptions && (
            <div className="report-preview-notes">
              <h3>Assumptions</h3>
              <p>{preview.assumptions}</p>
            </div>
          )}
          <p className="report-limit">
            Implicit plots retain their expression and graph bounds; contour geometry is not sampled.
            Non-finite sample coordinates are omitted.
          </p>
          {message && (
            <p
              className={error ? 'report-import-message is-error' : 'report-import-message'}
              role={error ? 'alert' : 'status'}
            >
              {message}
            </p>
          )}
        </aside>
      </div>
    </section>
  )
}
