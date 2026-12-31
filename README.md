# CalcGreatness

[Open the calculator](https://calcgreatness.vercel.app) · [Tool guide](docs/tools.md) · [Scientific lab](docs/science.md)

CalcGreatness is a graphing calculator and numerical mathematics workspace that runs in the browser. The project brings an editable expression list, a coordinate graph and a set of scientific tools into the same workspace. A change to an expression updates the graph, and a parameter defined in the expression list can be adjusted with a slider to examine how it affects the result.

![A blue sine curve and an orange parabola beside their editable expressions](docs/images/graph.png)

## Graphing and entering expressions

To begin, enter `y=sin(x)` in an expression row. Add `a=2` in another row, then enter `y=a*sin(x)` and move the slider for `a`. The two curves make it possible to compare the effect of changing the amplitude. You can drag the graph to change the visible region, zoom in to inspect a section of a curve or select a point to see its approximate coordinates.

Hover over a button to see its purpose. Keyboard users can also focus a button to read its hint.

The editor formats common mathematical notation as you type. For example, `sin(pi/4)` produces a sine function with π over 4 as a stacked fraction. Type a numerator followed by `/` or `\` to enter a fraction, then use the arrow keys to move out of it. Plain expressions and LaTeX can also be pasted into the editor.

| Type | Result |
| --- | --- |
| `sqrt(x)`, `cbrt(x)` | Square and cube roots |
| `sin(x)`, `cos(x)`, `tan(x)` | Trigonometric functions |
| `asin(x)`, `acos(x)`, `atan(x)` | Inverse trigonometric functions |
| `abs(x)`, `floor(x)`, `ceil(x)` | Absolute value and rounding |
| `ln(x)`, `log(x)`, `exp(x)` | Natural logarithm and exponential |
| `pi`, `theta`, `x^2`, `x_1` | Symbols, powers and subscripts |
| `x<=2`, `x!=0` | Comparison signs |

Some notation is available for display only. Graphing requires a supported expression in the variables used by the plot.

## Scientific tools

The sidebar opens the graph, notebook, calculus, geometry and 3D surface workspaces. For other methods, press **Ctrl K** or **⌘ K** and search by name. The [tool guide](docs/tools.md) lists the available workspaces and example inputs.

The 3D surface tool samples a function of two variables to produce a mesh that can be rotated. The scientific lab includes 20 worked examples, from modular arithmetic and special functions to line integrals, surface flux and adaptive differential equations. Each example includes its supported range and the method used to calculate the result.

| 3D surface | Complex map |
| --- | --- |
| ![A shaded surface mesh](docs/images/surface.png) | ![A square grid mapped by z squared](docs/images/conformal.png) |

## Saving and checking results

The graph autosaves in the current browser. **Save** creates a named copy, and the export control writes a file that can be opened on another device. A share link contains the graph data, so anyone with the link can read it. Other workspaces may store their inputs separately.

Plots and numerical methods use finite samples. A narrow feature or two closely spaced roots can fall between samples, and an integration result can change with the selected tolerance. When accuracy matters, compare the result with a known solution or repeat the calculation at a finer resolution. The [scientific lab notes](docs/science.md) describe the limits of each example.

## Run locally

Use Node.js 24 and npm. Install the dependencies and start the development server with

```sh
npm ci
npm run dev
```

Open the address printed by Vite. To run the unit and browser tests and build the production site, use

```sh
npm test
npx playwright install chromium
npm run e2e
npm run build
npm run preview
```

Set `PW_BIN` to an installed Chromium executable to use it for browser tests.

CalcGreatness uses React, TypeScript and Vite. MathLive renders the expression editor, math.js evaluates supported expressions and Lucide supplies the icons. The project is distributed under the [MIT license](LICENSE).
