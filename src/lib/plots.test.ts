import { describe, expect, it } from 'vitest'
import { compileRows } from './plots'
import { DEFAULT_SETTINGS, type Row } from './types'

describe('compileRows table points', () => {
  it('keeps zero coordinates and skips rows with blank coordinates', () => {
    const row: Row = {
      id: 'table-1',
      kind: 'table',
      latex: '',
      expr: '',
      color: '#000000',
      visible: true,
      points: [
        { x: '0', y: '3' },
        { x: '2', y: '' },
        { x: ' ', y: '4' },
        { x: '-1', y: '0' },
      ],
    }

    const plot = compileRows([row], DEFAULT_SETTINGS).plots[0]

    expect(plot).toMatchObject({
      kind: 'points',
      points: [
        [0, 3],
        [-1, 0],
      ],
    })
  })
})

describe('compileRows built-in names', () => {
  it('rejects definitions and values that shadow built-in functions', () => {
    const rows: Row[] = [
      { id: 'function', kind: 'expression', latex: '', expr: 'sin(x)=x', color: '#000000', visible: true },
      { id: 'value', kind: 'expression', latex: '', expr: 'sin=2', color: '#000000', visible: true },
      { id: 'use', kind: 'expression', latex: '', expr: 'y=sin(x)', color: '#000000', visible: true },
    ]

    const program = compileRows(rows, DEFAULT_SETTINGS)

    expect(program.rows.map((row) => row.error)).toEqual([
      'Built-in function names cannot be redefined.',
      'Built-in function names cannot be redefined.',
      undefined,
    ])
    expect(program.scope.sin).toBeUndefined()
    expect(program.plots[0]).toMatchObject({ kind: 'explicit' })
    if (program.plots[0]?.kind === 'explicit') expect(program.plots[0].fn(Math.PI / 2)).toBeCloseTo(1)
  })

  it('rejects redefined built-in constants and preserves their values', () => {
    const rows: Row[] = [
      { id: 'pi', kind: 'expression', latex: '', expr: 'pi=3', color: '#000000', visible: true },
      { id: 'e', kind: 'expression', latex: '', expr: 'e(x)=x', color: '#000000', visible: true },
      { id: 'use', kind: 'expression', latex: '', expr: 'y=sin(pi/2)+e', color: '#000000', visible: true },
    ]

    const program = compileRows(rows, DEFAULT_SETTINGS)

    expect(program.rows.map((row) => row.error)).toEqual([
      'Built-in constant names cannot be redefined.',
      'Built-in constant names cannot be redefined.',
      undefined,
    ])
    expect(program.scope.pi).toBeUndefined()
    expect(program.scope.e).toBeUndefined()
    expect(program.plots[0]).toMatchObject({ kind: 'explicit' })
    if (program.plots[0]?.kind === 'explicit') expect(program.plots[0].fn(0)).toBeCloseTo(1 + Math.E)
  })
})

describe('compileRows expression diagnostics', () => {
  it('surfaces a located undefined-variable diagnostic on the row', () => {
    const program = compileRows(
      [{ id: 'bad', kind: 'expression', latex: '', expr: 'mystery*x', color: '#000000', visible: true }],
      DEFAULT_SETTINGS,
    )

    expect(program.rows[0]?.error).toMatch(/Variable “mystery” is undefined at character 1.*mystery=2/)
    expect(program.plots).toEqual([])
  })

  it('labels double equality as an unsupported operator in graph input', () => {
    const program = compileRows(
      [{ id: 'bad-op', kind: 'expression', latex: '', expr: 'x == 2', color: '#000000', visible: true }],
      DEFAULT_SETTINGS,
    )

    expect(program.rows[0]?.error).toMatch(/operator “==” is not supported at character 3.*single =/)
  })

  it('keeps user-defined function parameters available during validation', () => {
    const program = compileRows(
      [
        { id: 'fn', kind: 'expression', latex: '', expr: 'f(u)=u^2', color: '#000000', visible: true },
        { id: 'plot', kind: 'expression', latex: '', expr: 'y=f(x)', color: '#000000', visible: true },
      ],
      DEFAULT_SETTINGS,
    )

    expect(program.rows.map((row) => row.error)).toEqual([undefined, undefined])
    expect(program.plots[0]?.kind).toBe('explicit')
  })
})

describe('parametric curve controls', () => {
  it('compiles a parameterized curve with its configured interval and trace value', () => {
    const row: Row = {
      id: 'curve',
      kind: 'expression',
      latex: '',
      expr: '(2*cos(t), sin(t))',
      color: '#000000',
      visible: true,
      min: -4,
      max: 7,
      step: 0.05,
      parameter: 1.5,
    }
    const program = compileRows([row], DEFAULT_SETTINGS)

    expect(program.rows[0]).toMatchObject({ parametric: true })
    expect(program.plots[0]).toMatchObject({ kind: 'parametric', min: -4, max: 7, parameter: 1.5 })
    if (program.plots[0]?.kind === 'parametric') expect(program.plots[0].fn(0)).toEqual([2, 0])
  })

  it('marks hidden parametric expressions as controllable without drawing them', () => {
    const row: Row = {
      id: 'curve',
      kind: 'expression',
      latex: '',
      expr: '(t, t^2)',
      color: '#000000',
      visible: false,
    }

    const program = compileRows([row], DEFAULT_SETTINGS)

    expect(program.rows[0]?.parametric).toBe(true)
    expect(program.plots).toEqual([])
  })
})
