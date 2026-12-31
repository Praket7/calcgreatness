import { createElement, useEffect, useRef, useState, type InputHTMLAttributes } from 'react'
import 'mathlive'
import { formatPastedMath } from '../lib/math'

/** Keep the text value used by each solver intact while displaying mathematical notation. */
export function FormattedInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [focused, setFocused] = useState(false)
  const preview = useRef<HTMLElement>(null)
  const value = typeof props.value === 'string' ? props.value : ''
  const latex = formatPastedMath(value)
  const useful = Boolean(latex && /[\^/()]|\b(pi|theta)\b/.test(value))

  useEffect(() => {
    if (preview.current) preview.current.textContent = latex || ''
  }, [latex, focused])

  return (
    <span
      className={
        'formatted-input' +
        (focused ? ' is-editing' : '') +
        (useful ? ' has-math' : '') +
        (useful && value.includes('/') ? ' has-fraction' : '')
      }
    >
      <input
        {...props}
        onFocus={(event) => {
          setFocused(true)
          props.onFocus?.(event)
        }}
        onBlur={(event) => {
          setFocused(false)
          props.onBlur?.(event)
        }}
      />
      {useful && (
        <span className="formatted-math" aria-hidden="true">
          {createElement('math-span', { ref: preview })}
        </span>
      )}
    </span>
  )
}

export function FormattedMath({ value }: { value: string }) {
  const preview = useRef<HTMLElement>(null)
  const latex = formatPastedMath(value)
  useEffect(() => {
    if (preview.current) preview.current.textContent = latex || ''
  }, [latex])
  return latex ? createElement('math-span', { ref: preview }) : <span>{value}</span>
}
