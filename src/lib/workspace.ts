import {
  COLORS,
  DEFAULT_SETTINGS,
  initialWorkspace,
  type GraphAnnotations,
  type Row,
  type Workspace,
} from './types'
import { validBounds } from './geometry'

export const STORAGE_KEY = 'calcgreatness.workspace.v1'
export const LIBRARY_KEY = 'calcgreatness.library.v1'
export const COLLECTIONS_KEY = 'calcgreatness.collections.v1'
export const MAX_ROWS = 150
export const MAX_TABLE_POINTS = 500
export const MAX_ANNOTATED_POINTS = 100
export const MAX_MEASUREMENTS = 100
export const MAX_SHARED_WORKSPACE_LENGTH = 250000
export interface SavedGraph {
  id: string
  updated: number
  workspace: Workspace
  collection?: string
}
export interface LibraryBackup {
  format: 'calcgreatness-library'
  version: 1
  graphs: SavedGraph[]
  collections: string[]
}
export const MAX_COLLECTION_NAME = 40
export function normalizeCollectionName(value: string): string {
  return value.trim().slice(0, MAX_COLLECTION_NAME)
}
export function loadCollections(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(COLLECTIONS_KEY) ?? '[]')
    return Array.isArray(raw)
      ? [
          ...new Set(
            raw
              .filter((v): v is string => typeof v === 'string')
              .map(normalizeCollectionName)
              .filter(Boolean),
          ),
        ].slice(0, 100)
      : []
  } catch {
    return []
  }
}
export function persistCollections(
  names: string[],
  getStorage: () => Pick<Storage, 'setItem'> = () => localStorage,
): boolean {
  try {
    getStorage().setItem(
      COLLECTIONS_KEY,
      JSON.stringify([...new Set(names.map(normalizeCollectionName).filter(Boolean))].slice(0, 100)),
    )
    return true
  } catch {
    return false
  }
}
export function validateLibraryBackup(raw: unknown): LibraryBackup | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Partial<LibraryBackup>
  if (
    value.format !== 'calcgreatness-library' ||
    value.version !== 1 ||
    !Array.isArray(value.graphs) ||
    value.graphs.length > 50 ||
    (value.collections !== undefined &&
      (!Array.isArray(value.collections) ||
        value.collections.length > 100 ||
        value.collections.some((name) => typeof name !== 'string')))
  )
    return null
  const ids = new Set<string>()
  const graphs: SavedGraph[] = []
  for (const graph of value.graphs) {
    const workspace = validateWorkspace(graph?.workspace)
    if (
      !workspace ||
      typeof graph.id !== 'string' ||
      !graph.id ||
      ids.has(graph.id) ||
      !Number.isFinite(graph.updated)
    )
      return null
    ids.add(graph.id)
    const collection = typeof graph.collection === 'string' ? normalizeCollectionName(graph.collection) : ''
    graphs.push({
      id: graph.id.slice(0, 100),
      updated: graph.updated,
      workspace,
      ...(collection ? { collection } : {}),
    })
  }
  const collections = [
    ...new Set(
      [
        ...(value.collections ?? []).map(normalizeCollectionName),
        ...graphs.map((graph) => graph.collection ?? ''),
      ].filter(Boolean),
    ),
  ]
  if (collections.length > 100) return null
  return { format: 'calcgreatness-library', version: 1, graphs, collections }
}
export function makeLibraryBackup(graphs: SavedGraph[], collections: string[] = []): LibraryBackup {
  return {
    format: 'calcgreatness-library',
    version: 1,
    graphs: graphs.slice(0, 50),
    collections: [...new Set(collections.map(normalizeCollectionName).filter(Boolean))].slice(0, 100),
  }
}
export function persistLibrary(
  entries: SavedGraph[],
  getStorage: () => Pick<Storage, 'setItem'> = () => localStorage,
): boolean {
  try {
    getStorage().setItem(LIBRARY_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}
export function validateWorkspace(raw: unknown): Workspace | null {
  if (!raw || typeof raw !== 'object') return null
  const w = raw as Workspace
  if (
    w.version !== 1 ||
    !Array.isArray(w.rows) ||
    w.rows.length > MAX_ROWS ||
    !w.bounds ||
    !validBounds(w.bounds) ||
    !w.settings ||
    typeof w.title !== 'string'
  )
    return null
  const ids = new Set<string>()
  const rows: Row[] = []
  for (const r of w.rows) {
    if (
      !r ||
      typeof r.id !== 'string' ||
      ids.has(r.id) ||
      !['expression', 'note', 'table', 'folder'].includes(r.kind) ||
      typeof r.latex !== 'string' ||
      typeof r.expr !== 'string' ||
      r.latex.length > 2048 ||
      r.expr.length > 2048
    )
      return null
    ids.add(r.id)
    const row: Row = {
      id: r.id,
      kind: r.kind,
      latex: r.latex,
      expr: r.expr,
      color: COLORS.includes(r.color) ? r.color : COLORS[rows.length % COLORS.length],
      visible: r.visible !== false,
    }
    if (typeof r.folderId === 'string') row.folderId = r.folderId
    if (typeof r.collapsed === 'boolean') row.collapsed = r.collapsed
    if (Number.isFinite(r.min) && Number.isFinite(r.max) && r.max! > r.min!) {
      row.min = r.min
      row.max = r.max
    }
    if (Number.isFinite(r.step) && r.step! > 0) row.step = r.step
    if (Number.isFinite(r.parameter))
      row.parameter =
        row.min !== undefined && row.max !== undefined
          ? Math.max(row.min, Math.min(row.max, r.parameter!))
          : r.parameter
    if (Array.isArray(r.points))
      row.points = r.points
        .slice(0, MAX_TABLE_POINTS)
        .filter((p) => p && typeof p.x === 'string' && typeof p.y === 'string')
        .map((p) => ({ x: p.x.slice(0, 80), y: p.y.slice(0, 80) }))
    rows.push(row)
  }
  const folders = new Set(rows.filter((row) => row.kind === 'folder').map((row) => row.id))
  if (
    rows.some((row) =>
      row.kind === 'folder'
        ? row.folderId !== undefined
        : row.folderId !== undefined && !folders.has(row.folderId),
    )
  )
    return null
  const settings = { ...DEFAULT_SETTINGS }
  for (const key of Object.keys(settings) as (keyof typeof settings)[])
    if (typeof w.settings[key] === 'boolean') settings[key] = w.settings[key]
  const annotations: GraphAnnotations = { points: [], measurements: [] }
  if (w.annotations !== undefined) {
    if (
      !w.annotations ||
      !Array.isArray(w.annotations.points) ||
      !Array.isArray(w.annotations.measurements) ||
      w.annotations.points.length > MAX_ANNOTATED_POINTS ||
      w.annotations.measurements.length > MAX_MEASUREMENTS
    )
      return null
    const pointIds = new Set<string>()
    for (const point of w.annotations.points) {
      if (
        !point ||
        typeof point.id !== 'string' ||
        !point.id ||
        pointIds.has(point.id) ||
        typeof point.name !== 'string' ||
        point.name.length > 60 ||
        !Number.isFinite(point.x) ||
        !Number.isFinite(point.y) ||
        Math.abs(point.x) > 1e12 ||
        Math.abs(point.y) > 1e12
      )
        return null
      pointIds.add(point.id)
      annotations.points.push({
        id: point.id.slice(0, 100),
        name: point.name.trim() || `Point ${annotations.points.length + 1}`,
        x: point.x,
        y: point.y,
      })
    }
    const measurementIds = new Set<string>()
    for (const measurement of w.annotations.measurements) {
      if (
        !measurement ||
        typeof measurement.id !== 'string' ||
        !measurement.id ||
        measurementIds.has(measurement.id) ||
        typeof measurement.name !== 'string' ||
        measurement.name.length > 60 ||
        typeof measurement.from !== 'string' ||
        typeof measurement.to !== 'string' ||
        measurement.from === measurement.to ||
        !pointIds.has(measurement.from) ||
        !pointIds.has(measurement.to)
      )
        return null
      measurementIds.add(measurement.id)
      annotations.measurements.push({
        id: measurement.id.slice(0, 100),
        name: measurement.name.trim() || 'Distance',
        from: measurement.from,
        to: measurement.to,
      })
    }
  }
  return { version: 1, title: w.title.slice(0, 80), rows, bounds: { ...w.bounds }, settings, annotations }
}
export function encodeWorkspace(w: Workspace): string {
  const bytes = new TextEncoder().encode(JSON.stringify(w))
  if (Math.ceil((bytes.length * 4) / 3) > MAX_SHARED_WORKSPACE_LENGTH + 2) {
    throw new Error('This graph is too large to share by link. Export it as a graph file instead.')
  }
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  if (encoded.length > MAX_SHARED_WORKSPACE_LENGTH) {
    throw new Error('This graph is too large to share by link. Export it as a graph file instead.')
  }
  return encoded
}
export function makeShareUrl(w: Workspace, origin: string, pathname: string): string {
  return `${origin}${pathname}#graph=${encodeWorkspace(w)}`
}
export function decodeWorkspace(hash: string): Workspace | null {
  try {
    const raw = hash.replace(/^#graph=/, '')
    if (raw.length > MAX_SHARED_WORKSPACE_LENGTH) return null
    const binary = atob(raw.replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    return validateWorkspace(JSON.parse(new TextDecoder().decode(bytes)))
  } catch {
    return null
  }
}
export function loadWorkspace(): Workspace {
  if (location.hash.startsWith('#graph=')) {
    const shared = decodeWorkspace(location.hash)
    if (shared) return shared
  }
  try {
    return validateWorkspace(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')) ?? initialWorkspace()
  } catch {
    return initialWorkspace()
  }
}
export function loadLibrary(): SavedGraph[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(LIBRARY_KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .flatMap((v) => {
        const workspace = validateWorkspace(v?.workspace)
        if (!workspace || typeof v.id !== 'string' || !Number.isFinite(v.updated)) return []
        const collection = typeof v.collection === 'string' ? normalizeCollectionName(v.collection) : ''
        return [{ id: v.id, updated: v.updated, workspace, ...(collection ? { collection } : {}) }]
      })
      .slice(0, 50)
  } catch {
    return []
  }
}
