import { describe, expect, it } from 'vitest'
import { emptyNotebook, NOTEBOOK_STORAGE_KEY } from './notebook'
import {
  SPECIALIZED_DEFAULTS,
  SPECIALIZED_STORAGE_KEY,
  importSpecializedExport,
  loadSpecializedState,
  makeSpecializedExport,
  persistSpecializedState,
  validateSpecializedExport,
} from './specializedWorkspace'
import type { SpecializedStore } from './specializedWorkspace'

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
  }
}

describe('specialized workspace persistence', () => {
  it('round trips every specialized workspace through a versioned export', () => {
    const storage = memoryStorage()
    for (const workspace of [
      'surface',
      'vectorField',
      'signal',
      'fourier',
      'laplace',
      'units',
      'calculus',
      'optimization',
      'notebook',
      'geometry',
      'linearProgramming',
      'experiment',
    ] as const) {
      const state = SPECIALIZED_DEFAULTS[workspace]
      const backup = makeSpecializedExport(workspace, state)
      expect(backup).toMatchObject({
        format: 'calcgreatness-specialized-workspace',
        version: 1,
        workspace,
        state,
      })
      expect(validateSpecializedExport(JSON.parse(JSON.stringify(backup)))).toEqual(backup)
      expect(importSpecializedExport(backup, storage)).toEqual(backup)
      expect(loadSpecializedState(workspace, storage)).toEqual(state)
    }
  })

  it('rejects unknown formats, versions, workspaces, and invalid state without changing storage', () => {
    const storage = memoryStorage()
    const valid = makeSpecializedExport('signal', SPECIALIZED_DEFAULTS.signal)!
    const malformed = [
      { ...valid, format: 'other' },
      { ...valid, version: 2 },
      { ...valid, workspace: 'unknown' },
      { ...valid, state: { ...SPECIALIZED_DEFAULTS.signal, length: 200 } },
    ]
    for (const value of malformed) {
      expect(validateSpecializedExport(value)).toBeNull()
      expect(importSpecializedExport(value, storage)).toBeNull()
    }
    expect(storage.values.size).toBe(0)
  })

  it('restores a versioned workspace after reload', () => {
    const storage = memoryStorage()
    const next = { ...SPECIALIZED_DEFAULTS.signal, kind: 'square' as const, frequency: 440, length: 512 }

    expect(persistSpecializedState('signal', next, storage)).toBe(true)
    expect(loadSpecializedState('signal', storage)).toEqual(next)
    expect(JSON.parse(storage.values.get(SPECIALIZED_STORAGE_KEY)!)).toMatchObject({
      version: 1,
      workspaces: { signal: next },
    })
  })

  it('persists experiment inputs and finite results, and rejects mismatched result summaries', () => {
    const storage = memoryStorage()
    const experiment = {
      config: { expression: 'x + u', parameter: 'x', start: 0, end: 1, points: 2, trials: 10, seed: 4 },
      results: [
        { parameter: 0, mean: 0.5, standardDeviation: 0.3, minimum: 0.1, maximum: 0.9, valid: 10 },
        { parameter: 1, mean: 1.5, standardDeviation: 0.3, minimum: 1.1, maximum: 1.9, valid: 10 },
      ],
    }
    expect(persistSpecializedState('experiment', experiment, storage)).toBe(true)
    expect(loadSpecializedState('experiment', storage)).toEqual(experiment)
    expect(
      persistSpecializedState(
        'experiment',
        { ...experiment, results: [{ ...experiment.results[0], mean: 3 }] },
        storage,
      ),
    ).toBe(false)
    expect(loadSpecializedState('experiment', storage)).toEqual(experiment)
  })

  it('migrates saved optimization settings that predate constraints', () => {
    const { constraints: _constraints, ...legacy } = SPECIALIZED_DEFAULTS.optimization
    const storage = memoryStorage({
      [SPECIALIZED_STORAGE_KEY]: JSON.stringify({ version: 1, workspaces: { optimization: legacy } }),
    })
    expect(loadSpecializedState('optimization', storage)).toEqual(SPECIALIZED_DEFAULTS.optimization)
  })

  it('keeps saved Fourier function and period while adding transform settings', () => {
    const old = { expression: 'cos(3*x)', period: 4, harmonics: 12 }
    const storage = memoryStorage({
      [SPECIALIZED_STORAGE_KEY]: JSON.stringify({ version: 1, workspaces: { fourier: old } }),
    })
    expect(loadSpecializedState('fourier', storage)).toEqual({ ...old, sampleCount: 256, window: 'hann' })
  })

  it('keeps each workspace when switching and saving another one', () => {
    const storage = memoryStorage()
    const units = { ...SPECIALIZED_DEFAULTS.units, expression: '12 km / 30 min', targetUnit: 'km/h' }
    const surface = { ...SPECIALIZED_DEFAULTS.surface, expression: 'x^2 + y^2' }

    persistSpecializedState('units', units, storage)
    persistSpecializedState('surface', surface, storage)

    expect(loadSpecializedState('units', storage)).toEqual(units)
    expect(loadSpecializedState('surface', storage)).toEqual(surface)
  })

  it('drops invalid state values and unsupported store versions to defaults', () => {
    const invalid: SpecializedStore = {
      version: 1,
      workspaces: { signal: { ...SPECIALIZED_DEFAULTS.signal, length: 200 } as never },
    }
    const storage = memoryStorage({ [SPECIALIZED_STORAGE_KEY]: JSON.stringify(invalid) })

    expect(loadSpecializedState('signal', storage)).toEqual(SPECIALIZED_DEFAULTS.signal)
    storage.setItem(
      SPECIALIZED_STORAGE_KEY,
      JSON.stringify({ version: 2, workspaces: { units: SPECIALIZED_DEFAULTS.units } }),
    )
    expect(loadSpecializedState('units', storage)).toEqual(SPECIALIZED_DEFAULTS.units)
  })

  it('migrates the notebook from its original standalone versioned key', () => {
    const notebook = { version: 1 as const, cells: [{ id: 'cell-1', name: 'answer', expression: '6 * 7' }] }
    const storage = memoryStorage({ [NOTEBOOK_STORAGE_KEY]: JSON.stringify(notebook) })

    expect(loadSpecializedState('notebook', storage)).toEqual(notebook)
    expect(loadSpecializedState('notebook', memoryStorage())).toEqual(emptyNotebook())
  })

  it('falls back cleanly when reads fail and reports failed writes', () => {
    const brokenRead = {
      getItem: () => {
        throw new Error('storage blocked')
      },
      setItem: () => {},
    }
    const brokenWrite = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota exceeded')
      },
    }

    expect(loadSpecializedState('surface', brokenRead)).toEqual(SPECIALIZED_DEFAULTS.surface)
    expect(persistSpecializedState('surface', SPECIALIZED_DEFAULTS.surface, brokenWrite)).toBe(false)
  })
})
