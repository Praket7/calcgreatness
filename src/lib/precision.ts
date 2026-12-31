import { all, create, type MathNode } from 'mathjs'

export interface PrecisionConfig {
  expression: string
  initialValue: string
  iterations: number
  digits: number
}

export interface PrecisionCheckpoint {
  iteration: number
  floating: string
  precise: string
  absoluteError: string
  relativeError: string
}

export interface PrecisionResult {
  expression: string
  iterations: number
  digits: number
  checkpoints: PrecisionCheckpoint[]
  floating: string
  precise: string
  absoluteError: string
  relativeError: string
}

const LIMITS = { expressionLength: 240, iterations: 10_000, digits: 100 } as const

function parseFinite(value: string, label: string): number {
  const result = Number(value)
  if (!value.trim() || !Number.isFinite(result)) throw new Error(`${label} must be a finite number.`)
  return result
}

export function validatePrecisionConfig(config: PrecisionConfig): void {
  if (!config.expression.trim()) throw new Error('Enter an expression to evaluate.')
  if (config.expression.length > LIMITS.expressionLength)
    throw new Error(`Keep the expression under ${LIMITS.expressionLength} characters.`)
  parseFinite(config.initialValue, 'Initial x')
  if (
    !Number.isInteger(config.iterations) ||
    config.iterations < 1 ||
    config.iterations > LIMITS.iterations
  ) {
    throw new Error(`Choose between 1 and ${LIMITS.iterations.toLocaleString()} iterations.`)
  }
  if (!Number.isInteger(config.digits) || config.digits < 16 || config.digits > LIMITS.digits) {
    throw new Error(`Choose between 16 and ${LIMITS.digits} decimal digits.`)
  }
}

function decimal(value: { toString(): string }): string {
  return value.toString()
}

export function comparePrecision(config: PrecisionConfig): PrecisionResult {
  validatePrecisionConfig(config)
  const binary = create(all, { number: 'number' })
  const preciseMath = create(all, { number: 'BigNumber', precision: config.digits })
  let binaryNode: MathNode, preciseNode: MathNode
  try {
    binaryNode = binary.parse(config.expression)
    preciseNode = preciseMath.parse(config.expression)
  } catch (reason) {
    throw new Error(
      reason instanceof Error
        ? `Could not parse expression: ${reason.message}`
        : 'Could not parse expression.',
    )
  }

  let floating = parseFinite(config.initialValue, 'Initial x')
  let precise = preciseMath.bignumber(config.initialValue)
  const checkpoints: PrecisionCheckpoint[] = []
  const captureAt = new Set([1, 2, 5, 10, 25, 50, 100, 250, 500, 1_000, config.iterations])
  const floor = preciseMath.bignumber(`1e-${config.digits - 2}`)
  for (let iteration = 1; iteration <= config.iterations; iteration++) {
    try {
      const binaryValue = binaryNode.evaluate({ x: floating })
      if (typeof binaryValue !== 'number' || !Number.isFinite(binaryValue))
        throw new Error('The expression did not produce a finite real Number.')
      floating = binaryValue
      const preciseValue = preciseNode.evaluate({ x: precise })
      if (!preciseMath.isBigNumber(preciseValue))
        throw new Error('The expression did not produce a real BigNumber.')
      precise = preciseValue as typeof precise
    } catch (reason) {
      throw new Error(
        reason instanceof Error
          ? `Evaluation failed at iteration ${iteration}: ${reason.message}`
          : `Evaluation failed at iteration ${iteration}.`,
      )
    }
    if (!Number.isFinite(floating) || !precise.isFinite())
      throw new Error(`The result became non-finite at iteration ${iteration}.`)
    if (captureAt.has(iteration)) {
      const absolute = preciseMath.abs(precise.minus(preciseMath.bignumber(String(floating))))
      const magnitude = preciseMath.abs(precise)
      const denominator = magnitude.greaterThan(floor) ? magnitude : floor
      checkpoints.push({
        iteration,
        floating: String(floating),
        precise: decimal(precise),
        absoluteError: decimal(absolute),
        relativeError: precise.isZero()
          ? 'undefined (reference is zero)'
          : decimal(absolute.dividedBy(denominator)),
      })
    }
  }
  const final = checkpoints.at(-1)!
  return {
    expression: config.expression,
    iterations: config.iterations,
    digits: config.digits,
    checkpoints,
    floating: final.floating,
    precise: final.precise,
    absoluteError: final.absoluteError,
    relativeError: final.relativeError,
  }
}
