import { useEffect, useRef, type RefObject } from 'react'

/** Handle wheel and trackpad gestures only while the pointer is over a plot. */
export function usePlotWheel<T extends Element>(
  target: RefObject<T | null>,
  onZoom: (factor: number, event: WheelEvent) => void,
  enabled = true,
) {
  const callback = useRef(onZoom)
  callback.current = onZoom
  useEffect(() => {
    const element = target.current
    if (!element || !enabled) return
    const handleWheel = (event: Event) => {
      const wheel = event as WheelEvent
      wheel.preventDefault()
      const units = wheel.deltaMode === 1 ? 16 : wheel.deltaMode === 2 ? 400 : 1
      const delta = Math.max(-100, Math.min(100, wheel.deltaY * units))
      callback.current(Math.exp(-delta * 0.002), wheel)
    }
    element.addEventListener('wheel', handleWheel, { passive: false })
    return () => element.removeEventListener('wheel', handleWheel)
  }, [target, enabled])
}
