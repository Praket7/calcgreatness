export interface Rational {
  numerator: bigint
  denominator: bigint
}

export type RationalOperation = 'add' | 'subtract' | 'multiply' | 'divide'

export interface Convergent {
  index: number
  numerator: bigint
  denominator: bigint
}

export interface ContinuedFraction {
  coefficients: bigint[]
  convergents: Convergent[]
  truncated: boolean
}

const MAX_INPUT_LENGTH = 512
const MAX_DIGITS = 256
const MAX_TERMS = 64

function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a
  b = b < 0n ? -b : b
  while (b !== 0n) [a, b] = [b, a % b]
  return a
}

export function rational(numerator: bigint, denominator: bigint = 1n): Rational {
  if (denominator === 0n) throw new Error('Denominator cannot be zero.')
  if (denominator < 0n) {
    numerator = -numerator
    denominator = -denominator
  }
  if (numerator === 0n) return { numerator: 0n, denominator: 1n }
  const divisor = gcd(numerator, denominator)
  return { numerator: numerator / divisor, denominator: denominator / divisor }
}

export function parseRational(input: string): Rational {
  const value = input.trim()
  if (!value) throw new Error('Enter an integer, decimal, or fraction.')
  if (value.length > MAX_INPUT_LENGTH)
    throw new Error(`Keep each value under ${MAX_INPUT_LENGTH} characters.`)
  const fraction = /^([+-]?\d+)\s*\/\s*([+-]?\d+)$/.exec(value)
  if (fraction) {
    if (
      fraction[1].replace(/^[+-]/, '').length > MAX_DIGITS ||
      fraction[2].replace(/^[+-]/, '').length > MAX_DIGITS
    )
      throw new Error(`Use at most ${MAX_DIGITS} digits in each integer.`)
    return rational(BigInt(fraction[1]), BigInt(fraction[2]))
  }
  const decimal = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(value)
  if (!decimal || (!decimal[2] && !decimal[3]) || (value.includes('.') && !decimal[3] && !decimal[2])) {
    throw new Error('Use an integer, decimal, or fraction such as -7/12 or 2.125.')
  }
  const whole = decimal[2] || '0'
  const places = decimal[3] || ''
  const exponent = Number(decimal[4] || 0) - places.length
  if (whole.length + places.length > MAX_DIGITS)
    throw new Error(`Use at most ${MAX_DIGITS} digits in each value.`)
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > MAX_DIGITS)
    throw new Error(`Use a decimal exponent between −${MAX_DIGITS} and ${MAX_DIGITS}.`)
  const digits = BigInt(whole + places || '0') * (decimal[1] === '-' ? -1n : 1n)
  return exponent >= 0
    ? rational(digits * 10n ** BigInt(exponent))
    : rational(digits, 10n ** BigInt(-exponent))
}

export function operateRationals(left: Rational, right: Rational, operation: RationalOperation): Rational {
  switch (operation) {
    case 'add':
      return rational(
        left.numerator * right.denominator + right.numerator * left.denominator,
        left.denominator * right.denominator,
      )
    case 'subtract':
      return rational(
        left.numerator * right.denominator - right.numerator * left.denominator,
        left.denominator * right.denominator,
      )
    case 'multiply':
      return rational(left.numerator * right.numerator, left.denominator * right.denominator)
    case 'divide':
      if (right.numerator === 0n) throw new Error('Cannot divide by zero.')
      return rational(left.numerator * right.denominator, left.denominator * right.numerator)
  }
}

export function formatRational(value: Rational): string {
  return value.denominator === 1n ? value.numerator.toString() : `${value.numerator}/${value.denominator}`
}

export function continuedFraction(value: Rational): ContinuedFraction {
  let numerator = value.numerator
  let denominator = value.denominator
  const coefficients: bigint[] = []
  while (denominator !== 0n && coefficients.length < MAX_TERMS) {
    let quotient = numerator / denominator
    let remainder = numerator % denominator
    if (remainder < 0n) {
      quotient -= 1n
      remainder += denominator
    }
    coefficients.push(quotient)
    numerator = denominator
    denominator = remainder
  }
  let previousP = 1n,
    beforePreviousP = 0n
  let previousQ = 0n,
    beforePreviousQ = 1n
  const convergents = coefficients.map((coefficient, index) => {
    const nextP = coefficient * previousP + beforePreviousP
    const nextQ = coefficient * previousQ + beforePreviousQ
    beforePreviousP = previousP
    previousP = nextP
    beforePreviousQ = previousQ
    previousQ = nextQ
    return { index: index + 1, numerator: nextP, denominator: nextQ }
  })
  return { coefficients, convergents, truncated: denominator !== 0n }
}

function bitLength(value: bigint): number {
  return value.toString(2).length
}

function roundedQuotient(numerator: bigint, denominator: bigint): bigint {
  const quotient = numerator / denominator
  const remainder = numerator % denominator
  const doubledRemainder = remainder * 2n
  return doubledRemainder > denominator || (doubledRemainder === denominator && quotient % 2n === 1n)
    ? quotient + 1n
    : quotient
}

/** Correctly rounds an exact rational to IEEE 754 binary64 (ties to even). */
export function toFloatingPoint(value: Rational): { value: number; exactRoundTrip: boolean } {
  if (value.numerator === 0n) return { value: 0, exactRoundTrip: true }
  const negative = value.numerator < 0n
  const numerator = negative ? -value.numerator : value.numerator
  const denominator = value.denominator
  let exponent = bitLength(numerator) - bitLength(denominator)
  if (exponent >= 0) {
    if (numerator < denominator << BigInt(exponent)) exponent--
  } else if (numerator << BigInt(-exponent) < denominator) exponent--
  if (exponent > 1023) return { value: negative ? -Infinity : Infinity, exactRoundTrip: false }

  let significand: bigint
  let scale: number
  if (exponent < -1022) {
    scale = -1074
    significand = roundedQuotient(numerator << 1074n, denominator)
  } else {
    scale = exponent - 52
    const scaledNumerator = scale < 0 ? numerator << BigInt(-scale) : numerator
    const scaledDenominator = scale > 0 ? denominator << BigInt(scale) : denominator
    significand = roundedQuotient(scaledNumerator, scaledDenominator)
    if (significand === 1n << 53n) {
      significand >>= 1n
      exponent++
      scale++
    }
  }

  if (significand === 0n) return { value: negative ? -0 : 0, exactRoundTrip: false }
  if (exponent > 1023) return { value: negative ? -Infinity : Infinity, exactRoundTrip: false }
  const magnitude = Number(significand) * 2 ** scale
  const converted = negative ? -magnitude : magnitude
  const represented =
    scale < 0
      ? rational(negative ? -significand : significand, 1n << BigInt(-scale))
      : rational((negative ? -significand : significand) << BigInt(scale))
  return {
    value: converted,
    exactRoundTrip: represented.numerator * value.denominator === value.numerator * represented.denominator,
  }
}
