import { usePlotWheel } from '../lib/usePlotWheel'
import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { useSpecializedState } from '../lib/specializedWorkspace'
import {
  convexHull,
  geometryPointFromCanvas,
  polygonIntersections,
  triangulate,
  type Point2,
} from '../lib/computationalGeometry'
import { solveConstraints, type Constraint, type Entity } from '../lib/geometryConstraints'

type Operation = 'hull' | 'intersections' | 'triangulation'
const fmt = (n: number) => Number(n.toFixed(2)).toString()
const pointList = (points: Point2[]) => points.map((p) => `(${fmt(p.x)}, ${fmt(p.y)})`).join(' · ')
const presets = {
  hull: [
    { x: -6, y: -3 },
    { x: 3, y: -5 },
    { x: 6, y: 1 },
    { x: 1, y: 6 },
    { x: -4, y: 4 },
    { x: 0, y: 0 },
    { x: 3, y: 1 },
    { x: -2, y: -1 },
  ],
  intersect: [
    { x: -6, y: -3 },
    { x: 3, y: -4 },
    { x: 5, y: 3 },
    { x: -2, y: 5 },
    { x: -3, y: -1 },
    { x: 4, y: -2 },
    { x: 4, y: 5 },
    { x: -4, y: 3 },
  ],
  triangulate: [
    { x: -6, y: -3 },
    { x: 3, y: -5 },
    { x: 6, y: 1 },
    { x: 1, y: 6 },
    { x: -4, y: 4 },
    { x: 0, y: 0 },
    { x: 3, y: 1 },
    { x: -2, y: -1 },
  ],
}
export function GeometryWorkspace() {
  const [tool, setTool] = useState<'explore' | 'constraints'>('constraints')
  if (tool === 'constraints') return <ConstraintConstruction onSwitch={() => setTool('explore')} />
  return <GeometryExplore onSwitch={() => setTool('constraints')} />
}

