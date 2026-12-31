import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { validSurfaceDomain, type SurfaceDomain } from './surface'
import { validFieldBounds, type FieldBounds, type VectorSeed } from './vectorField'
import { NOTEBOOK_STORAGE_KEY, validateNotebook, type Notebook } from './notebook'
import type { SignalKind, WindowKind } from './signals'
import type { OptimizationDirection } from './optimization'
import type { Point2 } from './computationalGeometry'
import type { LPConstraint } from './linearProgramming'
import { validateExperiment, type ExperimentConfig, type ExperimentPoint } from './experiment'

export const SPECIALIZED_STORAGE_KEY = 'calcgreatness.specialized.v1'
export interface SurfaceState {
  expression: string
  domain: SurfaceDomain
  camera: { yaw: number; pitch: number; zoom: number }
}
export interface VectorFieldState {
  horizontal: string
  vertical: string
  bounds: FieldBounds
  seeds: VectorSeed[]
  showLines: boolean
  density: number
}
export interface SignalState {
  kind: SignalKind
  frequency: number
  sampleRate: number
  length: number
  window: WindowKind
}
export interface FourierState {
  expression: string
  period: number
  harmonics: number
  sampleCount: number
  window: WindowKind
}
export interface LaplaceState {
  expression: string
  inverseExpression: string
}
export interface UnitsState {
  expression: string
  targetUnit: string
}
export interface CalculusState {
  expression: string
  point: { x: number; y: number }
  direction: { x: number; y: number }
  step: number
  zoom: number
}
export interface OptimizationState {
  expression: string
  direction: OptimizationDirection
  lower: number
  upper: number
  tolerance: number
  maxIterations: number
  constraints: string
}
export interface GeometryState {
  pointsA: Point2[]
  pointsB: Point2[]
}
export interface LinearProgrammingState {
  direction: 'maximize' | 'minimize'
  objective: { x: number; y: number }
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number }
  constraints: LPConstraint[]
}
export interface ExperimentState {
  config: ExperimentConfig
  results: ExperimentPoint[]
}
export interface SpecializedStates {
  surface: SurfaceState
  vectorField: VectorFieldState
  signal: SignalState
  fourier: FourierState
  laplace: LaplaceState
  units: UnitsState
  calculus: CalculusState
  optimization: OptimizationState
  linearProgramming: LinearProgrammingState
  notebook: Notebook
  geometry: GeometryState
  experiment: ExperimentState
}
export type SpecializedKey = keyof SpecializedStates
export interface SpecializedStore {
  version: 1
  workspaces: Partial<SpecializedStates>
}
export const SPECIALIZED_EXPORT_FORMAT = 'calcgreatness-specialized-workspace'
export interface SpecializedExport {
  format: typeof SPECIALIZED_EXPORT_FORMAT
  version: 1
  workspace: SpecializedKey
  state: SpecializedStates[SpecializedKey]
}

export const SPECIALIZED_DEFAULTS: SpecializedStates = {
  surface: {
    expression: 'sin(sqrt(x^2+y^2))',
    domain: { xMin: -5, xMax: 5, yMin: -5, yMax: 5 },
    camera: { yaw: -0.62, pitch: 0.86, zoom: 1 },
  },
  vectorField: {
    horizontal: '-y',
    vertical: 'x',
    bounds: { xMin: -5, xMax: 5, yMin: -5, yMax: 5 },
    seeds: [{ x: 2, y: 0 }],
    showLines: true,
    density: 13,
  },
  signal: { kind: 'sine', frequency: 125, sampleRate: 1000, length: 128, window: 'hann' },
  fourier: { expression: 'sign(sin(2*pi*x))', period: 1, harmonics: 9, sampleCount: 256, window: 'hann' },
  laplace: { expression: 'exp(-2*t)*(t+1)', inverseExpression: '1/(s+2) + 1/(s+2)^2' },
  units: { expression: '2 m + 35 cm', targetUnit: 'cm' },
  calculus: {
    expression: 'x^2 + y^2',
    point: { x: 1, y: 1 },
    direction: { x: 1, y: 1 },
    step: 0.001,
    zoom: 1,
  },
  optimization: {
    expression: '(x - 2)^2 + 1',
    direction: 'minimize',
    lower: -4,
    upper: 6,
    tolerance: 0.0001,
    maxIterations: 100,
    constraints: '',
  },
  linearProgramming: {
    direction: 'maximize',
    objective: { x: 3, y: 2 },
    bounds: { xMin: 0, xMax: 8, yMin: 0, yMax: 8 },
    constraints: [
      { id: 'c1', x: 2, y: 1, relation: '<=', bound: 8 },
      { id: 'c2', x: 1, y: 2, relation: '<=', bound: 8 },
    ],
  },
  geometry: {
    pointsA: [
      { x: -5, y: -3 },
      { x: 4, y: -4 },
      { x: 6, y: 2 },
      { x: 1, y: 5 },
      { x: -4, y: 3 },
      { x: 0, y: 0 },
    ],
    pointsB: [
      { x: -2, y: -2 },
      { x: 5, y: -1 },
      { x: 3, y: 4 },
      { x: -3, y: 3 },
    ],
  },
  experiment: {
    config: { expression: 'x + u', parameter: 'x', start: 0, end: 10, points: 21, trials: 1000, seed: 2025 },
    results: [],
  },
  notebook: { version: 1, cells: [] },
}

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown, max = 2048): value is string => typeof value === 'string' && value.length <= max
const finite = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
const point = (value: unknown): value is { x: number; y: number } =>
  object(value) && finite(value.x, -1e6, 1e6) && finite(value.y, -1e6, 1e6)
