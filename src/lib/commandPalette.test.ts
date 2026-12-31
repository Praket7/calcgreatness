import { describe, expect, it } from 'vitest'
import { searchCommands } from './commandPalette'

describe('scientific command search', () => {
  it('matches labels, descriptions, and scientific keywords', () => {
    expect(searchCommands('partial differential', 'graph').map((command) => command.id)).toContain(
      'analysis:pde',
    )
    expect(searchCommands('monte carlo', 'graph')[0].id).toBe('workspace:experiment')
  })

  it('finds the precision lab by cancellation and error-propagation terms', () => {
    expect(searchCommands('cancellation', 'graph')[0].id).toBe('workspace:precision')
    expect(searchCommands('error propagation', 'graph').map((command) => command.id)).toContain(
      'workspace:precision',
    )
  })

  it('ranks commands for the current workspace first without hiding other actions', () => {
    const results = searchCommands('', 'graph')
    expect(results[0].id).toBe('workspace:graph')
    expect(results.some((command) => command.id === 'file:save')).toBe(true)
  })

  it('returns no unrelated results for a combined query', () => {
    expect(searchCommands('pde save', 'graph')).toEqual([])
  })
})
