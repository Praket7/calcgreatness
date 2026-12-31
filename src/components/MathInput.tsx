import { useEffect, useRef } from 'react'
import { MathfieldElement } from 'mathlive'
import { formatPastedMath } from '../lib/math'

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
    el.smartMode = false
    el.smartFence = true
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
      if (e.key === '\\' && !e.ctrlKey && !e.metaKey && !e.altKey && el.mode === 'math') {
        e.preventDefault()
        e.stopImmediatePropagation()
        el.insert('\\frac{#@}{#?}')
        callbacks.current.onChange(el.value, el.getValue('ascii-math'))
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        callbacks.current.onEnter()
      }
    }
    const paste = (event: ClipboardEvent) => {
      const text = event.clipboardData?.getData('text/plain')
      const latex = text && formatPastedMath(text)
      if (!latex) return
      event.preventDefault()
      event.stopImmediatePropagation()
      el.insert(latex, { format: 'latex', selectionMode: 'after' })
      input()
    }
    el.addEventListener('paste', paste, true)
    el.addEventListener('input', input)
    el.addEventListener('focus', focus)
    el.addEventListener('keydown', key, true)
    host.current.appendChild(el)
    el.inlineShortcuts = {
      ...el.inlineShortcuts,
      abs: '\\operatorname{abs}',
      log: '\\operatorname{log}',
      ln: '\\operatorname{ln}',
      floor: '\\operatorname{floor}',
      ceil: '\\operatorname{ceil}',
      round: '\\operatorname{round}',
      sign: '\\operatorname{sign}',
      asin: '\\arcsin',
      acos: '\\arccos',
      atan: '\\arctan',
      asinh: '\\operatorname{asinh}',
      acosh: '\\operatorname{acosh}',
      atanh: '\\operatorname{atanh}',
      log10: '\\operatorname{log10}',
      log2: '\\operatorname{log2}',
    }
    field.current = el
    if (autoFocus) requestAnimationFrame(() => el.focus())
    return () => {
      el.removeEventListener('paste', paste, true)
      el.removeEventListener('input', input)
      el.removeEventListener('focus', focus)
      el.removeEventListener('keydown', key, true)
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
