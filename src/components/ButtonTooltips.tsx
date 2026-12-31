import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const descriptions: Record<string, string> = {
  'Graph workspace': 'Return to the 2D graph',
  Notebook: 'Open the calculation notebook',
  Calculus: 'Explore derivatives, integrals and related tools',
  Geometry: 'Open the geometry workspace',
  '3D plot': 'Plot and rotate a 3D surface',
  'Math tools': 'Open the math tools',
  'Scientific lab': 'Explore scientific examples',
  'All tools': 'Search all calculator tools',
  'Saved graphs': 'Browse graphs saved in this browser',
  'Save graph': 'Save a named copy of this graph',
  'Open command palette, Control or Command K': 'Search tools and actions (Ctrl or ⌘ K)',
  'Import workspace file': 'Import a saved workspace file',
  'Export workspace file': 'Download the current workspace',
  'Share graph': 'Create a link to this graph',
  'Graph settings': 'Adjust axes, grid and graph settings',
  'Graph annotations': 'Add points and measurements to the graph',
  'Export graph': 'Download an image of the graph',
  'Zoom in': 'Zoom in on the graph',
  'Zoom out': 'Zoom out of the graph',
  'Default view': 'Reset the graph view',
  'Add item': 'Add an expression, table, note or folder',
  Undo: 'Undo the last graph edit',
  Redo: 'Redo the last graph edit',
  'Collapse expressions': 'Hide the expression panel',
  'Show expressions': 'Show the expression panel',
  'Toggle math keyboard': 'Show or hide the math keyboard',
  'Hide expression': 'Hide this expression on the graph',
  'Show expression': 'Show this expression on the graph',
  'Hide table': 'Hide this table on the graph',
  'Show table': 'Show this table on the graph',
  'Close dialog': 'Close this dialog',
  'Close command palette': 'Close tool search',
}

const selector = 'button, [role="button"], input[type="button"], input[type="submit"]'
const id = 'calculator-button-tooltip'

/** One tooltip layer covers buttons in the graph, dialogs and lazy-loaded workspaces. */
export function ButtonTooltips() {
  const [tip, setTip] = useState<{ target: HTMLElement; text: string } | null>(null)
  const [position, setPosition] = useState({ left: 0, top: 0 })
  const bubble = useRef<HTMLDivElement>(null)
  const active = useRef<HTMLElement | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let originalTitle: string | null = null
    let previousDescription: string | null = null

    function hide() {
      clearTimeout(timer)
      const target = active.current
      if (target) {
        if (originalTitle !== null && !target.hasAttribute('title'))
          target.setAttribute('title', originalTitle)
        if (previousDescription === null) target.removeAttribute('aria-describedby')
        else target.setAttribute('aria-describedby', previousDescription)
      }
      active.current = null
      originalTitle = null
      previousDescription = null
      setTip(null)
    }

    function buttonFor(node: EventTarget | null): HTMLElement | null {
      return node instanceof Element ? node.closest<HTMLElement>(selector) : null
    }

    function show(target: HTMLElement, delay: number) {
      if (target === active.current) return
      hide()
      const title = target.getAttribute('title')
      const label = target.getAttribute('aria-label') || target.innerText?.trim().replace(/\s+/g, ' ')
      const key = label || title || ''
      const text = target.dataset.tooltip || descriptions[key] || title || key
      if (!text || text.length > 160) return
      active.current = target
      originalTitle = title
      previousDescription = target.getAttribute('aria-describedby')
      if (title !== null) target.removeAttribute('title')
      timer = setTimeout(() => {
        if (!target.isConnected) {
          hide()
          return
        }
        target.setAttribute('aria-describedby', [previousDescription, id].filter(Boolean).join(' '))
        setTip({ target, text })
      }, delay)
    }

    const over = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      const target = buttonFor(event.target)
      if (target) show(target, 450)
      else if (active.current && !active.current.contains(event.target as Node)) hide()
    }
    const out = (event: PointerEvent) => {
      if (active.current && !active.current.contains(event.relatedTarget as Node | null)) hide()
    }
    const focus = (event: FocusEvent) => {
      const target = buttonFor(event.target)
      if (target?.matches(':focus-visible')) show(target, 150)
    }
    const blur = (event: FocusEvent) => {
      if (active.current && active.current.contains(event.target as Node)) hide()
    }
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide()
    }
    document.addEventListener('pointerover', over, true)
    document.addEventListener('pointerout', out, true)
    document.addEventListener('pointerdown', hide, true)
    document.addEventListener('focusin', focus, true)
    document.addEventListener('focusout', blur, true)
    document.addEventListener('keydown', key, true)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      clearTimeout(timer)
      hide()
      document.removeEventListener('pointerover', over, true)
      document.removeEventListener('pointerout', out, true)
      document.removeEventListener('pointerdown', hide, true)
      document.removeEventListener('focusin', focus, true)
      document.removeEventListener('focusout', blur, true)
      document.removeEventListener('keydown', key, true)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [])

  useLayoutEffect(() => {
    if (!tip || !bubble.current) return
    const anchor = tip.target.getBoundingClientRect()
    const box = bubble.current.getBoundingClientRect()
    const left = Math.max(
      8,
      Math.min(window.innerWidth - box.width - 8, anchor.left + (anchor.width - box.width) / 2),
    )
    const below = anchor.bottom + 8
    const top =
      below + box.height <= window.innerHeight - 8 ? below : Math.max(8, anchor.top - box.height - 8)
    setPosition({ left, top })
  }, [tip])

  if (!tip) return null
  return createPortal(
    <div ref={bubble} id={id} role="tooltip" className="button-tooltip" style={position}>
      {tip.text}
    </div>,
    document.body,
  )
}
