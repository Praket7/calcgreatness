import { useMemo, useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { compareScenarios, scenarioOutputs, scenarioParameters } from '../lib/scenarioComparison'
import { formatValue } from '../lib/math'
import type { SavedGraph } from '../lib/workspace'
import { Modal } from './Modal'

export function ScenarioCompare({ graphs, onClose }: { graphs: SavedGraph[]; onClose: () => void }) {
  const [selected, setSelected] = useState<string[]>([])
  const chosen = graphs.filter((graph) => selected.includes(graph.id))
  const commonParameters = useMemo(() => {
    if (!chosen.length) return []
    return scenarioParameters(chosen[0].workspace).filter((name) =>
      chosen.every((graph) => scenarioParameters(graph.workspace).includes(name)),
    )
  }, [chosen])
  const [parameter, setParameter] = useState('')
  const activeParameter = commonParameters.includes(parameter) ? parameter : (commonParameters[0] ?? '')
  const outputs = chosen.map((graph) => scenarioOutputs(graph.workspace, activeParameter))
  const [outputIds, setOutputIds] = useState<string[]>([])
  const activeOutputs = chosen.map((_, index) =>
    outputs[index]?.some((output) => output.id === outputIds[index])
      ? outputIds[index]
      : (outputs[index]?.[0]?.id ?? ''),
  )
  const [from, setFrom] = useState('-5'),
    [to, setTo] = useState('5'),
    [sampleCount, setSampleCount] = useState(9)
  const validRange =
    from.trim() !== '' &&
    to.trim() !== '' &&
    Number.isFinite(Number(from)) &&
    Number.isFinite(Number(to)) &&
    Number(from) !== Number(to)
  const result = useMemo(
    () =>
      activeParameter && validRange && activeOutputs.every(Boolean)
        ? compareScenarios(
            chosen.map((graph) => graph.workspace),
            activeParameter,
            activeOutputs,
            Number(from),
            Number(to),
            sampleCount,
          )
        : [],
    [chosen, activeParameter, activeOutputs.join('|'), from, to, sampleCount, validRange],
  )
  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : current.length < 4
          ? [...current, id]
          : current,
    )

  return (
    <Modal title="Compare saved graphs" onClose={onClose} extraWide>
      <div className="scenario-layout">
        <section className="scenario-pick" aria-labelledby="scenario-pick-title">
          <h3 id="scenario-pick-title">Choose 2–4 graphs</h3>
          <p>Compare a shared variable across saved calculator workspaces.</p>
          {graphs.length < 2 ? (
            <p className="scenario-empty">Save at least two graphs to compare them.</p>
          ) : (
            <div className="scenario-choices">
              {graphs.map((graph) => (
                <label className="scenario-choice" key={graph.id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(graph.id)}
                    disabled={!selected.includes(graph.id) && selected.length === 4}
                    onChange={() => toggle(graph.id)}
                  />
                  <span>{graph.workspace.title}</span>
                </label>
              ))}
            </div>
          )}
        </section>
        {chosen.length >= 2 && (
          <>
            {commonParameters.length && outputs.every((list) => list.length) ? (
              <>
                <div className="scenario-controls">
                  <label>
                    Variable to sweep
                    <select
                      aria-label="Variable to sweep"
                      value={activeParameter}
                      onChange={(event) => setParameter(event.target.value)}
                    >
                      {commonParameters.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {chosen.map((graph, index) => (
                    <label key={graph.id}>
                      Output · {graph.workspace.title}
                      <select
                        aria-label={`Output for ${graph.workspace.title}`}
                        value={activeOutputs[index]}
                        onChange={(event) =>
                          setOutputIds((current) => {
                            const next = [...activeOutputs]
                            next[index] = event.target.value
                            return next
                          })
                        }
                      >
                        {outputs[index].map((output) => (
                          <option key={output.id} value={output.id}>
                            {output.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <div className="scenario-range">
                    <label>
                      From
                      <input
                        aria-label="Sweep from"
                        type="number"
                        step="any"
                        value={from}
                        onChange={(event) => setFrom(event.target.value)}
                      />
                    </label>
                    <label>
                      To
                      <input
                        aria-label="Sweep to"
                        type="number"
                        step="any"
                        value={to}
                        onChange={(event) => setTo(event.target.value)}
                      />
                    </label>
                    <label>
                      Samples
                      <select
                        aria-label="Sweep samples"
                        value={sampleCount}
                        onChange={(event) => setSampleCount(Number(event.target.value))}
                      >
                        {[3, 5, 7, 9, 11, 15, 21].map((count) => (
                          <option key={count} value={count}>
                            {count}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
                {validRange && result.length ? (
                  <div className="scenario-table-wrap">
                    <table className="scenario-table">
                      <caption>
                        {sampleCount} values of {activeParameter}, from {formatValue(Number(from))} to{' '}
                        {formatValue(Number(to))}
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">{activeParameter}</th>
                          {chosen.map((graph) => (
                            <th scope="col" key={graph.id}>
                              {graph.workspace.title} ·{' '}
                              {
                                outputs[chosen.indexOf(graph)].find(
                                  (output) => output.id === activeOutputs[chosen.indexOf(graph)],
                                )?.name
                              }
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {result.map((sample) => (
                          <tr key={sample.parameter}>
                            <th scope="row">{formatValue(sample.parameter)}</th>
                            {chosen.map((graph, index) => (
                              <td key={graph.id}>{sample.values[index] ?? '—'}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="scenario-error" role="alert">
                    Choose different finite sweep endpoints to see the comparison.
                  </p>
                )}
              </>
            ) : commonParameters.length ? (
              <p className="scenario-empty">
                Add a calculated scalar output to each graph, such as <code>result=a^2</code>.
              </p>
            ) : (
              <p className="scenario-empty">
                These graphs need at least one shared numeric variable, such as <code>a=2</code>.
              </p>
            )}
          </>
        )}
        {chosen.length < 2 && graphs.length >= 2 && (
          <p className="scenario-hint">
            <ArrowLeftRight size={15} aria-hidden="true" /> Select at least two saved graphs to set up a
            sweep.
          </p>
        )}
      </div>
    </Modal>
  )
}