const validSurface = (v: unknown): v is SurfaceState =>
  object(v) &&
  text(v.expression) &&
  object(v.domain) &&
  validSurfaceDomain(v.domain as unknown as SurfaceDomain) &&
  object(v.camera) &&
  finite(v.camera.yaw, -1e4, 1e4) &&
  finite(v.camera.pitch, 0.12, 1.48) &&
  finite(v.camera.zoom, 0.25, 4)
const validField = (v: unknown): v is VectorFieldState =>
  object(v) &&
  text(v.horizontal) &&
  text(v.vertical) &&
  object(v.bounds) &&
  validFieldBounds(v.bounds as unknown as FieldBounds) &&
  Array.isArray(v.seeds) &&
  v.seeds.length <= 24 &&
  v.seeds.every(point) &&
  typeof v.showLines === 'boolean' &&
  finite(v.density, 9, 23) &&
  Number.isInteger(v.density)
const validSignal = (v: unknown): v is SignalState =>
  object(v) &&
  ['sine', 'two-tone', 'square'].includes(String(v.kind)) &&
  finite(v.frequency, 1, 10000) &&
  finite(v.sampleRate, 10, 20000) &&
  [64, 128, 256, 512, 1024].includes(Number(v.length)) &&
  ['rectangular', 'hann', 'hamming'].includes(String(v.window))
const validFourier = (v: unknown): v is FourierState =>
  object(v) &&
  text(v.expression, 512) &&
  finite(v.period, 0.001, 1e6) &&
  finite(v.harmonics, 1, 40) &&
  Number.isInteger(v.harmonics) &&
  [32, 64, 128, 256, 512, 1024].includes(Number(v.sampleCount)) &&
  ['rectangular', 'hann', 'hamming'].includes(String(v.window))
const validLaplace = (v: unknown): v is LaplaceState =>
  object(v) && text(v.expression, 512) && text(v.inverseExpression, 512)
const validUnits = (v: unknown): v is UnitsState =>
  object(v) && text(v.expression, 512) && text(v.targetUnit, 64)
const validCalculus = (v: unknown): v is CalculusState =>
  object(v) &&
  text(v.expression) &&
  point(v.point) &&
  point(v.direction) &&
  finite(v.step, 1e-7, 1) &&
  finite(v.zoom, 0.5, 3)
const validOptimization = (v: unknown): v is OptimizationState =>
  object(v) &&
  text(v.expression, 512) &&
  ['minimize', 'maximize'].includes(String(v.direction)) &&
  finite(v.lower, -1e6, 1e6) &&
  finite(v.upper, -1e6, 1e6) &&
  v.upper > v.lower &&
  finite(v.tolerance, 1e-8, 1e6) &&
  finite(v.maxIterations, 1, 10000) &&
  Number.isInteger(v.maxIterations) &&
  (v.constraints === undefined || text(v.constraints, 2048))
