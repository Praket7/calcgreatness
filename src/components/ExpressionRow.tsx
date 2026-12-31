import { useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Copy,
  MoreHorizontal,
  MoveDown,
  MoveUp,
  Pause,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { COLORS, type Row } from '../lib/types'
import type { CompiledRow } from '../lib/plots'
import { MathInput, type MathInputHandle } from './MathInput'
import { MAX_TABLE_POINTS } from '../lib/workspace'
import { formatValue } from '../lib/math'

interface Props {
  row: Row
  index: number
  active: boolean
  compiled?: CompiledRow
  playing: boolean
  autoFocus: boolean
  onSelect: () => void
  onUpdate: (patch: Partial<Row>) => void
  onDelete: () => void
  onDuplicate: () => void
  onMove: (n: number) => void
  onEnter: () => void
  onFocus: (h: MathInputHandle) => void
  onPlay: () => void
}
export function ExpressionRow({
  row,
  index,
  active,
  compiled,
  playing,
  autoFocus,
  onSelect,
  onUpdate,
  onDelete,
  onDuplicate,
  onMove,
  onEnter,
  onFocus,
  onPlay,
}: Props) {
  const [menu, setMenu] = useState(false),
    [range, setRange] = useState(false),
    [rangeError, setRangeError] = useState('')
  const [rangeDraft, setRangeDraft] = useState({ min: '-5', max: '5', step: '0.1' })
  const slider = compiled?.slider
  const parametric = compiled?.parametric
  const min = row.min ?? -5,
    max = row.max ?? 5,
    step = row.step ?? 0.1
  const parameterMin = row.min ?? -10,
    parameterMax = row.max ?? 10,
    parameter = row.parameter ?? parameterMin
  const setSlider = (value: number) => {
    if (!slider) return
    const n = formatValue(value)
    onUpdate({ latex: `${slider.name}=${n}`, expr: `${slider.name}=${n}` })
  }
  return (
    <div
      style={{ '--curve': row.color } as React.CSSProperties}
      className={`expression-row ${active ? 'selected' : ''} ${!row.visible ? 'muted' : ''}`}
      onPointerDown={onSelect}
    >
      <div className="row-gutter">
        <span className="row-index">{index + 1}</span>
        {(row.kind === 'expression' || row.kind === 'table') && (
          <button
            className="color-toggle"
            style={{ background: row.visible ? row.color : '#c9cdd3' }}
            aria-label={`${row.visible ? 'Hide' : 'Show'} ${row.kind === 'table' ? 'table' : 'expression'}`}
            title={row.visible ? 'Hide from graph' : 'Show on graph'}
            onClick={() => onUpdate({ visible: !row.visible })}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M3 15c4 0 4-8 8-8s4 10 10 7"
                fill="none"
                stroke="white"
                strokeWidth="2.7"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
        {row.kind === 'folder' && (
          <button
            className="folder-toggle"
            aria-label={row.collapsed ? 'Expand folder' : 'Collapse folder'}
            onClick={() => onUpdate({ collapsed: !row.collapsed })}
          >
            {row.collapsed ? <ChevronRight size={19} /> : <ChevronDown size={19} />}
          </button>
        )}
      </div>
      <div className="row-content">
        {row.kind === 'expression' && (
          <>
            <MathInput
              latex={row.latex}
              label={`Expression ${index + 1}`}
              autoFocus={autoFocus}
              onChange={(latex, expr) => onUpdate({ latex, expr })}
              onEnter={onEnter}
              onFocus={onFocus}
            />
            {compiled?.error && (
              <div className="row-error" role="alert">
                {compiled.error}
              </div>
            )}
            {compiled?.result && !slider && <div className="row-result">= {compiled.result}</div>}
            {slider && (
              <div className="slider-block">
                <div className="slider-line">
                  <button
                    className="slider-play"
                    aria-label={playing ? 'Pause slider' : 'Animate slider'}
                    onClick={onPlay}
                  >
                    {playing ? <Pause size={15} /> : <Play size={15} />}
                  </button>
                  <input
                    type="range"
                    aria-label={`${slider.name} slider`}
                    min={min}
                    max={max}
                    step={step}
                    value={Math.max(min, Math.min(max, slider.value))}
                    onChange={(e) => setSlider(Number(e.target.value))}
                  />
                </div>
                <div className="slider-limits">
                  <button
                    aria-label={`Edit minimum slider value, currently ${min}`}
                    onClick={() => {
                      setRange(!range)
                      setRangeError('')
                      setRangeDraft({ min: String(min), max: String(max), step: String(step) })
                    }}
                  >
                    {min}
                  </button>
                  <button
                    aria-label={`Edit maximum slider value, currently ${max}`}
                    onClick={() => {
                      setRange(!range)
                      setRangeError('')
                      setRangeDraft({ min: String(min), max: String(max), step: String(step) })
                    }}
                  >
                    {max}
                  </button>
                </div>
                {range && (
                  <div className="range-editor">
                    {(['min', 'max', 'step'] as const).map((k) => (
                      <label key={k}>
                        {k}
                        <input
                          type="number"
                          step="any"
                          value={rangeDraft[k]}
                          onChange={(e) => {
                            setRangeDraft({ ...rangeDraft, [k]: e.target.value })
                            setRangeError('')
                          }}
                        />
                      </label>
                    ))}
                    <button
                      className="small-primary"
                      onClick={() => {
                        const { min, max, step } = rangeDraft
                        const a = Number(min),
                          b = Number(max),
                          s = Number(step)
                        if (
                          !min.trim() ||
                          !max.trim() ||
                          !step.trim() ||
                          !Number.isFinite(a) ||
                          !Number.isFinite(b) ||
                          !Number.isFinite(s)
                        ) {
                          setRangeError('Enter a number for each slider setting.')
                        } else if (b <= a || s <= 0) {
                          setRangeError('Maximum must exceed minimum, and step must be positive.')
                        } else {
                          const value = formatValue(Math.max(a, Math.min(b, slider.value)))
                          onUpdate({
                            min: a,
                            max: b,
                            step: s,
                            expr: `${slider.name}=${value}`,
                            latex: `${slider.name}=${value}`,
                          })
                          setRangeError('')
                          setRange(false)
                        }
                      }}
                    >
                      Apply
                    </button>
                    {rangeError && (
                      <div className="error-text" role="alert" style={{ gridColumn: '1 / -1' }}>
                        {rangeError}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            {parametric && (
              <div className="slider-block parameter-block">
                <div className="slider-line">
                  <button
                    className="slider-play"
                    aria-label={playing ? 'Pause curve animation' : 'Animate curve point'}
                    title={playing ? 'Pause animation' : 'Animate traced point'}
                    onClick={onPlay}
                  >
                    {playing ? <Pause size={15} /> : <Play size={15} />}
                  </button>
                  <input
                    type="range"
                    aria-label="Curve parameter t"
                    min={parameterMin}
                    max={parameterMax}
                    step={row.step ?? 0.01}
                    value={Math.max(parameterMin, Math.min(parameterMax, parameter))}
                    onChange={(e) => onUpdate({ parameter: Number(e.target.value) })}
                  />
                  <span className="parameter-readout">t={formatValue(parameter)}</span>
                </div>
                <div className="slider-limits">
                  <button
                    aria-label={`Edit minimum parameter, currently ${parameterMin}`}
                    onClick={() => {
                      setRange(!range)
                      setRangeError('')
                      setRangeDraft({
                        min: String(parameterMin),
                        max: String(parameterMax),
                        step: String(row.step ?? 0.01),
                      })
                    }}
                  >
                    {parameterMin}
                  </button>
                  <button
                    aria-label={`Edit maximum parameter, currently ${parameterMax}`}
                    onClick={() => {
                      setRange(!range)
                      setRangeError('')
                      setRangeDraft({
                        min: String(parameterMin),
                        max: String(parameterMax),
                        step: String(row.step ?? 0.01),
                      })
                    }}
                  >
                    {parameterMax}
                  </button>
                </div>
                {range && (
                  <div className="range-editor">
                    {(['min', 'max', 'step'] as const).map((k) => (
                      <label key={k}>
                        {k}
                        <input
                          type="number"
                          step="any"
                          value={rangeDraft[k]}
                          onChange={(e) => {
                            setRangeDraft({ ...rangeDraft, [k]: e.target.value })
                            setRangeError('')
                          }}
                        />
                      </label>
                    ))}
                    <button
                      className="small-primary"
                      onClick={() => {
                        const { min, max, step } = rangeDraft,
                          a = Number(min),
                          b = Number(max),
                          s = Number(step)
                        if (
                          !min.trim() ||
                          !max.trim() ||
                          !step.trim() ||
                          !Number.isFinite(a) ||
                          !Number.isFinite(b) ||
                          !Number.isFinite(s)
                        )
                          setRangeError('Enter a number for each parameter setting.')
                        else if (b <= a || s <= 0)
                          setRangeError('Maximum must exceed minimum, and step must be positive.')
                        else {
                          onUpdate({
                            min: a,
                            max: b,
                            step: s,
                            parameter: Math.max(a, Math.min(b, parameter)),
                          })
                          setRangeError('')
                          setRange(false)
                        }
                      }}
                    >
                      Apply
                    </button>
                    {rangeError && (
                      <div className="error-text" role="alert" style={{ gridColumn: '1 / -1' }}>
                        {rangeError}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
        {(row.kind === 'note' || row.kind === 'folder') && (
          <input
            className="plain-row-input"
            value={row.expr}
            placeholder={row.kind === 'note' ? 'Type a note' : 'Folder title'}
            aria-label={row.kind === 'note' ? 'Note' : 'Folder title'}
            onChange={(e) => onUpdate({ expr: e.target.value, latex: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onEnter()
            }}
          />
        )}
        {row.kind === 'table' && (
          <div className="table-editor">
            <div className="table-head">
              <span>x₁</span>
              <span>y₁</span>
              <span />
            </div>
            {(row.points ?? []).map((p, i) => (
              <div className="table-line" key={i}>
                {(['x', 'y'] as const).map((k) => (
                  <input
                    key={k}
                    aria-label={`Table ${k} row ${i + 1}`}
                    value={p[k]}
                    onChange={(e) => {
                      const points = [...(row.points ?? [])]
                      points[i] = { ...p, [k]: e.target.value }
                      onUpdate({ points })
                    }}
                  />
                ))}
                <button
                  className="icon-button"
                  aria-label={`Remove table point ${i + 1}`}
                  onClick={() => onUpdate({ points: row.points?.filter((_, j) => j !== i) })}
                >
                  <X size={13} />
                </button>
              </div>
            ))}
            <button
              className="add-point"
              disabled={(row.points?.length ?? 0) >= MAX_TABLE_POINTS}
              onClick={() => onUpdate({ points: [...(row.points ?? []), { x: '', y: '' }] })}
            >
              <Plus size={14} /> Add point
            </button>
            {(row.points?.length ?? 0) >= MAX_TABLE_POINTS && (
              <p role="status">Maximum of {MAX_TABLE_POINTS} table points reached.</p>
            )}
          </div>
        )}
      </div>
      <div className="row-actions">
        <button
          className="icon-button"
          aria-label="Expression options"
          title="Options"
          onClick={() => setMenu(!menu)}
        >
          <MoreHorizontal size={17} />
        </button>
        <button
          className="icon-button delete-row"
          aria-label={`Delete ${row.kind} ${index + 1}`}
          title="Delete"
          onClick={onDelete}
        >
          <X size={17} />
        </button>
      </div>
      {menu && (
        <div className="row-menu">
          <div className="palette">
            {COLORS.map((color) => (
              <button
                key={color}
                aria-label={`Set color ${color}`}
                title={color}
                style={{ background: color }}
                onClick={() => {
                  onUpdate({ color })
                  setMenu(false)
                }}
              />
            ))}
          </div>
          <button
            onClick={() => {
              onDuplicate()
              setMenu(false)
            }}
          >
            <Copy size={15} /> Duplicate
          </button>
          <button
            onClick={() => {
              onMove(-1)
              setMenu(false)
            }}
          >
            <MoveUp size={15} /> Move up
          </button>
          <button
            onClick={() => {
              onMove(1)
              setMenu(false)
            }}
          >
            <MoveDown size={15} /> Move down
          </button>
          <button
            onClick={() => {
              onDelete()
              setMenu(false)
            }}
          >
            <Trash2 size={15} /> Delete
          </button>
          {row.kind === 'folder' && (
            <button
              onClick={() => {
                onUpdate({ collapsed: !row.collapsed })
                setMenu(false)
              }}
            >
              {row.collapsed ? 'Expand' : 'Collapse'} folder
            </button>
          )}
        </div>
      )}
    </div>
  )
}
