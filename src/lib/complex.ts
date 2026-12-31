export type Complex = { re: number; im: number }
export type ComplexOperation = 'add' | 'subtract' | 'multiply' | 'divide'

export function complexResult(a: Complex, b: Complex, operation: ComplexOperation): Complex {
  if (operation === 'add') return { re: a.re + b.re, im: a.im + b.im }
  if (operation === 'subtract') return { re: a.re - b.re, im: a.im - b.im }
  if (operation === 'multiply') return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }
  if (b.re === 0 && b.im === 0) throw new Error('Cannot divide by zero.')
  if (Math.abs(b.re) >= Math.abs(b.im)) {
    const ratio = b.im / b.re
    const denominator = 1 + ratio * ratio
    return {
      re: (a.re / b.re + (a.im / b.re) * ratio) / denominator,
      im: (a.im / b.re - (a.re / b.re) * ratio) / denominator,
    }
  }
  const ratio = b.re / b.im
  const denominator = 1 + ratio * ratio
  return {
    re: ((a.re / b.im) * ratio + a.im / b.im) / denominator,
    im: ((a.im / b.im) * ratio - a.re / b.im) / denominator,
  }
}

export function complexMagnitude(value: Complex): number {
  return Math.hypot(value.re, value.im)
}

export function complexArgument(value: Complex): number {
  return Math.atan2(value.im, value.re)
}
