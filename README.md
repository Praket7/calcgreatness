# CalcGreatness

[Open CalcGreatness](https://calcgreatness.vercel.app) · [Tool guide](docs/tools.md) · [Scientific lab](docs/science.md)

CalcGreatness is a browser-based graphing calculator and scientific workspace. Enter an equation in the expression panel and the graph updates as you type. You can adjust a parameter with a slider, inspect a point on a curve or keep related calculations in a notebook. The calculator runs without an account.

![A blue sine curve and an orange parabola beside their editable expressions](docs/images/graph.png)

## Entering an expression

Type `y=sin(pi/4)` to enter a constant function, or try `y=sin(x)` to draw a wave. The editor formats fractions, roots and common function names as you type. Use the arrow keys to move between parts of an expression.

| Type | Result |
| --- | --- |
| `sqrt(x)`, `cbrt(x)` | Square and cube roots |
| `sin(x)`, `cos(x)`, `tan(x)` | Trigonometric functions |
| `asin(x)`, `acos(x)`, `atan(x)` | Inverse trigonometric functions |
| `abs(x)`, `floor(x)`, `ceil(x)` | Absolute value and rounding |
| `ln(x)`, `log(x)`, `exp(x)` | Natural logarithm and exponential |
| `pi`, `theta` | Mathematical symbols |
| `x^2`, `x_1` | Superscript and subscript notation |
| `x<=2`, `x!=0` | Comparison signs |

Type a numerator followed by `/` or `\` to enter a fraction. Paste plain text such as `sin(pi/4)` or paste LaTeX directly. Some symbols are available for display and notebook entry only. The graph requires a supported expression in its variables.

## Explore the workspace

- **Graphing** supports explicit and implicit equations, inequalities, parametric and polar curves, tables and sliders. Drag to pan and scroll to zoom.
- **3D surfaces** show a sampled mesh of a function of two variables. Rotate the view to inspect its shape.
- **Calculus and algebra** include differentiation, numerical integration, root finding, matrix operations and rational arithmetic.
- **Data tools** cover curve fitting, statistical inference, time series and reproducible simulations.
- **Scientific lab** includes 20 examples spanning integer arithmetic, special functions, vector fields, integrals and differential equations.

Press **⌘ K** or **Ctrl K** to search for a tool. The [tool guide](docs/tools.md) lists search terms and the [scientific lab notes](docs/science.md) describe the methods and their limits.

| 3D surface | Complex map |
| --- | --- |
| ![A shaded surface mesh](docs/images/surface.png) | ![A square grid mapped by z squared](docs/images/conformal.png) |

## Saving and accuracy

Graphs autosave in the current browser. **Save** creates a named copy, and the export control writes a file you can move to another device. A share link contains the graph data, so anyone with the link can read it. Separate tools may store their own inputs locally.

Plots use finite samples and numerical solvers use bounded intervals or tolerances. Narrow features and closely spaced roots can be missed. Compare results with a known value or refine the resolution when accuracy matters.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. To run checks and build the production site, use

```sh
npm test
npx playwright install chromium
npm run e2e
npm run build
npm run preview
```

Set `PW_BIN` to the path of an installed Chromium executable if you prefer to use it for browser tests.

The app uses React, TypeScript, Vite, MathLive, math.js and Lucide. The project is available under the [MIT license](LICENSE).