function GeometryExplore({ onSwitch }: { onSwitch: () => void }) {
  const [state, setState] = useSpecializedState('geometry')
  const [operation, setOperation] = useState<Operation>('hull'),
    [activeSet, setActiveSet] = useState<'A' | 'B'>('A'),
    [dragging, setDragging] = useState<{ set: 'A' | 'B'; index: number } | null>(null)
  const [draft, setDraft] = useState({ x: '0', y: '0' }),
    [message, setMessage] = useState('')
  const a = state.pointsA,
    b = state.pointsB
  const hullA = useMemo(() => convexHull(a), [a]),
    hullB = useMemo(() => convexHull(b), [b]),
    intersections = useMemo(() => polygonIntersections(a, b), [a, b]),
    triangles = useMemo(() => triangulate(a), [a])
  const world = (event: PointerEvent<SVGSVGElement>): Point2 =>
    geometryPointFromCanvas(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect())
  const update = (set: 'A' | 'B', points: Point2[]) =>
    setState((s) => ({ ...s, [set === 'A' ? 'pointsA' : 'pointsB']: points }))
  const onCanvasDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.target instanceof SVGCircleElement) return
    const p = world(event)
    update(activeSet, [...(activeSet === 'A' ? a : b), p].slice(0, 500))
    setMessage(`Added point to set ${activeSet}.`)
  }
  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!dragging) return
    const p = world(event),
      points = dragging.set === 'A' ? [...a] : [...b]
    points[dragging.index] = p
    update(dragging.set, points)
  }
  const startDrag = (event: PointerEvent<SVGCircleElement>, set: 'A' | 'B', index: number) => {
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging({ set, index })
  }
  const closeDrag = () => setDragging(null)
  const setPoints = activeSet === 'A' ? a : b
  const addManual = () => {
    const x = Number(draft.x),
      y = Number(draft.y)
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 10 || Math.abs(y) > 10) {
      setMessage('Enter finite coordinates between −10 and 10.')
      return
    }
    update(activeSet, [...setPoints, { x, y }].slice(0, 500))
    setDraft({ x: '0', y: '0' })
    setMessage(`Added point to set ${activeSet}.`)
  }
  const poly = (points: Point2[], color: string, fill = false) => (
    <polygon
      points={points.map((p) => `${(p.x + 10) * 30},${(10 - p.y) * 24}`).join(' ')}
      fill={fill ? color : 'none'}
      fillOpacity={fill ? 0.08 : 0}
      stroke={color}
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
  )
  const xy = (p: Point2) => `${(p.x + 10) * 30},${(10 - p.y) * 24}`
  return (
    <section className="geometry-workspace" aria-label="Computational geometry workspace">
      <aside className="geometry-panel">
        <button className="geometry-mode-switch" onClick={onSwitch}>
          Open constraint construction
        </button>
        <div className="surface-heading">
          <div>
            <span className="eyebrow">COMPUTATIONAL GEOMETRY</span>
            <h1>Geometry</h1>
          </div>
          <span className="surface-badge">2D</span>
        </div>
        <label className="geometry-operation">
          Operation
          <select value={operation} onChange={(e) => setOperation(e.target.value as Operation)}>
            <option value="hull">Convex hull</option>
            <option value="intersections">Polygon intersections</option>
            <option value="triangulation">Triangulation</option>
          </select>
        </label>
        <div className="geometry-set-switch" role="group" aria-label="Point set to edit">
          {(['A', 'B'] as const).map((set) => (
            <button
              key={set}
              className={activeSet === set ? 'selected' : ''}
              aria-pressed={activeSet === set}
              onClick={() => setActiveSet(set)}
            >
              Set {set} · {set === 'A' ? a.length : b.length}
            </button>
          ))}
        </div>
        <p className="geometry-help">
          Click the plot to add points. Drag a point to move it. Edit coordinates below for precise placement.
        </p>
        <div className="geometry-add">
          <label>
            x
            <input
              aria-label="New point x coordinate"
              type="number"
              step="any"
              min="-10"
              max="10"
              value={draft.x}
              onChange={(e) => setDraft((v) => ({ ...v, x: e.target.value }))}
            />
          </label>
          <label>
            y
            <input
              aria-label="New point y coordinate"
              type="number"
              step="any"
              min="-10"
              max="10"
              value={draft.y}
              onChange={(e) => setDraft((v) => ({ ...v, y: e.target.value }))}
            />
          </label>
          <button className="surface-apply" onClick={addManual}>
            Add point
          </button>
        </div>
        <div className="geometry-points">
          <div className="geometry-list-heading">
            <strong>Set {activeSet} points</strong>
            <button onClick={() => update(activeSet, [])}>Clear</button>
          </div>
          {setPoints.length ? (
            <ul>
              {setPoints.map((p, i) => (
                <li key={i}>
                  <span>{i + 1}</span>
                  <label>
                    <span className="sr-only">Point {i + 1} x</span>
                    <input
                      aria-label={`Point ${i + 1} x`}
                      type="number"
                      step="any"
                      value={p.x}
                      onChange={(e) => {
                        const next = [...setPoints]
                        next[i] = { ...p, x: Number(e.target.value) }
                        update(activeSet, next)
                      }}
                    />
                  </label>
                  <label>
                    <span className="sr-only">Point {i + 1} y</span>
                    <input
                      aria-label={`Point ${i + 1} y`}
                      type="number"
                      step="any"
                      value={p.y}
                      onChange={(e) => {
                        const next = [...setPoints]
                        next[i] = { ...p, y: Number(e.target.value) }
                        update(activeSet, next)
                      }}
                    />
                  </label>
                  <button
                    aria-label={`Remove point ${i + 1} from set ${activeSet}`}
                    onClick={() =>
                      update(
                        activeSet,
                        setPoints.filter((_, j) => j !== i),
                      )
                    }
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>No points in this set.</p>
          )}
        </div>
        <div className="geometry-presets">
          <strong>Start with</strong>
          <div>
            <button
              onClick={() => {
                update('A', presets.hull)
                setMessage('Loaded hull example.')
              }}
            >
              Hull example
            </button>
            <button
              onClick={() => {
                update('A', presets.intersect.slice(0, 4))
                update('B', presets.intersect.slice(4))
                setMessage('Loaded intersecting polygons.')
              }}
            >
              Intersection example
            </button>
            <button
              onClick={() => {
                update('A', presets.triangulate)
                setMessage('Loaded triangulation example.')
              }}
            >
              Triangulation example
            </button>
          </div>
        </div>
      </aside>
      <div className="geometry-view">
        <svg
          viewBox="0 0 600 480"
          preserveAspectRatio="xMidYMid meet"
          role="button"
          aria-label="Geometry plot. Click or press Enter to add a point at the origin to the selected set. Drag points to move them; use the coordinate fields for precise keyboard editing."
          tabIndex={0}
          onPointerDown={onCanvasDown}
          onPointerMove={onMove}
          onPointerUp={closeDrag}
          onPointerCancel={closeDrag}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              update(activeSet, [...setPoints, { x: 0, y: 0 }])
              setMessage(`Added point to set ${activeSet} at the origin.`)
            }
          }}
        >
          <rect width="600" height="480" fill="#fff" />
          {Array.from({ length: 21 }, (_, i) => (
            <g key={i}>
              <line
                x1={i * 30}
                y1="0"
                x2={i * 30}
                y2="480"
                stroke={i === 10 ? '#c8ceda' : '#edf0f5'}
                strokeWidth={i === 10 ? 1.5 : 1}
              />
              <line
                x1="0"
                y1={i * 24}
                x2="600"
                y2={i * 24}
                stroke={i === 10 ? '#c8ceda' : '#edf0f5'}
                strokeWidth={i === 10 ? 1.5 : 1}
              />
            </g>
          ))}
          {operation === 'hull' && (
            <>
              {hullA.length > 2 && poly(hullA, '#6254db', true)}
              {hullB.length > 2 && poly(hullB, '#d17d39', true)}
            </>
          )}
          {operation === 'triangulation' &&
            triangles.map((t, i) => (
              <polygon
                key={i}
                points={`${xy(t.a)} ${xy(t.b)} ${xy(t.c)}`}
                fill="#6254db"
                fillOpacity=".06"
                stroke="#6254db"
                strokeWidth="1.5"
              />
            ))}
          {operation === 'intersections' && (
            <>
              {a.length > 1 && (
                <polygon
                  points={a.map(xy).join(' ')}
                  fill="#6254db"
                  fillOpacity=".05"
                  stroke="#6254db"
                  strokeWidth="2"
                />
              )}
              {b.length > 1 && (
                <polygon
                  points={b.map(xy).join(' ')}
                  fill="#d17d39"
                  fillOpacity=".05"
                  stroke="#d17d39"
                  strokeWidth="2"
                />
              )}
              {intersections.map((p, i) => (
                <circle
                  key={`hit${i}`}
                  cx={(p.x + 10) * 30}
                  cy={(10 - p.y) * 24}
                  r="7"
                  fill="#b4424d"
                  stroke="white"
                  strokeWidth="2"
                />
              ))}
            </>
          )}
          {a.map((p, i) => (
            <circle
              key={`a${i}`}
              cx={(p.x + 10) * 30}
              cy={(10 - p.y) * 24}
              r={dragging?.set === 'A' && dragging.index === i ? 7 : 5}
              fill="#fff"
              stroke="#6254db"
              strokeWidth="3"
              onPointerDown={(e) => startDrag(e, 'A', i)}
              onPointerUp={closeDrag}
            />
          ))}
          {b.map((p, i) => (
            <circle
              key={`b${i}`}
              cx={(p.x + 10) * 30}
              cy={(10 - p.y) * 24}
              r={dragging?.set === 'B' && dragging.index === i ? 7 : 5}
              fill="#fff"
              stroke="#d17d39"
              strokeWidth="3"
              onPointerDown={(e) => startDrag(e, 'B', i)}
              onPointerUp={closeDrag}
            />
          ))}
        </svg>
        <div className="geometry-caption">
          <span>−10</span>
          <span>0</span>
          <span>10</span>
        </div>
        <section className="geometry-results" aria-live="polite">
          <div className="geometry-result-title">
            <strong>
              {operation === 'hull'
                ? 'Convex hull'
                : operation === 'intersections'
                  ? 'Edge intersections'
                  : 'Triangulation'}
            </strong>
            <span role="status">{message}</span>
          </div>
          {operation === 'hull' ? (
            <p>
              Set A: {hullA.length} hull vertices
              {hullB.length > 0 && ` · Set B: ${hullB.length} hull vertices`}. Collinear points reduce to the
              two extremes.
            </p>
          ) : operation === 'intersections' ? (
            <p>
              {intersections.length} unique intersection point{intersections.length === 1 ? '' : 's'}:{' '}
              {intersections.length ? pointList(intersections) : 'none found'}. Collinear overlaps report
              their shared endpoints.
            </p>
          ) : (
            <p>
              {triangles.length} triangle{triangles.length === 1 ? '' : 's'} from set A. Collinear or fewer
              than three unique points produce no triangles.
            </p>
          )}
        </section>
      </div>
    </section>
  )
}

