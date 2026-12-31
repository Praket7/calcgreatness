import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
export function Modal({
  title,
  onClose,
  children,
  wide = false,
  extraWide = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  extraWide?: boolean
}) {
  const onDismiss = useRef(onClose)
  onDismiss.current = onClose
  const close = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    close.current?.focus()
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss.current()
      if (e.key === 'Tab' && panel.current) {
        const items = [
          ...panel.current.querySelectorAll<HTMLElement>(
            'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"]):not([role="tabpanel"])',
          ),
        ]
        const first = items[0],
          last = items[items.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last?.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first?.focus()
        }
      }
    }
    const containFocus = (e: FocusEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) close.current?.focus()
    }
    document.addEventListener('keydown', handler)
    document.addEventListener('focusin', containFocus)
    return () => {
      document.removeEventListener('keydown', handler)
      document.removeEventListener('focusin', containFocus)
      previous?.focus()
    }
  }, [])
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={`modal${wide ? ' wide' : ''}${extraWide ? ' extra-wide' : ''}`}
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-header">
          <h2>{title}</h2>
          <button ref={close} className="icon-button" aria-label="Close dialog" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
