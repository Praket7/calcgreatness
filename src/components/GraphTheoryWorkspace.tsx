import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, GitBranch, Plus, Trash2 } from 'lucide-react'
import {
  minimumSpanningTree,
  shortestPath,
  type AlgorithmStep,
  type Network,
  type NetworkEdge,
} from '../lib/graphTheory'
import { GraphSpectrumView } from './GraphSpectrumView'

const starter: Network = {
  nodes: [
    { id: 'A', label: 'A', x: 95, y: 105 },
    { id: 'B', label: 'B', x: 285, y: 75 },
    { id: 'C', label: 'C', x: 190, y: 245 },
    { id: 'D', label: 'D', x: 445, y: 225 },
  ],
  edges: [
    { id: 'e1', from: 'A', to: 'B', weight: 4 },
    { id: 'e2', from: 'A', to: 'C', weight: 2 },
    { id: 'e3', from: 'B', to: 'C', weight: 1 },
    { id: 'e4', from: 'B', to: 'D', weight: 5 },
    { id: 'e5', from: 'C', to: 'D', weight: 8 },
  ],
}

type Run = {
  name: string
  steps: AlgorithmStep[]
  summary: string
  highlightedEdges: string[]
  highlightedNodes: string[]
}

export function GraphTheoryWorkspace() {
  const [network, setNetwork] = useState<Network>(starter)
  const [from, setFrom] = useState('A'),
    [to, setTo] = useState('D')
  const [edgeFrom, setEdgeFrom] = useState('A'),
    [edgeTo, setEdgeTo] = useState('B'),
    [weight, setWeight] = useState('1')
  const [nodeLabel, setNodeLabel] = useState('')
  const [view, setView] = useState<'algorithms' | 'spectrum'>('algorithms')
  const [run, setRun] = useState<Run | null>(null),
    [stepIndex, setStepIndex] = useState(0),
    [error, setError] = useState('')
  const currentStep = run?.steps[stepIndex]
  const activeEdges = new Set(currentStep?.activeEdges ?? run?.highlightedEdges ?? [])
  const activeNodes = new Set(currentStep?.activeNodes ?? run?.highlightedNodes ?? [])
  const options = useMemo(
    () =>
      network.nodes.map((node) => (
        <option key={node.id} value={node.id}>
          {node.label}
        </option>
      )),
    [network.nodes],
  )
  const updateNetwork = (next: Network) => {
    setNetwork(next)
    setRun(null)
    setStepIndex(0)
    setError('')
    if (!next.nodes.some((node) => node.id === from)) setFrom(next.nodes[0]?.id ?? '')
    if (!next.nodes.some((node) => node.id === to)) setTo(next.nodes[1]?.id ?? next.nodes[0]?.id ?? '')
    if (!next.nodes.some((node) => node.id === edgeFrom)) setEdgeFrom(next.nodes[0]?.id ?? '')
    if (!next.nodes.some((node) => node.id === edgeTo))
      setEdgeTo(next.nodes[1]?.id ?? next.nodes[0]?.id ?? '')
  }
  const addNode = () => {
    const label = nodeLabel.trim()
    if (!label || network.nodes.some((node) => node.label.toLowerCase() === label.toLowerCase())) {
      setError('Enter a unique node label.')
      return
    }
    const angle = network.nodes.length * 2.4
    const id = `n${Date.now()}`
    updateNetwork({
      ...network,
      nodes: [
        ...network.nodes,
        { id, label, x: 300 + Math.cos(angle) * 165, y: 190 + Math.sin(angle) * 125 },
      ],
    })
    setNodeLabel('')
  }
  const addEdge = () => {
    const numericWeight = Number(weight)
    if (!edgeFrom || !edgeTo || edgeFrom === edgeTo) {
      setError('Choose two different nodes.')
      return
    }
    if (!Number.isFinite(numericWeight) || numericWeight < 0) {
      setError('Weight must be a finite, non-negative number.')
      return
    }
    if (
      network.edges.some(
        (edge) =>
          (edge.from === edgeFrom && edge.to === edgeTo) || (edge.to === edgeFrom && edge.from === edgeTo),
      )
    ) {
      setError('That connection already exists.')
      return
    }
    updateNetwork({
      ...network,
      edges: [...network.edges, { id: `e${Date.now()}`, from: edgeFrom, to: edgeTo, weight: numericWeight }],
    })
  }
  const changeWeight = (edge: NetworkEdge, value: string) => {
    const numeric = Number(value)
    if (value === '' || !Number.isFinite(numeric) || numeric < 0) return
    updateNetwork({
      ...network,
      edges: network.edges.map((item) => (item.id === edge.id ? { ...item, weight: numeric } : item)),
    })
  }
  const runPath = () => {
    try {
      const result = shortestPath(network, from, to)
      setRun({
        name: 'Dijkstra',
        steps: result.steps,
        summary:
          result.distance === null
            ? 'No route found'
            : `${result.path.join(' → ')} · weight ${result.distance}`,
        highlightedEdges: result.steps.at(-1)?.activeEdges ?? [],
        highlightedNodes: result.path,
      })
      setStepIndex(0)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not find a shortest path.')
    }
  }
  const runTree = () => {
    const result = minimumSpanningTree(network)
    setRun({
      name: 'Kruskal',
      steps: result.steps,
      summary: `${result.edges.length} connections · total weight ${result.totalWeight}`,
      highlightedEdges: result.edges.map((edge) => edge.id),
      highlightedNodes: [],
    })
    setStepIndex(0)
    setError('')
  }
  const nodeAt = (id: string) => network.nodes.find((node) => node.id === id)!

  return (
    <section className="network-workspace" aria-label="Graph theory workspace">
      <aside className="network-panel">
        <div className="network-heading">
          <div>
            <span className="eyebrow">GRAPH THEORY</span>
            <h1>Network workspace</h1>
            <p>Edit a weighted network, then explore an algorithm.</p>
          </div>
          <GitBranch size={21} aria-hidden="true" />
        </div>
        <fieldset className="network-section">
          <legend>
            Nodes <span>{network.nodes.length}</span>
          </legend>
          <div className="network-add-row">
            <label className="sr-only" htmlFor="new-node-label">
              New node label
            </label>
            <input
              id="new-node-label"
              value={nodeLabel}
              onChange={(event) => setNodeLabel(event.target.value)}
              placeholder="Node label"
              onKeyDown={(event) => {
                if (event.key === 'Enter') addNode()
              }}
            />
            <button className="network-icon-button" onClick={addNode} aria-label="Add node" title="Add node">
              <Plus size={17} />
            </button>
          </div>
          <ul className="network-node-list">
            {network.nodes.map((node) => (
              <li key={node.id}>
                <span className="network-node-dot">{node.label.slice(0, 2)}</span>
                <span>{node.label}</span>
                <button
                  className="network-icon-button"
                  aria-label={`Remove node ${node.label}`}
                  title={`Remove node ${node.label}`}
                  onClick={() =>
                    updateNetwork({
                      nodes: network.nodes.filter((item) => item.id !== node.id),
                      edges: network.edges.filter((edge) => edge.from !== node.id && edge.to !== node.id),
                    })
                  }
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </fieldset>
        <fieldset className="network-section">
          <legend>
            Connections <span>{network.edges.length}</span>
          </legend>
          <div className="network-edge-form">
            <label>
              From
              <select value={edgeFrom} onChange={(event) => setEdgeFrom(event.target.value)}>
                {options}
              </select>
            </label>
            <label>
              To
              <select value={edgeTo} onChange={(event) => setEdgeTo(event.target.value)}>
                {options}
              </select>
            </label>
            <label>
              Weight
              <input
                aria-label="New connection weight"
                type="number"
                min="0"
                step="any"
                value={weight}
                onChange={(event) => setWeight(event.target.value)}
              />
            </label>
            <button className="network-add-edge" onClick={addEdge} disabled={network.nodes.length < 2}>
              Add connection
            </button>
          </div>
          <ul className="network-edge-list">
            {network.edges.map((edge) => (
              <li key={edge.id}>
                <span>
                  {nodeAt(edge.from)?.label} <span aria-hidden="true">↔</span> {nodeAt(edge.to)?.label}
                </span>
                <label>
                  <span className="sr-only">
                    Weight for {nodeAt(edge.from)?.label} to {nodeAt(edge.to)?.label}
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    defaultValue={edge.weight}
                    onBlur={(event) => {
                      const value = event.currentTarget.value
                      if (value === '' || !Number.isFinite(Number(value)) || Number(value) < 0)
                        event.currentTarget.value = String(edge.weight)
                      else changeWeight(edge, value)
                    }}
                  />
                </label>
                <button
                  className="network-icon-button"
                  aria-label={`Remove connection ${nodeAt(edge.from)?.label} to ${nodeAt(edge.to)?.label}`}
                  onClick={() =>
                    updateNetwork({ ...network, edges: network.edges.filter((item) => item.id !== edge.id) })
                  }
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </fieldset>
        <fieldset className="network-section network-algorithms">
          <legend>Explore</legend>
          <div className="network-path-form">
            <label>
              Start
              <select value={from} onChange={(event) => setFrom(event.target.value)}>
                {options}
              </select>
            </label>
            <label>
              Destination
              <select value={to} onChange={(event) => setTo(event.target.value)}>
                {options}
              </select>
            </label>
          </div>
          <button className="network-primary" onClick={runPath} disabled={network.nodes.length < 2}>
            Find shortest path
          </button>
          <button className="network-secondary" onClick={runTree} disabled={network.nodes.length < 2}>
            Build minimum spanning tree
          </button>
        </fieldset>
        {error && (
          <p className="network-error" role="alert">
            {error}
          </p>
        )}
      </aside>
      <div className="network-main">
        <div className="network-view-tabs" role="group" aria-label="Network analysis view">
          <button
            aria-pressed={view === 'algorithms'}
            className={view === 'algorithms' ? 'selected' : ''}
            onClick={() => setView('algorithms')}
          >
            Algorithms
          </button>
          <button
            aria-pressed={view === 'spectrum'}
            className={view === 'spectrum' ? 'selected' : ''}
            onClick={() => setView('spectrum')}
          >
            Spectral analysis
          </button>
        </div>
        {view === 'spectrum' ? (
          <GraphSpectrumView network={network} />
        ) : (
          <div className="network-content">
            <div className="network-canvas-wrap">
              <div className="network-canvas-heading">
                <div>
                  <h2>Weighted network</h2>
                  <span>Undirected connections · labels show weights</span>
                </div>
                <span className="network-count">
                  {network.nodes.length} nodes · {network.edges.length} connections
                </span>
              </div>
              <svg
                className="network-canvas"
                viewBox="0 0 600 380"
                role="img"
                aria-label={`Weighted graph with ${network.nodes.length} nodes and ${network.edges.length} connections`}
              >
                {network.edges.map((edge) => {
                  const a = nodeAt(edge.from),
                    b = nodeAt(edge.to)
                  if (!a || !b) return null
                  const mx = (a.x + b.x) / 2,
                    my = (a.y + b.y) / 2
                  return (
                    <g
                      key={edge.id}
                      className={activeEdges.has(edge.id) ? 'network-edge is-active' : 'network-edge'}
                    >
                      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                      <rect x={mx - 15} y={my - 11} width="30" height="22" rx="7" />
                      <text x={mx} y={my + 4} textAnchor="middle">
                        {edge.weight}
                      </text>
                    </g>
                  )
                })}
                {network.nodes.map((node) => (
                  <g
                    key={node.id}
                    className={activeNodes.has(node.id) ? 'network-vertex is-active' : 'network-vertex'}
                  >
                    <circle cx={node.x} cy={node.y} r="23" />
                    <text x={node.x} y={node.y + 5} textAnchor="middle">
                      {node.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
            <section className="network-steps" aria-live="polite" aria-label="Algorithm steps">
              {run ? (
                <>
                  <div className="network-step-heading">
                    <div>
                      <span className="eyebrow">{run.name} WALKTHROUGH</span>
                      <h2>{run.summary}</h2>
                    </div>
                    <span className="network-step-count">
                      Step {Math.min(stepIndex + 1, run.steps.length)} of {run.steps.length}
                    </span>
                  </div>
                  <div className="network-current-step">
                    <span className="network-step-number">{stepIndex + 1}</span>
                    <div>
                      <strong>{currentStep?.title}</strong>
                      <p>{currentStep?.detail}</p>
                    </div>
                  </div>
                  <div className="network-step-controls">
                    <button
                      className="network-icon-button"
                      aria-label="Previous step"
                      disabled={stepIndex === 0}
                      onClick={() => setStepIndex((value) => Math.max(0, value - 1))}
                    >
                      <ChevronLeft size={19} />
                    </button>
                    <input
                      aria-label="Algorithm step"
                      type="range"
                      min="0"
                      max={Math.max(0, run.steps.length - 1)}
                      value={stepIndex}
                      onChange={(event) => setStepIndex(Number(event.target.value))}
                    />
                    <button
                      className="network-icon-button"
                      aria-label="Next step"
                      disabled={stepIndex >= run.steps.length - 1}
                      onClick={() => setStepIndex((value) => Math.min(run.steps.length - 1, value + 1))}
                    >
                      <ChevronRight size={19} />
                    </button>
                  </div>
                </>
              ) : (
                <div className="network-empty-steps">
                  <span className="network-empty-mark">
                    <GitBranch size={20} />
                  </span>
                  <div>
                    <h2>Ready to explore</h2>
                    <p>Choose an algorithm to see how it works, one step at a time.</p>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </section>
  )
}
