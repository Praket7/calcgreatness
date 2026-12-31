import { describe, expect, it } from 'vitest'
import { initialWorkspace } from './types'
import {
  COLLECTIONS_KEY,
  decodeWorkspace,
  encodeWorkspace,
  LIBRARY_KEY,
  makeLibraryBackup,
  makeShareUrl,
  MAX_ROWS,
  MAX_SHARED_WORKSPACE_LENGTH,
  MAX_TABLE_POINTS,
  normalizeCollectionName,
  persistCollections,
  persistLibrary,
  validateLibraryBackup,
  validateWorkspace,
} from './workspace'

describe('workspace row limit', () => {
  it('accepts workspaces at the editor limit and rejects larger ones', () => {
    const workspace = initialWorkspace()
    const rows = Array.from({ length: MAX_ROWS }, (_, index) => ({
      id: `row-${index}`,
      kind: 'expression' as const,
      latex: '',
      expr: '',
      color: '#c74440',
      visible: true,
    }))

    expect(validateWorkspace({ ...workspace, rows })).not.toBeNull()
    expect(
      validateWorkspace({ ...workspace, rows: [...rows, { ...rows[0], id: 'row-over-limit' }] }),
    ).toBeNull()
  })
})

describe('workspace table point limit', () => {
  it('uses the shared limit when loading large tables', () => {
    const workspace = initialWorkspace()
    const row = {
      id: 'table-1',
      kind: 'table' as const,
      latex: '',
      expr: '',
      color: '#c74440',
      visible: true,
      points: Array.from({ length: MAX_TABLE_POINTS + 1 }, (_, index) => ({
        x: String(index),
        y: String(index),
      })),
    }

    expect(validateWorkspace({ ...workspace, rows: [row] })?.rows[0].points).toHaveLength(MAX_TABLE_POINTS)
  })
})

describe('parametric workspace state', () => {
  it('preserves and bounds the traced parameter when loading shared graphs', () => {
    const workspace = initialWorkspace()
    const row = {
      id: 'curve',
      kind: 'expression' as const,
      latex: '',
      expr: '(cos(t),sin(t))',
      color: '#c74440',
      visible: true,
      min: 0,
      max: 4,
      step: 0.05,
      parameter: 9,
    }
    const loaded = decodeWorkspace(`#graph=${encodeWorkspace({ ...workspace, rows: [row] })}`)

    expect(loaded?.rows[0]).toMatchObject({ min: 0, max: 4, step: 0.05, parameter: 4 })
  })
})

describe('saved graph persistence', () => {
  it('reports storage failures without throwing', () => {
    const storage = {
      setItem: () => {
        throw new Error('quota exceeded')
      },
    }

    expect(persistLibrary([], () => storage)).toBe(false)
  })

  it('writes the updated library before reporting success', () => {
    const writes: [string, string][] = []
    const storage = { setItem: (key: string, value: string) => writes.push([key, value]) }

    expect(persistLibrary([], () => storage)).toBe(true)
    expect(writes).toEqual([[LIBRARY_KEY, '[]']])
  })
})

describe('saved graph collections and backups', () => {
  it('normalizes collection names and round trips a portable library backup', () => {
    const graph = { id: 'saved-1', updated: 42, collection: '  Trig  ', workspace: initialWorkspace() }
    const backup = makeLibraryBackup([graph], ['Trig', 'Empty'])

    expect(normalizeCollectionName('  Trig  ')).toBe('Trig')
    expect(validateLibraryBackup(JSON.parse(JSON.stringify(backup)))).toEqual({
      ...backup,
      graphs: [{ ...graph, collection: 'Trig' }],
    })
    const writes: [string, string][] = []
    expect(
      persistCollections([' Trig ', 'Trig', ''], () => ({
        setItem: (key, value) => writes.push([key, value]),
      })),
    ).toBe(true)
    expect(writes).toEqual([[COLLECTIONS_KEY, '["Trig"]']])
  })

  it('rejects malformed backups and duplicate graph ids', () => {
    const graph = { id: 'saved-1', updated: 42, workspace: initialWorkspace() }

    expect(
      validateLibraryBackup({ format: 'calcgreatness-library', version: 1, graphs: [graph, graph] }),
    ).toBeNull()
    expect(validateLibraryBackup({ format: 'calcgreatness-library', version: 2, graphs: [] })).toBeNull()
  })

  it('rejects backups that exceed the collection limit across graphs and definitions', () => {
    const graph = {
      id: 'saved-1',
      updated: 42,
      collection: 'Graph collection',
      workspace: initialWorkspace(),
    }

    expect(
      validateLibraryBackup({
        format: 'calcgreatness-library',
        version: 1,
        graphs: [graph],
        collections: Array.from({ length: 100 }, (_, i) => `Collection ${i}`),
      }),
    ).toBeNull()
  })
})

describe('workspace share links', () => {
  it('builds an app URL whose hash restores the complete workspace', () => {
    const workspace = initialWorkspace()
    const url = new URL(makeShareUrl(workspace, 'https://calcgreatness.example', '/app'))

    expect(url.origin + url.pathname).toBe('https://calcgreatness.example/app')
    expect(decodeWorkspace(url.hash)).toEqual(workspace)
  })

  it('round trips workspaces within the decoder size limit', () => {
    const workspace = initialWorkspace()

    expect(encodeWorkspace(workspace).length).toBeLessThanOrEqual(MAX_SHARED_WORKSPACE_LENGTH)
    expect(decodeWorkspace(`#graph=${encodeWorkspace(workspace)}`)).toEqual(workspace)
  })

  it('rejects workspaces that would create links the decoder cannot load', () => {
    const workspace = { ...initialWorkspace(), title: 'x'.repeat(200000) }

    expect(() => encodeWorkspace(workspace)).toThrow(
      'This graph is too large to share by link. Export it as a graph file instead.',
    )
  })
})

describe('graph annotation persistence', () => {
  it('round trips named points and labeled distance measurements through workspace links', () => {
    const workspace = {
      ...initialWorkspace(),
      annotations: {
        points: [
          { id: 'a', name: 'Start', x: 0, y: 0 },
          { id: 'b', name: 'End', x: 3, y: 4 },
        ],
        measurements: [{ id: 'length', name: 'Length', from: 'a', to: 'b' }],
      },
    }

    expect(decodeWorkspace(`#graph=${encodeWorkspace(workspace)}`)?.annotations).toEqual(
      workspace.annotations,
    )
  })

  it('rejects non-finite points and measurements that reference missing or identical points', () => {
    const workspace = initialWorkspace()
    const point = { id: 'a', name: 'A', x: 1, y: 2 }
    expect(
      validateWorkspace({
        ...workspace,
        annotations: { points: [{ ...point, x: Infinity }], measurements: [] },
      }),
    ).toBeNull()
    expect(
      validateWorkspace({
        ...workspace,
        annotations: { points: [point], measurements: [{ id: 'm', name: 'Bad', from: 'a', to: 'missing' }] },
      }),
    ).toBeNull()
    expect(
      validateWorkspace({
        ...workspace,
        annotations: { points: [point], measurements: [{ id: 'm', name: 'Bad', from: 'a', to: 'a' }] },
      }),
    ).toBeNull()
  })

  it('loads older workspaces without annotations as empty annotations', () => {
    const { annotations: _annotations, ...older } = initialWorkspace()
    expect(validateWorkspace(older)?.annotations).toEqual({ points: [], measurements: [] })
  })
})
