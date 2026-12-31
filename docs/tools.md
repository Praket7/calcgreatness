# Finding a tool

The black sidebar opens the graph, notebook, calculus, geometry, 3D plot, math tools, scientific lab, search and saved graphs. Use **⌘ K** or **Ctrl K** to search from any workspace. The arrow keys move through matches. Press **Enter** to open one. Some results open a collection of related tools. Use the tabs along the top to pick a method.

<img src="images/mobile.png" alt="Phone layout with two editable equations above the graph and a narrow black toolbar" width="310">

On a phone, collapse the expression list to make more room for the graph. Swipe long rows of tabs sideways to reach additional methods.

## Graphing

| Try this input | What to look for |
| --- | --- |
| `y = x^2 { -2 < x < 2 }` | A parabola with a restricted domain |
| `x^2 + y^2 < 9` | The interior of a disk |
| `(2*cos(t), sin(t))` | An ellipse with a moving point controlled by t |
| `r = 2*cos(3*theta)` | A three-petal polar rose in radians |
| `f(x) = x^2` followed by `y = f(x-1)` | A translated function |

Use **+** to add expressions, tables, folders and notes. Click the colored wave beside a row to hide its curve without deleting the expression. The ruler opens point and measurement tools. The download button exports the graph as an image.

A graph can contain up to 150 rows, with up to 500 points per table. Graph links have a size limit and may exceed the limits of messaging apps. Export a file for large graphs.

## Workspaces and analysis panels

| Search for | What you can explore |
| --- | --- |
| **3D surface** | Rotate a sampled mesh of one real-valued function of x and y. Change the domain to inspect smaller features. |
| **Calculation notebook**, **unit calculator** | Reuse named results across cells, export results as CSV and check dimensional compatibility. |
| **Math tools**, **root finding**, **real function domain** | Evaluate expressions, differentiate, search for roots and inspect restrictions. The domain inspector supports a subset of real expressions. |
| **Multivariable calculus** | Gradients, tangent planes, Jacobians, Hessians, Taylor series, limits, quadrature, region integration, symbolic integration and automatic differentiation. |
| **Curve fitting and polynomial tools** | Smoothing splines, approximation, rational factorization through degree three and bounded Gröbner basis calculations. |
| **Polynomial constraints**, **nonlinear equation systems**, **continuation** | Inspect feasible regions, coupled roots and solution branches. Sampling can miss isolated solutions. |
| **Exact rational arithmetic**, **numerical precision** | Explore fractions, continued fractions, cancellation and rounding effects. |
| **Matrix workspace**, **QR and conditioning** | Row reduction, eigenpairs, sparse matrices, decompositions and conditioning. |
| **ODE explorer**, **vector field**, **recurrence** | Compare fixed-step solutions, supported symbolic ODEs, phase portraits and discrete dynamics. The [scientific lab](science.md) offers adaptive scalar integration. |
| **PDE explorer**, **time stepping stability**, **finite element analysis** | Study diffusion, time-step behavior and adaptive one-dimensional boundary value problems. The uniform mesh example compares errors with a known quadratic solution. |
| **Complex numbers**, **Laplace**, **Fourier**, **signal analysis** | Inspect complex functions and residues, supported transform pairs, series, sampled spectra and aliasing. |
| **Data analysis**, **statistical inference**, **probability distributions** | Fit data, compare residuals, inspect time series, calculate intervals and explore distributions. |
| **Numerical experiments**, **Markov chains**, **sensitivity** | Reproduce seeded trials, compare correlated sampling, run parameter sweeps and inspect transition matrices. |
| **Optimization**, **linear programming** | Compare a two-variable landscape with a bounded one-variable search, or model linear constraints and transportation costs. |
| **Computational geometry**, **graph theory**, **simplicial topology** | Work with geometric constraints, paths, graph spectra, boundaries and homology. |
| **Saved graphs**, **scientific report** | Organize and compare saved scenarios or export a JSON record of the current graph and supported calculations. |

## Reading results

A plotted curve is a finite sample. If a result changes when you zoom, increase the resolution or compare it with a known value. Numerical solvers can miss roots or converge to different solutions from different starting points. Symbolic panels state which input forms they accept.

The main graph autosaves locally. Some specialized panels also remember their inputs. Temporary dialogs and generated reports have their own state. Keep an exported copy of any work you need to recover.

[Open CalcGreatness](https://calcgreatness.vercel.app) · [Scientific lab examples](science.md)
