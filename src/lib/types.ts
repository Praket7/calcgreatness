export type RowKind = 'expression' | 'note' | 'table' | 'folder'
export interface TablePoint {
  x: string
  y: string
  weight?: string
}
export interface Row {
  id: string
  kind: RowKind
  latex: string
  expr: string
  color: string
  visible: boolean
  collapsed?: boolean
  points?: TablePoint[]
  folderId?: string
  min?: number
  max?: number
  step?: number
  parameter?: number
}
export interface Bounds {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
}
export interface GraphSettings {
  grid: boolean
  axes: boolean
  numbers: boolean
  degrees: boolean
  aspect: boolean
}
export interface GraphPointAnnotation {
  id: string
  name: string
  x: number
  y: number
}
export interface GraphMeasurement {
  id: string
  name: string
  from: string
  to: string
}
export interface GraphAnnotations {
  points: GraphPointAnnotation[]
  measurements: GraphMeasurement[]
}
export interface Workspace {
  version: 1
  title: string
  rows: Row[]
  bounds: Bounds
  settings: GraphSettings
  annotations: GraphAnnotations
}
export const COLORS = ['#1e64ed', '#ef731b', '#388c46', '#6042a6', '#fa7e19', '#008d9c', '#b54184']
export const DEFAULT_BOUNDS: Bounds = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 }
export const DEFAULT_SETTINGS: GraphSettings = {
  grid: true,
  axes: true,
  numbers: true,
  degrees: false,
  aspect: true,
}
export const initialWorkspace = (): Workspace => ({
  version: 1,
  title: 'Untitled graph',
  rows: [
    {
      id: 'initial-1',
      kind: 'expression',
      latex: 'y=\\sin(x)',
      expr: 'y=sin(x)',
      color: COLORS[0],
      visible: true,
    },
    {
      id: 'initial-2',
      kind: 'expression',
      latex: 'y=\\frac{x^2}{4}-1',
      expr: 'y=x^2/4-1',
      color: COLORS[1],
      visible: true,
    },
  ],
  bounds: { ...DEFAULT_BOUNDS },
  settings: { ...DEFAULT_SETTINGS },
  annotations: { points: [], measurements: [] },
})
export function newRow(kind: RowKind, index: number): Row {
  return {
    id: crypto.randomUUID(),
    kind,
    latex: '',
    expr: '',
    color: COLORS[index % COLORS.length],
    visible: true,
    ...(kind === 'table'
      ? {
          points: [
            { x: '-2', y: '4' },
            { x: '-1', y: '1' },
            { x: '0', y: '0' },
            { x: '1', y: '1' },
            { x: '2', y: '4' },
          ],
        }
      : {}),
  }
}
