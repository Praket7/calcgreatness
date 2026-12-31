import { describe, expect, it } from 'vitest'
import { minimumSpanningTree, shortestPath, type Network } from './graphTheory'

const network: Network = {
  nodes: ['A', 'B', 'C', 'D'].map((id, i) => ({ id, label: id, x: i * 10, y: 0 })),
  edges: [
    { id: 'ab', from: 'A', to: 'B', weight: 2 },
    { id: 'ac', from: 'A', to: 'C', weight: 1 },
    { id: 'cb', from: 'C', to: 'B', weight: 1 },
    { id: 'bd', from: 'B', to: 'D', weight: 4 },
    { id: 'cd', from: 'C', to: 'D', weight: 5 },
  ],
}

describe('weighted graph algorithms', () => {
  it('finds a shortest route and records actionable steps', () => {
    const result = shortestPath(network, 'A', 'D')
    expect(result.path).toEqual(['A', 'C', 'D'])
    expect(result.distance).toBe(6)
    expect(result.steps.at(-1)?.title).toBe('Shortest path found')
  })

  it('reports unreachable destinations and rejects negative weights', () => {
    const disconnected = { nodes: network.nodes.slice(0, 2), edges: [] }
    expect(shortestPath(disconnected, 'A', 'B').distance).toBeNull()
    expect(() =>
      shortestPath({ ...network, edges: [{ ...network.edges[0], weight: -1 }] }, 'A', 'B'),
    ).toThrow(/non-negative/)
  })

  it('builds a minimum spanning tree without cycles', () => {
    const result = minimumSpanningTree(network)
    expect(result.edges.map((edge) => edge.id)).toEqual(['ac', 'cb', 'bd'])
    expect(result.totalWeight).toBe(6)
    expect(result.steps.some((step) => step.title.startsWith('Skip'))).toBe(true)
  })

  it('returns a forest for disconnected networks', () => {
    const result = minimumSpanningTree({ nodes: network.nodes, edges: [network.edges[0]] })
    expect(result.edges).toHaveLength(1)
    expect(result.steps.at(-1)?.title).toBe('Minimum spanning forest')
  })
})
