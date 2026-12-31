export type NetworkNode = { id: string; label: string; x: number; y: number }
export type NetworkEdge = { id: string; from: string; to: string; weight: number }
export type Network = { nodes: NetworkNode[]; edges: NetworkEdge[] }
export type AlgorithmStep = { title: string; detail: string; activeNodes: string[]; activeEdges: string[] }
export type PathResult = { distance: number | null; path: string[]; steps: AlgorithmStep[] }
export type TreeResult = { edges: NetworkEdge[]; totalWeight: number; steps: AlgorithmStep[] }

function validateEdges(network: Network, allowNegative: boolean) {
  const ids = new Set(network.nodes.map((node) => node.id))
  for (const edge of network.edges) {
    if (!ids.has(edge.from) || !ids.has(edge.to) || !Number.isFinite(edge.weight))
      throw new Error('Connections must join existing nodes and have finite weights.')
    if (!allowNegative && edge.weight < 0)
      throw new Error('Shortest paths need finite, non-negative weights.')
  }
}

export function shortestPath(network: Network, start: string, target: string): PathResult {
  const ids = new Set(network.nodes.map((node) => node.id))
  if (!ids.has(start) || !ids.has(target)) throw new Error('Choose two nodes in this network.')
  validateEdges(network, false)
  const distance = new Map([...ids].map((id) => [id, Infinity]))
  const previous = new Map<string, { node: string; edge: NetworkEdge }>()
  const visited = new Set<string>()
  const steps: AlgorithmStep[] = []
  distance.set(start, 0)
  while (visited.size < ids.size) {
    let current: string | undefined
    for (const id of ids)
      if (!visited.has(id) && (current === undefined || distance.get(id)! < distance.get(current)!))
        current = id
    if (current === undefined || distance.get(current) === Infinity) break
    visited.add(current)
    steps.push({
      title: `Visit ${network.nodes.find((node) => node.id === current)!.label}`,
      detail: `Current distance: ${distance.get(current)}.`,
      activeNodes: [current],
      activeEdges: [],
    })
    for (const edge of network.edges) {
      const next = edge.from === current ? edge.to : edge.to === current ? edge.from : null
      if (!next || visited.has(next)) continue
      const candidate = distance.get(current)! + edge.weight
      if (candidate < distance.get(next)!) {
        distance.set(next, candidate)
        previous.set(next, { node: current, edge })
        steps.push({
          title: `Relax ${network.nodes.find((node) => node.id === next)!.label}`,
          detail: `${distance.get(current)} + ${edge.weight} = ${candidate}.`,
          activeNodes: [current, next],
          activeEdges: [edge.id],
        })
      }
    }
  }
  if (distance.get(target) === Infinity)
    return {
      distance: null,
      path: [],
      steps: [
        ...steps,
        {
          title: 'No route found',
          detail: 'The target cannot be reached from the start node.',
          activeNodes: [start, target],
          activeEdges: [],
        },
      ],
    }
  const path = [target],
    pathEdges: string[] = []
  let cursor = target
  while (cursor !== start) {
    const prior = previous.get(cursor)!
    pathEdges.push(prior.edge.id)
    cursor = prior.node
    path.push(cursor)
  }
  path.reverse()
  steps.push({
    title: 'Shortest path found',
    detail: `Total weight: ${distance.get(target)}.`,
    activeNodes: path,
    activeEdges: pathEdges,
  })
  return { distance: distance.get(target)!, path, steps }
}

export function minimumSpanningTree(network: Network): TreeResult {
  validateEdges(network, true)
  const parent = new Map(network.nodes.map((node) => [node.id, node.id]))
  const find = (id: string): string => {
    const p = parent.get(id)
    if (p === undefined) return id
    if (p === id) return id
    const root = find(p)
    parent.set(id, root)
    return root
  }
  const edges = [...network.edges].sort((a, b) => a.weight - b.weight || a.id.localeCompare(b.id))
  const selected: NetworkEdge[] = [],
    steps: AlgorithmStep[] = []
  for (const edge of edges) {
    if (!parent.has(edge.from) || !parent.has(edge.to)) continue
    const a = find(edge.from),
      b = find(edge.to)
    if (a === b) {
      steps.push({
        title: `Skip ${edge.from}–${edge.to}`,
        detail: `Weight ${edge.weight} would create a cycle.`,
        activeNodes: [edge.from, edge.to],
        activeEdges: [edge.id],
      })
    } else {
      parent.set(a, b)
      selected.push(edge)
      steps.push({
        title: `Keep ${edge.from}–${edge.to}`,
        detail: `Weight ${edge.weight}; components stay connected without a cycle.`,
        activeNodes: [edge.from, edge.to],
        activeEdges: [edge.id],
      })
    }
  }
  const components = new Set(network.nodes.map((node) => find(node.id))).size
  steps.push({
    title: components > 1 ? 'Minimum spanning forest' : 'Minimum spanning tree',
    detail: `${selected.length} edges · total weight ${selected.reduce((sum, edge) => sum + edge.weight, 0)}${components > 1 ? ` · ${components} disconnected components` : ''}.`,
    activeNodes: [],
    activeEdges: selected.map((edge) => edge.id),
  })
  return { edges: selected, totalWeight: selected.reduce((sum, edge) => sum + edge.weight, 0), steps }
}
