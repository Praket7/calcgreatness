export interface TransportationProblem {
  costs: number[][]
  supply: number[]
  demand: number[]
  balance: 'auto' | 'require'
}

export interface TransportationResult {
  shipments: number[][]
  totalCost: number
  balancedSupply: number[]
  balancedDemand: number[]
  added: { type: 'source' | 'destination'; amount: number } | null
  rowPotentials: number[]
  columnPotentials: number[]
  reducedCosts: number[][]
  optimal: boolean
  augmentations: number
}

type Edge = { to: number; reverse: number; capacity: number; cost: number }

/** Minimum-cost transportation by successive shortest augmenting paths.
 * Supplies are divisible; routes have no upper capacity. Costs may be negative.
 */
export function solveTransportation(problem: TransportationProblem): TransportationResult {
  const { supply, demand } = problem
  let costs = problem.costs.map((row) => row.slice())
  if (
    !Array.isArray(supply) ||
    !Array.isArray(demand) ||
    !supply.length ||
    !demand.length ||
    supply.length > 30 ||
    demand.length > 30
  )
    throw new Error('Use between 1 and 30 sources and destinations.')
  if (
    costs.length !== supply.length ||
    costs.some((row) => !Array.isArray(row) || row.length !== demand.length)
  )
    throw new Error('Enter one cost for every source and destination.')
  const finiteNonnegative = (n: number) => Number.isFinite(n) && n >= 0
  if (![...supply, ...demand].every(finiteNonnegative))
    throw new Error('Supply and demand must be finite, non-negative numbers.')
  if (!costs.flat().every(Number.isFinite)) throw new Error('Every route cost must be a finite number.')
  if (!['auto', 'require'].includes(problem.balance))
    throw new Error('Choose automatic balancing or require equal totals.')
  let rows = supply.slice(),
    columns = demand.slice()
  const totalSupply = rows.reduce((a, b) => a + b, 0),
    totalDemand = columns.reduce((a, b) => a + b, 0)
  if (!Number.isFinite(totalSupply) || !Number.isFinite(totalDemand))
    throw new Error('Total supply and demand must remain finite.')
  let added: TransportationResult['added'] = null
  const flowTolerance = 64 * Number.EPSILON * Math.max(Number.MIN_VALUE, totalSupply, totalDemand)
  if (Math.abs(totalSupply - totalDemand) > flowTolerance) {
    if (problem.balance === 'require')
      throw new Error(`Problem is unbalanced: supply totals ${totalSupply}, demand totals ${totalDemand}.`)
    if (totalSupply > totalDemand) {
      added = { type: 'destination', amount: totalSupply - totalDemand }
      columns.push(added.amount)
      costs = costs.map((row) => [...row, 0])
    } else {
      added = { type: 'source', amount: totalDemand - totalSupply }
      rows.push(added.amount)
      costs = [...costs, Array(columns.length).fill(0)]
    }
  }
  const m = rows.length,
    n = columns.length,
    source = m + n,
    sink = source + 1,
    graph: Edge[][] = Array.from({ length: sink + 1 }, () => [])
  const addEdge = (from: number, to: number, capacity: number, cost: number) => {
    const forward: Edge = { to, reverse: graph[to].length, capacity, cost }
    const reverse: Edge = { to: from, reverse: graph[from].length, capacity: 0, cost: -cost }
    graph[from].push(forward)
    graph[to].push(reverse)
    return forward
  }
  rows.forEach((amount, i) => addEdge(source, i, amount, 0))
  const routeEdges = rows.map((_, i) =>
    columns.map((__, j) => addEdge(i, m + j, Number.MAX_VALUE, costs[i][j])),
  )
  columns.forEach((amount, j) => addEdge(m + j, sink, amount, 0))
  const target = rows.reduce((a, b) => a + b, 0)
  const tolerance = 64 * Number.EPSILON * Math.max(Number.MIN_VALUE, target)
  let sent = 0,
    augmentations = 0
  while (sent < target - tolerance) {
    const distance = Array(graph.length).fill(Infinity),
      parentNode = Array(graph.length).fill(-1),
      parentEdge = Array(graph.length).fill(-1)
    distance[source] = 0
    for (let pass = 0; pass < graph.length - 1; pass++) {
      let changed = false
      for (let u = 0; u < graph.length; u++)
        if (Number.isFinite(distance[u])) {
          graph[u].forEach((edge, index) => {
            const candidate = distance[u] + edge.cost
            if (
              edge.capacity > tolerance &&
              (!Number.isFinite(distance[edge.to]) ||
                candidate <
                  distance[edge.to] -
                    Number.EPSILON * 8 * Math.max(1, Math.abs(candidate), Math.abs(distance[edge.to])))
            ) {
              distance[edge.to] = candidate
              parentNode[edge.to] = u
              parentEdge[edge.to] = index
              changed = true
            }
          })
        }
      if (!changed) break
    }
    if (!Number.isFinite(distance[sink]))
      throw new Error('No feasible shipping plan satisfies all supply and demand.')
    let amount = target - sent
    for (let v = sink; v !== source; v = parentNode[v]) {
      if (parentNode[v] < 0) throw new Error('Could not reconstruct a feasible shipping route.')
      amount = Math.min(amount, graph[parentNode[v]][parentEdge[v]].capacity)
    }
    if (!(amount > tolerance)) throw new Error('Numerical precision prevented a positive shipment.')
    for (let v = sink; v !== source; v = parentNode[v]) {
      const edge = graph[parentNode[v]][parentEdge[v]]
      edge.capacity -= amount
      graph[v][edge.reverse].capacity += amount
    }
    sent += amount
    augmentations++
  }
  const shipments = routeEdges.map((row) => row.map((edge) => graph[edge.to][edge.reverse].capacity))
  const totalCostResult = shipments.reduce(
    (sum, row, i) => sum + row.reduce((line, quantity, j) => line + quantity * costs[i][j], 0),
    0,
  )
  // Shortest-path labels from an implicit zero-cost super-source certify all residual reduced costs.
  const potential = Array(graph.length).fill(0)
  for (let pass = 0; pass < graph.length - 1; pass++) {
    let changed = false
    for (let u = 0; u < graph.length; u++)
      graph[u].forEach((edge) => {
        if (
          edge.capacity > tolerance &&
          potential[edge.to] >
            potential[u] +
              edge.cost +
              Number.EPSILON *
                8 *
                Math.max(1, Math.abs(potential[u] + edge.cost), Math.abs(potential[edge.to]))
        ) {
          potential[edge.to] = potential[u] + edge.cost
          changed = true
        }
      })
    if (!changed) break
  }
  const reducedCosts = costs.map((row, i) => row.map((cost, j) => cost + potential[i] - potential[m + j]))
  const optimal = reducedCosts.every((row, i) =>
    row.every(
      (reduced, j) => shipments[i][j] > tolerance || reduced >= -1e-7 * Math.max(1, Math.abs(costs[i][j])),
    ),
  )
  return {
    shipments,
    totalCost: totalCostResult,
    balancedSupply: rows,
    balancedDemand: columns,
    added,
    rowPotentials: potential.slice(0, m),
    columnPotentials: potential.slice(m, m + n),
    reducedCosts,
    optimal,
    augmentations,
  }
}
