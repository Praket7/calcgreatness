# CalcGreatness

[Open the calculator](https://calcgreatness.vercel.app) · [Tool guide](docs/tools.md) · [Scientific lab](docs/science.md)

Plot an equation, change a parameter and see what moves. CalcGreatness keeps the graph and expression list side by side, with a notebook for longer calculations and dedicated tools for numerical experiments. It runs in your browser without an account.

![Two editable expressions beside a blue sine wave and an orange parabola](docs/images/graph.png)

## Try it

1. Add `a = 2`, then enter `y = a*sin(x)` in another row. Move the slider for `a` and compare the curve with the original sine wave.
2. Click a curve to inspect a point. Drag the graph to pan, scroll to zoom or press **Home** with the graph focused to reset the view.
3. Press **⌘ K** or **Ctrl K** and search for **Graph analysis** to explore roots and intersections. **Escape** closes a tool or returns to the graph.

| [3D surfaces](docs/tools.md) | [Complex maps](docs/science.md) |
| --- | --- |
| ![A shaded mesh of the sine of distance from the origin](docs/images/surface.png) | ![A square grid mapped through the complex function z squared](docs/images/conformal.png) |
| Drag to rotate the surface and inspect the mesh from below. | Follow the two families of grid lines as they curve around the origin. |

## What you can do

- **Graphing** supports explicit, implicit, polar and parametric curves, inequalities, points, tables and sliders.
- **Calculus and algebra** include symbolic tools for supported expressions, numerical integration, equation solvers, matrix operations and exact rational arithmetic.
- **Data analysis** covers curve fitting, probability distributions, statistical inference, time series and seeded experiments.
- **Scientific lab** contains [20 worked examples](docs/science.md), from integer partitions to oriented flux and adaptive differential equations.

The [tool guide](docs/tools.md) includes the phone layout and search terms for the more specialized panels.

## Entering math

Type `sin(pi/4)` to display an editable stacked fraction. The slash and the backslash both create fractions in the math editor. Type a numerator, press either key, then enter the denominator. Use the right arrow to leave the fraction. Pasting plain expressions such as `y=sin(pi/4)` also formats them.

LaTeX can be pasted directly into the editor. Other tool panels use plain text inputs.

## Saving your work

**Save** keeps a named graph in this browser. Export a file before clearing site data or moving to another device. A share link embeds the graph in the URL. Anyone with that link can read it. Separate scientific tools can keep their own local inputs, which a graph link does not include.

Sampling can miss narrow features, singularities and closely spaced roots. A numerical answer depends on the interval, resolution and tolerance you choose. Check the assumptions in the [scientific lab notes](docs/science.md) before using a result.

## Local development

Tested with Node.js 24 and npm. From the project root, run

```sh
npm ci
npm run dev
```

Open the address printed by Vite. To run the checks and build the static site, use

```sh
npm test
npx playwright install chromium
npm run e2e
npm run build
npm run preview
```

Set `PW_BIN` to an installed Chromium executable to use it in place of Playwright’s download. The production output goes to `dist/`.

## Credits

Built with React, TypeScript and Vite. MathLive renders editable math, math.js evaluates supported expressions and Lucide supplies the icons. [MIT license](LICENSE).
