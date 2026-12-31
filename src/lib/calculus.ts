import { compileExpression, numeric, type Evaluator } from './math'

export type Point2 = { x: number; y: number }
export type Vector2 = { x: number; y: number }
export interface CalculusResult {
  value: number
  gradient: Vector2
  direction: Vector2
  directionalDerivative: number
  check: number
  tangent: (x: number, y: number) => number
}

export function evaluateCalculus(
  source: string,
  point: Point2,
  direction: Vector2,
  step = 1e-4,
): CalculusResult {
  if (![point.x, point.y, direction.x, direction.y, step].every(Number.isFinite) || step <= 0)
    throw new Error('Use finite coordinates, direction components, and a positive step.')
  const length = Math.hypot(direction.x, direction.y)
  if (length === 0) throw new Error('Direction vector cannot be zero.')
  const fn: Evaluator = compileExpression(source, [], ['x', 'y'])
  const at = (x: number, y: number) => numeric(fn({ x, y }))
  const value = at(point.x, point.y)
  const h = Math.max(step, 1e-7)
  const dx = (at(point.x + h, point.y) - at(point.x - h, point.y)) / (2 * h)
  const dy = (at(point.x, point.y + h) - at(point.x, point.y - h)) / (2 * h)
  const unit = { x: direction.x / length, y: direction.y / length }
  const directionalDerivative = dx * unit.x + dy * unit.y
  const check =
    (at(point.x + h * unit.x, point.y + h * unit.y) - at(point.x - h * unit.x, point.y - h * unit.y)) /
    (2 * h)
  if (![value, dx, dy, directionalDerivative, check].every(Number.isFinite))
    throw new Error('The function is undefined near this point. Choose another point or expression.')
  return {
    value,
    gradient: { x: dx, y: dy },
    direction: unit,
    directionalDerivative,
    check,
    tangent: (x, y) => value + dx * (x - point.x) + dy * (y - point.y),
  }
}
