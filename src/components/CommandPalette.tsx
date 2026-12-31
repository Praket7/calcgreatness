import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUp, CornerDownLeft, Search, X } from 'lucide-react'
import { searchCommands, type ScientificCommand } from '../lib/commandPalette'

export function CommandPalette({
  context,
  onRun,
  onClose,
}: {
  context: string
  onRun: (command: ScientificCommand) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const results = useMemo(() => searchCommands(query, context), [query, context])
  useEffect(() => {
    const origin = document.activeElement as HTMLElement | null
    input.current?.focus()
    return () => {
      if (panel.current?.contains(document.activeElement) || document.activeElement === document.body)
        origin?.focus()
    }
  }, [])
  useEffect(() => {
    panel.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected, query])
  const run = (index = selected) => {
    const command = results[index]
    if (command) onRun(command)
  }
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    }
    if (event.key === 'ArrowDown' && results.length) {
      event.preventDefault()
      setSelected((index) => (index + 1) % results.length)
    }
    if (event.key === 'ArrowUp' && results.length) {
      event.preventDefault()
      setSelected((index) => (index - 1 + results.length) % results.length)
    }
    if (event.key === 'Enter' && event.target === input.current) {
      event.preventDefault()
      run()
    }
    if (event.key === 'Tab' && panel.current) {
      const items = [
        ...panel.current.querySelectorAll<HTMLElement>(
          'input, button:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      ]
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault()
        items.at(-1)?.focus()
      } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault()
        items[0]?.focus()
      }
    }
  }
  const contextual = query.trim()
    ? []
    : results.filter((command) => command.contexts?.includes(context)).slice(0, 4)
  const contextualIds = new Set(contextual.map((command) => command.id))
  return (
    <div
      className="command-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="command-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="command-title"
        ref={panel}
        onKeyDown={handleKeyDown}
      >
        <h2 id="command-title" className="sr-only">
          Command palette
        </h2>
        <label className="command-search">
          <Search size={19} aria-hidden="true" />
          <span className="sr-only">Search commands</span>
          <input
            ref={input}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-results"
            aria-autocomplete="list"
            aria-activedescendant={results[selected] ? `command-${results[selected].id}` : undefined}
            placeholder="Search scientific tools and actions…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setSelected(0)
            }}
          />
          <kbd>ESC</kbd>
          <button
            type="button"
            className="command-close"
            aria-label="Close command palette"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </label>
        <div id="command-results" className="command-results" role="listbox" aria-label="Available commands">
          {contextual.length > 0 && (
            <section className="command-section" role="group" aria-label="For this workspace">
              <h3>For this workspace</h3>
              {contextual.map((command) => (
                <CommandRow
                  key={command.id}
                  command={command}
                  index={results.indexOf(command)}
                  selected={selected}
                  onSelect={setSelected}
                  onRun={run}
                />
              ))}
            </section>
          )}
          <section
            className="command-section"
            role="group"
            aria-label={query.trim() ? 'Search results' : 'All commands'}
          >
            <h3>
              {query.trim() ? `${results.length} result${results.length === 1 ? '' : 's'}` : 'All commands'}
            </h3>
            {results
              .filter((command) => !contextualIds.has(command.id))
              .map((command) => (
                <CommandRow
                  key={command.id}
                  command={command}
                  index={results.indexOf(command)}
                  selected={selected}
                  onSelect={setSelected}
                  onRun={run}
                />
              ))}
          </section>
          {results.length === 0 && (
            <p className="command-empty">No commands found. Try a tool name, topic, or action.</p>
          )}
        </div>
        <footer className="command-footer">
          <span>
            <kbd>
              <ArrowUp size={11} />
            </kbd>{' '}
            <kbd>↓</kbd> move
          </span>
          <span>
            <kbd>
              <CornerDownLeft size={11} />
            </kbd>{' '}
            run
          </span>
          <span>
            <kbd>⌘</kbd>/<kbd>Ctrl</kbd> <kbd>K</kbd> open
          </span>
        </footer>
      </div>
    </div>
  )
}

function CommandRow({
  command,
  index,
  selected,
  onSelect,
  onRun,
}: {
  command: ScientificCommand
  index: number
  selected: number
  onSelect: (index: number) => void
  onRun: (index: number) => void
}) {
  const active = selected === index
  return (
    <div
      role="option"
      aria-selected={active}
      id={`command-${command.id}`}
      className={`command-row${active ? ' active' : ''}`}
      onMouseMove={() => onSelect(index)}
      onClick={() => onRun(index)}
    >
      <span className="command-copy">
        <strong>{command.label}</strong>
        <small>{command.description}</small>
      </span>
      {command.shortcut && <kbd>{command.shortcut}</kbd>}
    </div>
  )
}
