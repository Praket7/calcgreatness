import { useEffect, useRef } from 'react'
import { MathfieldElement } from 'mathlive'

export interface MathInputHandle {
  insert: (latex: string) => void
  focus: () => void
}
interface Props {
  latex: string
  label: string
  autoFocus?: boolean
  onChange: (latex: string, ascii: string) => void
  onEnter: () => void
  onFocus: (handle: MathInputHandle) => void
}
export function MathInput({ latex, label, autoFocus, onChange, onEnter, onFocus }: Props) {
  const host = useRef<HTMLDivElement>(null),
    field = useRef<MathfieldElement | null>(null)
  const callbacks = useRef({ onChange, onEnter, onFocus })
  callbacks.current = { onChange, onEnter, onFocus }
  const initial = useRef(latex)
  useEffect(() => {
    if (!host.current) return
    const el = new MathfieldElement()
    el.setAttribute('aria-label', label)
    el.mathVirtualKeyboardPolicy = 'manual'
    el.value = initial.current
    const handle = {
      insert: (s: string) => {
        el.focus()
        el.insert(s)
        callbacks.current.onChange(el.value, el.getValue('ascii-math'))
      },
      focus: () => el.focus(),
    }
    const input = () => callbacks.current.onChange(el.value, el.getValue('ascii-math'))
    const focus = () => callbacks.current.onFocus(handle)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        callbacks.current.onEnter()
      }
    }
    el.addEventListener('input', input)
    el.addEventListener('focus', focus)
    el.addEventListener('keydown', key)
    host.current.appendChild(el)
    field.current = el
    if (autoFocus) requestAnimationFrame(() => el.focus())
    return () => {
      el.removeEventListener('input', input)
      el.removeEventListener('focus', focus)
      el.removeEventListener('keydown', key)
      el.remove()
      field.current = null
    }
    // Each row owns one field for its lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (field.current && field.current.value !== latex) field.current.setValue(latex)
  }, [latex])
  return <div className="math-input" ref={host} />
}
