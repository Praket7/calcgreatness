import { compileExpression, isConstantName, isFunctionName, numeric, type Evaluator } from './math'

export interface DerivativeTensorResult {
  values: number[]
  jacobian: number[][]
  hessians: number[][][]
  jacobianCheck: number
  hessianCheck: number
}

function validateNames(names: string[], label: string): void {
  if (!names.length || names.length > 8) throw new Error(`${label} count must be between 1 and 8.`)
  if (names.some((name) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(name)))
    throw new Error(
      `${label} names must start with a letter and contain only letters, numbers, or underscores.`,
    )
  if (new Set(names).size !== names.length) throw new Error(`${label} names must be unique.`)
  if (names.some((name) => isConstantName(name) || isFunctionName(name)))
    throw new Error(`${label} names cannot use a built-in constant or function name.`)
}

export function evaluateDerivativeTensor(
  expressions: string[],
  variables: string[],
  point: number[],
  step = 1e-3,
): DerivativeTensorResult {
  validateNames(variables, 'Variable')
  if (!expressions.length || expressions.length > 8) throw new Error('Output count must be between 1 and 8.')
  if (point.length !== variables.length)
    throw new Error(`Point dimension (${point.length}) must match variable count (${variables.length}).`)
  if (!point.every(Number.isFinite) || !Number.isFinite(step) || step < 1e-7 || step > 1)
    throw new Error('Enter finite point coordinates and a step from 0.0000001 to 1.')
  const evaluators: Evaluator[] = expressions.map((source, index) => {
    if (!source.trim()) throw new Error(`Output ${index + 1} needs an expression.`)
    return compileExpression(source, [], variables)
  })
  const at = (coordinates: number[]) => {
    const scope = Object.fromEntries(variables.map((name, index) => [name, coordinates[index]]))
    const values = evaluators.map((fn) => numeric(fn(scope)))
    if (!values.every(Number.isFinite))
      throw new Error('An output is undefined near this point. Choose another point or step.')
    return values
  }
  const shifted = (axis: number, amount: number) =>
    point.map((value, index) => value + (index === axis ? amount : 0))
  const jacobianAt = (h: number) =>
    expressions.map((_, output) =>
      variables.map((__, axis) => {
        const plus = at(shifted(axis, h))[output],
          minus = at(shifted(axis, -h))[output]
        return (plus - minus) / (2 * h)
      }),
    )
  const hessianAt = (h: number) =>
    expressions.map((_, output) =>
      variables.map((__, i) =>
        variables.map((___, j) => {
          if (i === j)
            return (at(shifted(i, h))[output] - 2 * at(point)[output] + at(shifted(i, -h))[output]) / (h * h)
          const pp = point.map((v, k) => v + (k === i || k === j ? h : 0))
          const pm = point.map((v, k) => v + (k === i ? h : k === j ? -h : 0))
          const mp = point.map((v, k) => v + (k === i ? -h : k === j ? h : 0))
          const mm = point.map((v, k) => v - (k === i || k === j ? h : 0))
          return (at(pp)[output] - at(pm)[output] - at(mp)[output] + at(mm)[output]) / (4 * h * h)
        }),
      ),
    )
  const values = at(point),
    jacobian = jacobianAt(step),
    hessians = hessianAt(step)
  const fineJacobian = jacobianAt(step / 2),
    fineHessians = hessianAt(step / 2)
  const maxDifference = (a: number[][][], b: number[][][]) =>
    Math.max(0, ...a.flat(2).map((value, index) => Math.abs(value - b.flat(2)[index])))
  return {
    values,
    jacobian,
    hessians,
    jacobianCheck: maxDifference([jacobian], [fineJacobian]),
    hessianCheck: maxDifference(hessians, fineHessians),
  }
}