const validLinearProgramming = (v: unknown): v is LinearProgrammingState =>
  object(v) &&
  ['minimize', 'maximize'].includes(String(v.direction)) &&
  object(v.objective) &&
  finite(v.objective.x, -1e9, 1e9) &&
  finite(v.objective.y, -1e9, 1e9) &&
  object(v.bounds) &&
  finite(v.bounds.xMin, -1e9, 1e9) &&
  finite(v.bounds.xMax, -1e9, 1e9) &&
  v.bounds.xMin < v.bounds.xMax &&
  finite(v.bounds.yMin, -1e9, 1e9) &&
  finite(v.bounds.yMax, -1e9, 1e9) &&
  v.bounds.yMin < v.bounds.yMax &&
  Array.isArray(v.constraints) &&
  v.constraints.length <= 30 &&
  v.constraints.every(
    (c) =>
      object(c) &&
      text(c.id, 100) &&
      finite(c.x, -1e9, 1e9) &&
      finite(c.y, -1e9, 1e9) &&
      ['<=', '>=', '='].includes(String(c.relation)) &&
      finite(c.bound, -1e9, 1e9),
  )
const validGeometry = (v: unknown): v is GeometryState =>
  object(v) &&
  Array.isArray(v.pointsA) &&
  Array.isArray(v.pointsB) &&
  v.pointsA.length <= 500 &&
  v.pointsB.length <= 500 &&
  [...v.pointsA, ...v.pointsB].every((p) => object(p) && finite(p.x, -10, 10) && finite(p.y, -10, 10))
const validExperiment = (v: unknown): v is ExperimentState => {
  if (!object(v) || !object(v.config) || !Array.isArray(v.results) || v.results.length > 250) return false
  try {
    validateExperiment(v.config as unknown as ExperimentConfig)
  } catch {
    return false
  }
  const config = v.config as unknown as ExperimentConfig
  if (v.results.length > config.points) return false
  return v.results.every(
    (row) =>
      object(row) &&
      finite(row.parameter, -Number.MAX_VALUE, Number.MAX_VALUE) &&
      finite(row.mean, -Number.MAX_VALUE, Number.MAX_VALUE) &&
      finite(row.standardDeviation, 0, Number.MAX_VALUE) &&
      finite(row.minimum, -Number.MAX_VALUE, Number.MAX_VALUE) &&
      finite(row.maximum, -Number.MAX_VALUE, Number.MAX_VALUE) &&
      typeof row.valid === 'number' &&
      Number.isInteger(row.valid) &&
      row.valid >= 1 &&
      row.valid <= config.trials &&
      row.minimum <= row.mean &&
      row.mean <= row.maximum,
  )
}
const validators: { [K in SpecializedKey]: (value: unknown) => value is SpecializedStates[K] } = {
  surface: validSurface,
  vectorField: validField,
  signal: validSignal,
  fourier: validFourier,
  laplace: validLaplace,
  units: validUnits,
  calculus: validCalculus,
  optimization: validOptimization,
  linearProgramming: validLinearProgramming,
  notebook: (value): value is Notebook => validateNotebook(value) !== null,
  geometry: validGeometry,
  experiment: validExperiment,
}

export function makeSpecializedExport<K extends SpecializedKey>(
  workspace: K,
  state: SpecializedStates[K],
): SpecializedExport | null {
  if (!validators[workspace](state)) return null
  return { format: SPECIALIZED_EXPORT_FORMAT, version: 1, workspace, state }
}

export function validateSpecializedExport(value: unknown): SpecializedExport | null {
  if (
    !object(value) ||
    value.format !== SPECIALIZED_EXPORT_FORMAT ||
    value.version !== 1 ||
    typeof value.workspace !== 'string'
  )
    return null
  if (!Object.hasOwn(validators, value.workspace)) return null
  const workspace = value.workspace as SpecializedKey
  const validator = validators[workspace] as (candidate: unknown) => boolean
  if (!validator(value.state)) return null
  return { format: SPECIALIZED_EXPORT_FORMAT, version: 1, workspace, state: value.state } as SpecializedExport
}

export function importSpecializedExport(
  value: unknown,
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): SpecializedExport | null {
  const backup = validateSpecializedExport(value)
  if (!backup || !persistSpecializedState(backup.workspace, backup.state as never, storage)) return null
  return backup
}

export const SPECIALIZED_IMPORT_EVENT = 'calcgreatness:specialized-imported'
const liveStates = new Map<SpecializedKey, SpecializedStates[SpecializedKey]>()

