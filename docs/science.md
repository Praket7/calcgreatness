# Scientific lab

Choose the microscope on the black sidebar, or press **⌘ K** or **Ctrl K** and type a tool name. Each tool opens with a calculation. Change a field and press **Calculate** to refresh the result. **Reset example** restores the original inputs. This browser remembers edits separately for each tool when local storage is available.

Fields accept up to 140 characters. Use commas to separate lists, decimal numbers for numeric fields, and radians for angles. For example, type `1.5707963267948966` for π/2 in a numeric field. The lab accepts formulas in the fields labeled with variables, such as `x(t)`.

## Exact arithmetic

| Tool | Scope and example |
| --- | --- |
| Modular powers | Integer base and exponent, modulus at least 2. Negative exponents require an inverse. The default computes 7⁻¹ modulo 19 and returns 11. |
| Chinese remainder theorem | Up to 12 pairs. Shared factors work when the congruences agree on their common divisor. The default returns 23 modulo 105. |
| Integer partitions | Count unordered sums for 1 through 100. Select one of the first 100 available partitions to draw its Ferrers diagram. The count for 8 is 22. |
| Minimal polynomial | Over the rationals, for a + b√d with integer a and b and integer d from 0 to 1,000,000. A perfect square or a zero coefficient gives a linear polynomial. |
| Cyclotomic polynomials | Orders 1 through 100. The tool constructs the factors for the divisors of n and multiplies them back to check xⁿ − 1. |
| Generating functions | Up to 24 integer coefficients each for P and Q, starting with the constant. Q(0) must equal 1. Expand up to 100 terms. Try P = 0,1 and Q = `1,-1,-1` for Fibonacci numbers. |

Large integer fields accept up to 32 digits per integer. Computations use integer arithmetic. The partition counts stay within the exact integer range of JavaScript numbers.

## Special functions

![Bessel J of order two, with its value at four and a recurrence check](images/bessel.png)

The blue curve shows J₂ on [−12, 12]. The value above it is J₂(4). The recurrence residual compares neighboring orders at the same input.

| Tool | Range and method |
| --- | --- |
| Bessel J | Integer orders 0–12, x from −12 to 12. Simpson quadrature of the cosine integral. Near zeros, judge absolute error. |
| Elliptic integral | Incomplete F(φ given m), with φ from −π to π and m from −10 to 0.99. The parameter is m = k². The panel compares two quadrature meshes. |
| Gamma and log gamma | Real x from −10 to 170 except nonpositive integers. Uses reflection, recurrence and a Stirling expansion. The logarithm is log of the absolute value. |
| Legendre polynomials | Orders 0–16 on [−1, 1]. Newton iteration estimates the roots. Compare the squared norm with 2/(2n+1). |
| Hermite polynomials | Orders 0–16 on [−4, 4]. Both conventions are evaluated. The graph uses the physicists’ polynomial times exp(−x²/2). |
| Laguerre polynomials | Orders 0–16, α from 0 to 5, x from 0 to 20. The graph uses the square root of the weight xᵅ exp(−x). |
| Hypergeometric ₂F₁ | Real a and b from 0 to 2, c from 1 to 100 and z from −0.85 to 0.85. Sums the defining series. |
| Riemann zeta | Real s from 1.05 to 30. Sums 50,000 terms and estimates the remaining tail from two integral bounds. |
| Polylogarithm | Real s from 0 to 100 and z from −0.9 to 0.9. Sums the power series. |

The series for ₂F₁ and Liₛ stop when a geometric bound on the remaining terms falls below 10⁻¹³. The cap is 1,000 iterations. Series bounds exclude floating-point and display rounding. The orthogonality checks for Hermite and Laguerre use finite intervals, so their residuals include quadrature and truncation error.

## Fields, paths and flows

![Projected directions of the vector field minus y, x, z on a horizontal plane](images/field.png)

The default vector field rotates around the vertical axis. Its third component is z, so its divergence is 1 even on the slice z = 0.

| Tool | What the result means |
| --- | --- |
| Conformal maps | Maps a square grid of half-width 0.01–10. Undefined samples and magnitudes above 10,000 are omitted. A smooth-looking image cannot establish conformality or rule out a branch cut. |
| 3D vector field | A horizontal slice at the selected z, with grid radius 2–7. Arrows show projected directions, normalized in three dimensions. Divergence uses centered differences at (0, 0, z). |
| Line integrals | For a planar parametric path, compute ∫P dx + Q dy from segment midpoints. Compare 512 and 1,024 segments and the reversed path. The default unit circle gives approximately 2π. |
| Surface integrals | Parametrize a surface over a rectangle in u and v. The signed normal follows ∂r/∂u × ∂r/∂v. Reversing one interval flips flux and keeps area positive. The tool compares 16 × 16 and 32 × 32 meshes. |
| Adaptive ODE | Scalar dy/dt with an initial value. Runge–Kutta step doubling estimates local error. Absolute tolerance ranges from 10⁻¹⁰ to 0.1. The solver allows up to 3,000 step attempts and samples intermediate values by cubic Hermite interpolation. |

![Adaptive solution of y prime equals minus two y, decaying from one toward zero](images/ode.png)

For y′ = −2y with y(0) = 1, the exact answer at t = 3 is exp(−6). Try tightening the tolerance and compare the final value and step count. Local tolerance does not bound global error, especially for stiff problems.

[Back to the calculator](https://calcgreatness.vercel.app) · [Tool guide](tools.md)