const initialEntities: Entity[] = [
  { id: 'p1', kind: 'point', x: -2, y: 1 },
  { id: 'p2', kind: 'point', x: 3, y: 2 },
  { id: 'l1', kind: 'line', x1: -4, y1: -2, x2: 4, y2: -2 },
  { id: 'c1', kind: 'circle', x: 0, y: 0, radius: 2 },
]
type ConstraintKind = Constraint['kind']
const constraintNames: Record<ConstraintKind, string> = {
  distance: 'Point distance',
  horizontal: 'Horizontal points',
  vertical: 'Vertical points',
  pointOnLine: 'Point on line',
  pointOnCircle: 'Point on circle',
  equalRadius: 'Equal circle radii',
}

function ConstraintConstruction({ onSwitch }: { onSwitch: () => void }) {
  const plane = useRef<SVGSVGElement>(null)
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 })
  const pan = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null)
  const localPoint = (x: number, y: number) => {
    const matrix = plane.current?.getScreenCTM()
    return matrix ? new DOMPoint(x, y).matrixTransform(matrix.inverse()) : new DOMPoint(300, 240)
  }
  const zoomAt = (factor: number, x = 300, y = 240) =>
    setView((v) => {
      const zoom = Math.max(0.25, Math.min(8, v.zoom * factor))
      const ratio = zoom / v.zoom
      return { zoom, x: x - 300 - (x - 300 - v.x) * ratio, y: y - 240 - (y - 240 - v.y) * ratio }
    })
  usePlotWheel(plane, (factor, event) => {
    const p = localPoint(event.clientX, event.clientY)
    zoomAt(factor, p.x, p.y)
  })
  const [entities, setEntities] = useState<Entity[]>(initialEntities)
  const [constraints, setConstraints] = useState<Constraint[]>([])
  const [kind, setKind] = useState<ConstraintKind>('distance')
  const [first, setFirst] = useState('p1'),
    [second, setSecond] = useState('p2'),
    [value, setValue] = useState('4')
  const [solution, setSolution] = useState<ReturnType<typeof solveConstraints> | null>(null)
  const [notice, setNotice] = useState('')
  const allowed = (entity: Entity, side: 'first' | 'second') => {
    if (kind === 'distance' || kind === 'horizontal' || kind === 'vertical') return entity.kind === 'point'
    if (kind === 'pointOnLine') return side === 'first' ? entity.kind === 'point' : entity.kind === 'line'
    if (kind === 'pointOnCircle') return side === 'first' ? entity.kind === 'point' : entity.kind === 'circle'
    return entity.kind === 'circle'
  }
  const firstOptions = entities.filter((e) => allowed(e, 'first')),
    secondOptions = entities.filter((e) => allowed(e, 'second'))
  const addEntity = (type: Entity['kind']) => {
    const id = `${type[0]}${Date.now().toString(36)}${entities.length}`
    const entity: Entity =
      type === 'point'
        ? { id, kind: type, x: (entities.length % 5) - 2, y: (entities.length % 3) - 1 }
        : type === 'line'
          ? { id, kind: type, x1: -3, y1: (entities.length % 3) - 1, x2: 3, y2: (entities.length % 3) - 1 }
          : { id, kind: type, x: 0, y: 0, radius: 2 }
    setEntities((current) => [...current, entity])
    setSolution(null)
    setNotice(`Added ${type}.`)
  }
  const addConstraint = () => {
    if (!firstOptions.some((e) => e.id === first) || !secondOptions.some((e) => e.id === second)) {
      setNotice('Choose two compatible entities.')
      return
    }
    const id = `c${Date.now().toString(36)}`
    let constraint: Constraint
    if (kind === 'distance') {
      const n = Number(value)
      if (!Number.isFinite(n) || n < 0 || n > 1000) {
        setNotice('Distance must be a finite value from 0 to 1,000.')
        return
      }
      constraint = { id, kind, a: first, b: second, value: n }
    } else if (kind === 'horizontal' || kind === 'vertical' || kind === 'equalRadius')
      constraint = { id, kind, a: first, b: second }
    else
      constraint =
        kind === 'pointOnLine'
          ? { id, kind, point: first, line: second }
          : { id, kind, point: first, circle: second }
    setConstraints((current) => [...current, constraint])
    setSolution(null)
    setNotice(`${constraintNames[kind]} added.`)
  }
  const label = (e: Entity) =>
    `${e.kind === 'point' ? 'Point' : e.kind === 'line' ? 'Line' : 'Circle'} ${e.id.slice(1, 5)}`
  const editCoordinate = (id: string, field: string, raw: string) => {
    const n = Number(raw)
    if (raw === '' || !Number.isFinite(n) || Math.abs(n) > 10 || (field === 'radius' && n <= 0)) {
      setNotice('Coordinates must be between −10 and 10; circle radius must be positive.')
      return
    }
    setEntities((current) => current.map((e) => (e.id === id ? ({ ...e, [field]: n } as Entity) : e)))
    setSolution(null)
  }
  const constrained = () => {
    const result = solveConstraints(entities, constraints)
    setSolution(result)
    if (result.status === 'satisfied') setEntities(result.entities)
    setNotice(result.message)
  }
  const addConflict = () => {
    const points = entities.filter((e): e is Extract<Entity, { kind: 'point' }> => e.kind === 'point')
    if (points.length < 2) {
      setNotice('Add two points before loading the example.')
      return
    }
    setConstraints([
      { id: 'conflict-a', kind: 'distance', a: points[0].id, b: points[1].id, value: 2 },
      { id: 'conflict-b', kind: 'distance', a: points[0].id, b: points[1].id, value: 5 },
    ])
    setSolution(null)
    setNotice('Loaded two incompatible distance requirements.')
  }
  return (
    <section
      className="geometry-workspace constraint-workspace"
      aria-label="Geometry constraint construction"
    >
      <aside className="geometry-panel constraint-panel">
        <button className="geometry-mode-switch" onClick={onSwitch}>
          Back to geometry tools
        </button>
        <div className="surface-heading">
          <div>
            <span className="eyebrow">GEOMETRY CONSTRUCTION</span>
            <h1>Constraints</h1>
          </div>
          <span className="surface-badge">2D</span>
        </div>
        <p className="geometry-help">
          Build points, lines and circles, then solve their geometric relationships.
        </p>
        <div className="constraint-add-entities" role="group" aria-label="Add geometry">
          <button onClick={() => addEntity('point')}>+ Point</button>
          <button onClick={() => addEntity('line')}>+ Line</button>
          <button onClick={() => addEntity('circle')}>+ Circle</button>
        </div>
        <fieldset className="constraint-form">
          <legend>Add a constraint</legend>
          <label>
            Relationship
            <select
              value={kind}
              onChange={(e) => {
                const next = e.target.value as ConstraintKind
                setKind(next)
                const a = entities.find(
                  (v) =>
                    v.kind ===
                    (next === 'equalRadius'
                      ? 'circle'
                      : next === 'pointOnLine' || next === 'pointOnCircle'
                        ? 'point'
                        : 'point'),
                )
                const b = entities.find(
                  (v) =>
                    v.kind ===
                    (next === 'pointOnLine'
                      ? 'line'
                      : next === 'pointOnCircle' || next === 'equalRadius'
                        ? 'circle'
                        : 'point'),
                )
                if (a) setFirst(a.id)
                if (b) setSecond(b.id)
              }}
            >
              {Object.entries(constraintNames).map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            {kind === 'pointOnLine' || kind === 'pointOnCircle' ? 'Point' : 'First entity'}
            <select value={first} onChange={(e) => setFirst(e.target.value)}>
              {firstOptions.map((e) => (
                <option key={e.id} value={e.id}>
                  {label(e)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {kind === 'pointOnLine' ? 'Line' : kind === 'pointOnCircle' ? 'Circle' : 'Second entity'}
            <select value={second} onChange={(e) => setSecond(e.target.value)}>
              {secondOptions.map((e) => (
                <option key={e.id} value={e.id}>
                  {label(e)}
                </option>
              ))}
            </select>
          </label>
          {kind === 'distance' && (
            <label>
              Target distance
              <input
                type="number"
                min="0"
                max="1000"
                step="any"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </label>
          )}
          <button className="surface-apply" onClick={addConstraint}>
            Add constraint
          </button>
        </fieldset>
        <div className="constraint-entity-list">
          <strong>Entities · {entities.length}</strong>
          <ul>
            {entities.map((e) => (
              <li key={e.id}>
                <strong>{label(e)}</strong>
                <div className="constraint-coordinates">
                  {(e.kind === 'point'
                    ? ['x', 'y']
                    : e.kind === 'line'
                      ? ['x1', 'y1', 'x2', 'y2']
                      : ['x', 'y', 'radius']
                  ).map((field) => (
                    <label key={field}>
                      <span className="sr-only">
                        {label(e)} {field === 'radius' ? 'radius' : field}
                      </span>
                      <input
                        aria-label={`${label(e)} ${field === 'radius' ? 'radius' : field}`}
                        type="number"
                        min={field === 'radius' ? '0.01' : '-10'}
                        max="10"
                        step="any"
                        value={Number((e as unknown as Record<string, number>)[field])}
                        onChange={(event) => editCoordinate(e.id, field, event.target.value)}
                      />
                    </label>
                  ))}
                </div>
                <button
                  aria-label={`Remove ${label(e)}`}
                  onClick={() => {
                    setEntities((current) => current.filter((item) => item.id !== e.id))
                    setConstraints((current) =>
                      current.filter(
                        (c) =>
                          !('a' in c && c.a === e.id) &&
                          !('b' in c && c.b === e.id) &&
                          !('point' in c && c.point === e.id) &&
                          !('line' in c && c.line === e.id) &&
                          !('circle' in c && c.circle === e.id),
                      ),
                    )
                    setSolution(null)
                    setNotice(`${label(e)} removed with its constraints.`)
                  }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="constraint-list">
          <div>
            <strong>Requirements · {constraints.length}</strong>
            <button
              onClick={() => {
                setConstraints([])
                setSolution(null)
                setNotice('Constraints cleared.')
              }}
            >
              Clear
            </button>
          </div>
          {constraints.length ? (
            <ul>
              {constraints.map((c, i) => (
                <li key={c.id}>
                  <span>
                    {constraintNames[c.kind]}
                    {c.kind === 'distance' ? ` = ${c.value}` : ''}
                  </span>
                  <button
                    aria-label={`Remove constraint ${i + 1}`}
                    onClick={() => {
                      setConstraints((current) => current.filter((v) => v.id !== c.id))
                      setSolution(null)
                    }}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>Add a relationship to define the construction.</p>
          )}
        </div>
        <button className="constraint-example" onClick={addConflict}>
          Load inconsistent example
        </button>
      </aside>
      <div className="geometry-view constraint-view">
        <div className="constraint-toolbar">
          <div>
            <strong>Construction plane</strong>
            <span>Coordinates in world units</span>
          </div>
          <button className="surface-apply" onClick={constrained} disabled={!constraints.length}>
            Solve construction
          </button>
        </div>
        <div className="construction-viewport">
          <svg
            ref={plane}
            viewBox="0 0 600 480"
            role="application"
            tabIndex={0}
            aria-label="Construction plane. Scroll to zoom, drag to pan, or use plus and minus."
            onPointerDown={(e) => {
              const p = localPoint(e.clientX, e.clientY)
              pan.current = { x: p.x, y: p.y, vx: view.x, vy: view.y }
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (!pan.current) return
              const p = localPoint(e.clientX, e.clientY),
                d = pan.current
              setView((v) => ({ ...v, x: d.vx + p.x - d.x, y: d.vy + p.y - d.y }))
            }}
            onPointerUp={() => {
              pan.current = null
            }}
            onPointerCancel={() => {
              pan.current = null
            }}
            onKeyDown={(e) => {
              if (['+', '=', '-', 'Home', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key))
                e.preventDefault()
              if (e.key === '+' || e.key === '=') zoomAt(1.2)
              if (e.key === '-') zoomAt(1 / 1.2)
              if (e.key === 'Home') setView({ x: 0, y: 0, zoom: 1 })
              const delta = (
                { ArrowLeft: [30, 0], ArrowRight: [-30, 0], ArrowUp: [0, 30], ArrowDown: [0, -30] } as Record<
                  string,
                  number[]
                >
              )[e.key]
              if (delta) setView((v) => ({ ...v, x: v.x + delta[0], y: v.y + delta[1] }))
            }}
          >
            <defs>
              <pattern id="construction-grid" width="30" height="30" patternUnits="userSpaceOnUse">
                <path d="M 30 0 L 0 0 0 30" fill="none" stroke="#e5e9f0" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="600" height="480" fill="#fff" />
            <g
              transform={`translate(${300 + view.x} ${240 + view.y}) scale(${view.zoom}) translate(-300 -240)`}
            >
              <rect x="-100000" y="-100000" width="200000" height="200000" fill="url(#construction-grid)" />
              <path d="M 300 -100000 V 100000 M -100000 240 H 100000" stroke="#c8ceda" strokeWidth="1.5" />
              {entities.map((e) =>
                e.kind === 'point' ? (
                  <g key={e.id}>
                    <circle
                      cx={(e.x + 10) * 30}
                      cy={240 - e.y * 30}
                      r="5"
                      fill="#fff"
                      stroke="#6254db"
                      strokeWidth="3"
                    />
                    <text x={(e.x + 10) * 30 + 8} y={240 - e.y * 30 - 8} fontSize="12" fill="#454e62">
                      {label(e)}
                    </text>
                  </g>
                ) : e.kind === 'line' ? (
                  <g key={e.id}>
                    <line
                      x1={(e.x1 + 10) * 30}
                      y1={240 - e.y1 * 30}
                      x2={(e.x2 + 10) * 30}
                      y2={240 - e.y2 * 30}
                      stroke="#287b72"
                      strokeWidth="3"
                    />
                    <text x={(e.x1 + 10) * 30 + 5} y={240 - e.y1 * 30 - 8} fontSize="12" fill="#454e62">
                      {label(e)}
                    </text>
                  </g>
                ) : (
                  <g key={e.id}>
                    <circle
                      cx={(e.x + 10) * 30}
                      cy={240 - e.y * 30}
                      r={e.radius * 30}
                      fill="#d17d39"
                      fillOpacity=".08"
                      stroke="#d17d39"
                      strokeWidth="2.5"
                    />
                    <circle cx={(e.x + 10) * 30} cy={240 - e.y * 30} r="3" fill="#d17d39" />
                    <text x={(e.x + 10) * 30 + 8} y={240 - e.y * 30 - 8} fontSize="12" fill="#454e62">
                      {label(e)}
                    </text>
                  </g>
                ),
              )}
            </g>
          </svg>
          <div className="construction-zoom">
            <button aria-label="Zoom in" title="Zoom in" onClick={() => zoomAt(1.2)}>
              +
            </button>
            <button aria-label="Zoom out" title="Zoom out" onClick={() => zoomAt(1 / 1.2)}>
              −
            </button>
            <button
              aria-label="Reset view"
              title="Reset view"
              onClick={() => setView({ x: 0, y: 0, zoom: 1 })}
            >
              ↺
            </button>
          </div>
        </div>
        {solution && (
          <section className={`constraint-status ${solution.status}`} aria-live="polite">
            <div>
              <strong>
                {solution.status === 'satisfied'
                  ? 'Constraints satisfied'
                  : solution.status === 'inconsistent'
                    ? 'Inconsistent constraints'
                    : solution.status === 'stalled'
                      ? 'Solver stalled'
                      : 'Invalid construction'}
              </strong>
              <span>{solution.message}</span>
            </div>
            <p>
              Maximum absolute residual:{' '}
              {Number.isFinite(solution.maxResidual) ? solution.maxResidual.toExponential(2) : 'not defined'}{' '}
              units · tolerance 1.00e−4
            </p>
            {solution.residuals.map((r, i) => (
              <small key={r.id}>
                {constraintNames[constraints.find((c) => c.id === r.id)?.kind ?? 'distance']} {i + 1}:{' '}
                {r.value.toExponential(2)}
              </small>
            ))}
          </section>
        )}
        {!solution && (
          <p className="constraint-hint" role="status">
            {notice || 'Add a relationship, then solve to adjust the geometry.'}
          </p>
        )}
      </div>
    </section>
  )
}
