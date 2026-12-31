import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUp, BookOpen, Plus, Trash2 } from 'lucide-react'
import {
  evaluateNotebook,
  MAX_NOTEBOOK_CELLS,
  newNotebookCell,
  type Notebook,
  type NotebookCell,
} from '../lib/notebook'
import { persistSpecializedState, useSpecializedState } from '../lib/specializedWorkspace'

function moveCell(cells: NotebookCell[], id: string, offset: number): NotebookCell[] {
  const index = cells.findIndex((cell) => cell.id === id),
    next = index + offset
  if (index < 0 || next < 0 || next >= cells.length) return cells
  const moved = [...cells]
  ;[moved[index], moved[next]] = [moved[next], moved[index]]
  return moved
}

function downloadNotebook(
  notebook: Notebook,
  results: ReturnType<typeof evaluateNotebook>,
  format: 'json' | 'csv',
) {
  const escape = (value: string) => `"${value.replaceAll('"', '""')}"`
  const contents =
    format === 'json'
      ? JSON.stringify(
          {
            ...notebook,
            results: results.map((result, index) => ({
              cellId: notebook.cells[index]?.id,
              name: notebook.cells[index]?.name,
              ...result,
            })),
          },
          null,
          2,
        )
      : [
          'name,expression,result,status',
          ...notebook.cells.map((cell, index) => {
            const result = results[index]
            return [cell.name, cell.expression, result.status === 'ok' ? result.formatted : '', result.status]
              .map(escape)
              .join(',')
          }),
        ].join('\n')
  const blob = new Blob([contents], {
    type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob),
    link = document.createElement('a')
  link.href = url
  link.download = `calcgreatness-notebook.${format}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function CalculationNotebook() {
  const [notebook, setNotebook] = useSpecializedState('notebook', false)
  const [saveError, setSaveError] = useState(false)
  const nameInputs = useRef(new Map<string, HTMLInputElement>())
  const pendingFocus = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (pendingFocus.current) {
      nameInputs.current.get(pendingFocus.current)?.focus()
      pendingFocus.current = null
    }
  }, [notebook.cells])
  const latestNotebook = useRef(notebook)
  latestNotebook.current = notebook
  const results = useMemo(() => evaluateNotebook(notebook), [notebook])

  useEffect(() => {
    const timer = window.setTimeout(() => setSaveError(!persistSpecializedState('notebook', notebook)), 250)
    return () => window.clearTimeout(timer)
  }, [notebook])

  useEffect(
    () => () => {
      persistSpecializedState('notebook', latestNotebook.current)
    },
    [],
  )

  const updateCell = (id: string, patch: Partial<NotebookCell>) =>
    setNotebook((current) => ({
      ...current,
      cells: current.cells.map((cell) => (cell.id === id ? { ...cell, ...patch } : cell)),
    }))
  const addCell = () => {
    if (notebook.cells.length >= MAX_NOTEBOOK_CELLS) return
    const cell = newNotebookCell(notebook.cells.length)
    pendingFocus.current = cell.id
    setNotebook((current) => ({ ...current, cells: [...current.cells, cell] }))
  }

  return (
    <section className="notebook-workspace" aria-labelledby="notebook-title">
      <header className="notebook-heading">
        <div>
          <p className="notebook-kicker">CALCGREATNESS / WORKSPACE</p>
          <h1 id="notebook-title">Calculation notebook</h1>
          <p className="notebook-intro">
            Keep named calculations together. Reference any result by name, including cells below.
          </p>
        </div>
        <div className="notebook-actions">
          <button
            className="secondary-button"
            disabled={!notebook.cells.length}
            onClick={() => downloadNotebook(notebook, results, 'csv')}
          >
            <ArrowDownToLine size={16} /> Export results
          </button>
          <button
            className="secondary-button"
            disabled={!notebook.cells.length}
            onClick={() => downloadNotebook(notebook, results, 'json')}
          >
            <ArrowDownToLine size={16} /> Export notebook
          </button>
          <button
            className="primary-button"
            disabled={notebook.cells.length >= MAX_NOTEBOOK_CELLS}
            onClick={addCell}
          >
            <Plus size={17} /> Add cell
          </button>
        </div>
      </header>
      {saveError && (
        <p className="notebook-save-error" role="alert">
          Couldn’t save this notebook in browser storage.
        </p>
      )}
      {!notebook.cells.length ? (
        <div className="notebook-empty">
          <BookOpen size={22} aria-hidden="true" />
          <div>
            <h2>Start with a calculation</h2>
            <p>Add a cell, give its result a name, and use that name in another expression.</p>
          </div>
          <button className="secondary-button" onClick={addCell}>
            <Plus size={16} /> Add first cell
          </button>
        </div>
      ) : (
        <ol className="notebook-cells" aria-label="Calculation cells">
          {notebook.cells.map((cell, index) => {
            const result = results[index]
            return (
              <li className="notebook-cell" key={cell.id}>
                <div className="notebook-cell-gutter">
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <span
                    className={
                      result.status === 'ok'
                        ? 'cell-status ready'
                        : result.status === 'error'
                          ? 'cell-status failed'
                          : 'cell-status'
                    }
                    aria-label={result.status}
                  />
                </div>
                <div className="notebook-cell-main">
                  <div className="notebook-inputs">
                    <label className="notebook-name-label">
                      Result name
                      <input
                        ref={(element) => {
                          if (element) nameInputs.current.set(cell.id, element)
                          else nameInputs.current.delete(cell.id)
                        }}
                        aria-label={`Cell ${index + 1} result name`}
                        value={cell.name}
                        maxLength={32}
                        spellCheck={false}
                        onChange={(event) => updateCell(cell.id, { name: event.target.value })}
                      />
                    </label>
                    <label className="notebook-expression-label">
                      Expression
                      <input
                        aria-label={`Cell ${index + 1} expression`}
                        value={cell.expression}
                        maxLength={512}
                        placeholder="e.g. sqrt(144) + 3"
                        spellCheck={false}
                        onChange={(event) => updateCell(cell.id, { expression: event.target.value })}
                      />
                    </label>
                  </div>
                  <div
                    className={result.status === 'error' ? 'notebook-result error' : 'notebook-result'}
                    aria-live="polite"
                  >
                    {result.status === 'ok' ? (
                      <>
                        <span>{cell.name}</span>
                        <strong>{result.formatted}</strong>
                      </>
                    ) : result.status === 'error' ? (
                      <span role="alert">{result.message}</span>
                    ) : (
                      <span className="notebook-hint">Enter an expression to calculate this result.</span>
                    )}
                  </div>
                </div>
                <div className="notebook-cell-actions">
                  <button
                    className="icon-button"
                    aria-label={`Move cell ${index + 1} up`}
                    title="Move up"
                    disabled={index === 0}
                    onClick={() =>
                      setNotebook((current) => ({ ...current, cells: moveCell(current.cells, cell.id, -1) }))
                    }
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Move cell ${index + 1} down`}
                    title="Move down"
                    disabled={index === notebook.cells.length - 1}
                    onClick={() =>
                      setNotebook((current) => ({ ...current, cells: moveCell(current.cells, cell.id, 1) }))
                    }
                  >
                    <ArrowUp className="move-down-icon" size={16} />
                  </button>
                  <button
                    className="icon-button notebook-delete"
                    aria-label={`Delete cell ${index + 1}`}
                    title="Delete cell"
                    onClick={() =>
                      setNotebook((current) => ({
                        ...current,
                        cells: current.cells.filter((item) => item.id !== cell.id),
                      }))
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
      )}
      {!!notebook.cells.length && (
        <div className="notebook-footnote">
          {saveError ? 'Changes not saved' : 'Saved on this device'} · {notebook.cells.length} of{' '}
          {MAX_NOTEBOOK_CELLS} cells
        </div>
      )}
    </section>
  )
}