export function currentSpecializedState<K extends SpecializedKey>(key: K): SpecializedStates[K] {
  return (liveStates.get(key) as SpecializedStates[K] | undefined) ?? loadSpecializedState(key)
}

function readStore(storage: Pick<Storage, 'getItem'>): SpecializedStore {
  try {
    const raw = JSON.parse(storage.getItem(SPECIALIZED_STORAGE_KEY) ?? 'null') as unknown
    if (!object(raw) || raw.version !== 1 || !object(raw.workspaces)) return { version: 1, workspaces: {} }
    const workspaces: Partial<SpecializedStates> = {}
    for (const key of Object.keys(validators) as SpecializedKey[]) {
      const saved = raw.workspaces[key]
      const value =
        key === 'fourier' && object(saved) && text(saved.expression, 512) && finite(saved.period, 0.001, 1e6)
          ? {
              ...SPECIALIZED_DEFAULTS.fourier,
              ...saved,
              sampleCount: [32, 64, 128, 256, 512, 1024].includes(Number(saved.sampleCount))
                ? saved.sampleCount
                : SPECIALIZED_DEFAULTS.fourier.sampleCount,
              window: ['rectangular', 'hann', 'hamming'].includes(String(saved.window))
                ? saved.window
                : SPECIALIZED_DEFAULTS.fourier.window,
            }
          : saved
      if (validators[key](value))
        (workspaces as Record<string, unknown>)[key] =
          key === 'optimization'
            ? { ...value, constraints: (value as Partial<OptimizationState>).constraints ?? '' }
            : value
    }
    return { version: 1, workspaces }
  } catch {
    return { version: 1, workspaces: {} }
  }
}

export function loadSpecializedState<K extends SpecializedKey>(
  key: K,
  storage: Pick<Storage, 'getItem'> = localStorage,
): SpecializedStates[K] {
  const store = readStore(storage)
  const current = store.workspaces[key]
  if (current) return current
  // Migration from the notebook's original standalone v1 key.
  if (key === 'notebook') {
    try {
      const legacy = validateNotebook(JSON.parse(storage.getItem(NOTEBOOK_STORAGE_KEY) ?? 'null'))
      if (legacy) return legacy as SpecializedStates[K]
    } catch {
      /* Fall back to an empty notebook when storage is unreadable. */
    }
  }
  return SPECIALIZED_DEFAULTS[key]
}

export function persistSpecializedState<K extends SpecializedKey>(
  key: K,
  value: SpecializedStates[K],
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): boolean {
  if (!validators[key](value)) return false
  try {
    const store = readStore(storage)
    storage.setItem(
      SPECIALIZED_STORAGE_KEY,
      JSON.stringify({ version: 1, workspaces: { ...store.workspaces, [key]: value } }),
    )
    return true
  } catch {
    return false
  }
}

export function useSpecializedState<K extends SpecializedKey>(key: K, autoPersist = true) {
  const [value, setValue] = useState<SpecializedStates[K]>(() => loadSpecializedState(key))
  const latest = useRef(value)
  latest.current = value
  liveStates.set(key, value)
  const update: Dispatch<SetStateAction<SpecializedStates[K]>> = useCallback(
    (next) => {
      const resolved =
        typeof next === 'function'
          ? (next as (previous: SpecializedStates[K]) => SpecializedStates[K])(latest.current)
          : next
      latest.current = resolved
      liveStates.set(key, resolved)
      setValue(resolved)
    },
    [key],
  )
  useEffect(() => {
    if (!autoPersist) return
    const timer = window.setTimeout(() => persistSpecializedState(key, value), 200)
    return () => window.clearTimeout(timer)
  }, [autoPersist, key, value])
  useEffect(() => {
    const refresh = (event: Event) => {
      const detail = (event as CustomEvent<{ workspace?: SpecializedKey }>).detail
      if (detail?.workspace === key) setValue(loadSpecializedState(key))
    }
    window.addEventListener(SPECIALIZED_IMPORT_EVENT, refresh)
    return () => window.removeEventListener(SPECIALIZED_IMPORT_EVENT, refresh)
  }, [key])
  useEffect(
    () => () => {
      if (autoPersist) persistSpecializedState(key, latest.current)
    },
    [autoPersist, key],
  )
  return [value, update] as const
}
