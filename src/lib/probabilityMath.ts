/** Upper tail probability for a standard normal variable. */
export function normalUpperTail(z: number): number {
  if (z < 0) return 1 - normalUpperTail(-z)
  if (z === Infinity) return 0
  if (!Number.isFinite(z)) return Number.NaN

  if (z >= 6) {
    const inverseSquare = 1 / (z * z)
    let sum = 1,
      term = 1,
      previousMagnitude = Infinity
    for (let k = 1; k <= 100; k++) {
      term *= -(2 * k - 1) * inverseSquare
      const magnitude = Math.abs(term)
      if (magnitude >= previousMagnitude) break
      sum += term
      previousMagnitude = magnitude
    }
    return (Math.exp(-0.5 * z * z) / (Math.sqrt(2 * Math.PI) * z)) * sum
  }

  // Abramowitz-Stegun 7.1.26, evaluated as the tail directly so 1 - erf
  // does not erase small but representable probabilities.
  const x = z / Math.SQRT2
  const t = 1 / (1 + 0.3275911 * x)
  const polynomial =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t
  return 0.5 * polynomial * Math.exp(-x * x)
}

export function normalCdf(z: number): number {
  if (z < 0) return normalUpperTail(-z)
  if (z === Infinity) return 1
  if (!Number.isFinite(z)) return Number.NaN
  return 1 - normalUpperTail(z)
}

export function standardNormalIntervalProbability(lower: number, upper: number): number {
  if (lower > upper) return Number.NaN
  if (lower >= 0) return normalUpperTail(lower) - normalUpperTail(upper)
  if (upper <= 0) return normalUpperTail(-upper) - normalUpperTail(-lower)
  return normalCdf(upper) - normalCdf(lower)
}
