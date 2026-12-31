import { useState } from 'react'
import { catalog } from '../lib/labCatalog'
import { labResult, fmt, type Figure, type Point, type Answer } from '../lib/scientificLab'
import { Modal } from './Modal'

function Plot({ lines, caption, equal, arrows, dots }: Figure) {
  const all = lines.flat(),
    xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1])
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys)
  const sx = 460 / (x1 - x0 || 1),
    sy = 215 / (y1 - y0 || 1)
  const X = (x: number) => 260 + (x - (x0 + x1) / 2) * (equal ? Math.min(sx, sy) : sx)
  const Y = (y: number) => 130 - (y - (y0 + y1) / 2) * (equal ? Math.min(sx, sy) : sy)
  const xy = ([x, y]: Point) => X(x) + ',' + Y(y)
  return (
    <figure className="research-plot">
      <svg viewBox="0 0 520 260" role="img" aria-label={caption}>
        <defs>
          <marker id="tip" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto">
            <path d="M0 0L5 2.5L0 5Z" fill="#145ad7" />
          </marker>
        </defs>
        {!dots && <path d={'M0 ' + Y(0) + 'H520M' + X(0) + ' 0V260'} stroke="#a8b9cf" fill="none" />}
        {lines.map((line, i) =>
          dots ? (
            <g key={i}>
              {line.map(([x, y], j) => (
                <circle key={j} cx={X(x)} cy={Y(y)} r={Math.min(6, sx / 3, sy / 3)} fill="#175fe2" />
              ))}
            </g>
          ) : (
            <polyline
              key={i}
              points={line.map(xy).join(' ')}
              fill="none"
              stroke={lines.length > 1 && !arrows && i % 2 ? '#d9681d' : '#145ad7'}
              strokeWidth={lines.length === 1 ? 2.6 : 1.5}
              markerEnd={arrows ? 'url(#tip)' : undefined}
            />
          ),
        )}
      </svg>
      <figcaption>{caption}</figcaption>
      {!equal && (
        <small>
          Horizontal range {fmt(x0)} to {fmt(x1)} · Vertical range {fmt(y0)} to {fmt(y1)}
        </small>
      )}
    </figure>
  )
}

export default function ScientificLab({
  index,
  onClose,
  onSelect,
}: {
  index: number
  onClose: () => void
  onSelect: (n: number) => void
}) {
  const [name, hint, labels, example] = catalog[index]
  const key = 'calcgreatness:lab:1:' + index
  const [fields, set] = useState<string[]>(() => {
    try {
      const data = JSON.parse(localStorage.getItem(key) || 'null')
      if (
        Array.isArray(data) &&
        data.length === labels.split('|').length &&
        data.every((v) => typeof v === 'string' && v.length <= 140)
      )
        return data
    } catch {}
    return example.split('|')
  })
  function solve(v: string[]): Answer | string {
    try {
      return labResult(index, v)
    } catch (e) {
      return e instanceof Error ? e.message : 'Check the inputs.'
    }
  }
  const [answer, result] = useState<Answer | string | null>(() => solve(fields))
  const [saved, status] = useState(true)
  function change(values: string[]) {
    set(values)
    result(null)
    try {
      localStorage.setItem(key, JSON.stringify(values))
      status(true)
    } catch {
      status(false)
    }
  }
  return (
    <Modal title="Scientific lab" onClose={onClose} wide extraWide>
      <div className="research-lab">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            result(solve(fields))
          }}
        >
          <select aria-label="Scientific lab tool" value={index} onChange={(e) => onSelect(+e.target.value)}>
            {catalog.map(([title], i) => (
              <option value={i} key={title}>
                {title}
              </option>
            ))}
          </select>
          <p>{hint}</p>
          {labels.split('|').map((label, i) => (
            <label key={label}>
              {label}
              <input
                value={fields[i]}
                maxLength={140}
                spellCheck={false}
                onChange={(e) => change(fields.map((v, j) => (j === i ? e.target.value : v)))}
              />
            </label>
          ))}
          <div>
            <button className="primary-button">Calculate</button>{' '}
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                change(example.split('|'))
                result(solve(example.split('|')))
              }}
            >
              Reset example
            </button>
          </div>
          {!saved && <small>Local storage is unavailable. Keep this window open to retain edits.</small>}
        </form>
        <section aria-live="polite">
          {typeof answer === 'string' ? (
            <p role="alert">{answer}</p>
          ) : answer ? (
            <>
              <h3>{name}</h3>
              <output>{answer.value}</output>
              {answer.figure && <Plot {...answer.figure} />}
              <ol>
                {answer.notes.map((v, i) => (
                  <li key={i}>{v}</li>
                ))}
              </ol>
            </>
          ) : (
            <p>Calculate to update the result.</p>
          )}
        </section>
      </div>
    </Modal>
  )
}
