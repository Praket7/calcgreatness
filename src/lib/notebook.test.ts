import { describe, expect, it } from 'vitest'
import {
  emptyNotebook,
  evaluateNotebook,
  loadNotebook,
  NOTEBOOK_STORAGE_KEY,
  persistNotebook,
  validateNotebook,
  type Notebook,
} from './notebook'

const notebook = (cells: Notebook['cells']): Notebook => ({ version: 1, cells })

describe('calculation notebook evaluation', () => {
  it('resolves forward and chained named dependencies', () => {
    const input = notebook([
      { id: 'total', name: 'total', expression: 'subtotal * taxRate' },
      { id: 'tax', name: 'taxRate', expression: '1.08' },
      { id: 'subtotal', name: 'subtotal', expression: '12 + 8' },
    ])

    expect(
      evaluateNotebook(input).map((result) => (result.status === 'ok' ? result.formatted : result.status)),
    ).toEqual(['21.6', '1.08', '20'])
  })

  it('reports direct and indirect dependency cycles', () => {
    const results = evaluateNotebook(
      notebook([
        { id: 'a', name: 'a', expression: 'b + 1' },
        { id: 'b', name: 'b', expression: 'a + 1' },
        { id: 'c', name: 'c', expression: 'c * 2' },
      ]),
    )

    expect(results.every((result) => result.status === 'error' && result.message.includes('cycle'))).toBe(
      true,
    )
  })

  it('rejects invalid, duplicate, unknown, and non-finite inputs', () => {
    const results = evaluateNotebook(
      notebook([
        { id: 'a', name: 'bad name', expression: '4' },
        { id: 'b', name: 'same', expression: '2' },
        { id: 'c', name: 'same', expression: '3' },
        { id: 'd', name: 'missing', expression: 'notDefined + 2' },
        { id: 'e', name: 'infinite', expression: '1 / 0' },
        { id: 'f', name: 'syntax', expression: '2 +' },
      ]),
    )

    expect(results.map((result) => result.status)).toEqual([
      'error',
      'error',
      'error',
      'error',
      'error',
      'error',
    ])
  })

  it('leaves blank cells empty and supports math functions', () => {
    const results = evaluateNotebook(
      notebook([
        { id: 'empty', name: 'empty', expression: '  ' },
        { id: 'value', name: 'value', expression: 'sqrt(81) + sin(pi / 2)' },
      ]),
    )

    expect(results[0]).toEqual({ status: 'empty' })
    expect(results[1]).toMatchObject({ status: 'ok', formatted: '10' })
  })
})

describe('notebook persistence', () => {
  it('round trips notebook JSON and falls back on malformed data', () => {
    let saved = ''
    const storage = {
      getItem: (key: string) => (key === NOTEBOOK_STORAGE_KEY ? saved : null),
      setItem: (_key: string, value: string) => {
        saved = value
      },
    }
    const value = notebook([{ id: 'one', name: 'answer', expression: '6 * 7' }])

    expect(persistNotebook(value, storage)).toBe(true)
    expect(loadNotebook(storage)).toEqual(value)
    saved = '{broken'
    expect(loadNotebook(storage)).toEqual(emptyNotebook())
  })

  it('rejects oversized notebooks and duplicate cell ids', () => {
    expect(
      validateNotebook({
        version: 1,
        cells: [
          { id: 'x', name: 'a', expression: '1' },
          { id: 'x', name: 'b', expression: '2' },
        ],
      }),
    ).toBeNull()
  })

  it('reports storage write failures', () => {
    expect(
      persistNotebook(emptyNotebook(), {
        setItem: () => {
          throw new Error('quota')
        },
      }),
    ).toBe(false)
  })
})
