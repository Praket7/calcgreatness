import { BookMarked, Search, Shapes, ChartSpline, Calculator, Layers, Microscope } from 'lucide-react'
import { lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  Box,
  Check,
  ChevronDown,
  CircleHelp,
  Clipboard,
  Copy,
  FilePlus2,
  FlaskConical,
  Folder,
  FolderOpen,
  Keyboard,
  List,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Sigma,
  FileText,
  Plus,
  Redo2,
  Ruler,
  Save,
  Share2,
  Table2,
  Trash2,
  Type,
  Undo2,
  X,
  ChartNoAxesCombined,
  CircleDot,
  Waves,
  GitBranch,
} from 'lucide-react'
import { Graph, type GraphHandle } from './components/Graph'
import { ExpressionRow } from './components/ExpressionRow'
import { DeferredScreen } from './components/DeferredScreen'
import { Modal } from './components/Modal'
import { ScenarioCompare } from './components/ScenarioCompare'
import { SensitivityWorkspace } from './components/SensitivityWorkspace'
import { ScientificReportBuilder } from './components/ScientificReportBuilder'
import type { MathInputHandle } from './components/MathInput'
import { compileRows } from './lib/plots'
import { CommandPalette } from './components/CommandPalette'
import type { ScientificCommand } from './lib/commandPalette'
import {
  currentSpecializedState,
  importSpecializedExport,
  makeSpecializedExport,
  SPECIALIZED_IMPORT_EVENT,
  type SpecializedKey,
} from './lib/specializedWorkspace'
import { formatValue, toLatex } from './lib/math'
import {
  initialWorkspace,
  newRow,
  type Bounds,
  type GraphSettings,
  type Row,
  type RowKind,
  type Workspace,
} from './lib/types'
import {
  LIBRARY_KEY,
  loadCollections,
  loadLibrary,
  loadWorkspace,
  makeLibraryBackup,
  makeShareUrl,
  MAX_ROWS,
  normalizeCollectionName,
  persistCollections,
  persistLibrary,
  STORAGE_KEY,
  validateLibraryBackup,
  validateWorkspace,
  type SavedGraph,
} from './lib/workspace'

const ScientificLab = lazy(() => import('./components/ScientificLab'))
const workspaces = {
  graph: null,
  rational: 'rational',
  topology: 'topology',
  precision: 'precision',
  'nonlinear-system': 'nonlinearSystem',
  constraints: 'constraints',
  polynomial: 'polynomial',
  experiment: 'experiment',
  markov: 'markov',
  network: 'graphTheory',
  geometry: 'geometry',
  notebook: 'notebook',
  optimization: 'optimization',
  'linear-programming': 'linearProgramming',
  units: 'units',
  laplace: 'laplace',
  fourier: 'fourier',
  signals: 'signals',
  field: 'field',
  surface: 'surface',
  calculus: 'calculus',
} as const
type Mode = NonNullable<(typeof workspaces)[keyof typeof workspaces]> | 'graph'
const MathLab = lazy(() => import('./components/MathLab').then((module) => ({ default: module.MathLab })))
const DataAnalysis = lazy(() =>
  import('./components/DataAnalysis').then((module) => ({ default: module.DataAnalysis })),
)
const GraphAnalysis = lazy(() =>
  import('./components/GraphAnalysis').then((module) => ({ default: module.GraphAnalysis })),
)
const ODEExplorer = lazy(() =>
  import('./components/ODEExplorer').then((module) => ({ default: module.ODEExplorer })),
)
const StabilityExplorer = lazy(() =>
  import('./components/StabilityExplorer').then((module) => ({ default: module.StabilityExplorer })),
)
const DiscreteSystemsExplorer = lazy(() =>
  import('./components/DiscreteSystemsExplorer').then((module) => ({
    default: module.DiscreteSystemsExplorer,
  })),
)
const PDEExplorer = lazy(() =>
  import('./components/PDEExplorer').then((module) => ({ default: module.PDEExplorer })),
)
const FiniteElementExplorer = lazy(() =>
  import('./components/FiniteElementExplorer').then((module) => ({ default: module.FiniteElementExplorer })),
)
const SurfaceWorkspace = lazy(() =>
  import('./components/SurfaceWorkspace').then((module) => ({ default: module.SurfaceWorkspace })),
)
const CalculusWorkspace = lazy(() =>
  import('./components/CalculusWorkspace').then((module) => ({ default: module.CalculusWorkspace })),
)
const VectorFieldWorkspace = lazy(() =>
  import('./components/VectorFieldWorkspace').then((module) => ({ default: module.VectorFieldWorkspace })),
)
const ComplexExplorer = lazy(() =>
  import('./components/ComplexExplorer').then((module) => ({ default: module.ComplexExplorer })),
)
const MatrixWorkspace = lazy(() =>
  import('./components/MatrixWorkspace').then((module) => ({ default: module.MatrixWorkspace })),
)
const LinearAlgebraWorkspace = lazy(() =>
  import('./components/LinearAlgebraWorkspace').then((module) => ({
    default: module.LinearAlgebraWorkspace,
  })),
)
const DistributionExplorer = lazy(() =>
  import('./components/DistributionExplorer').then((module) => ({ default: module.DistributionExplorer })),
)
const InferenceWorkspace = lazy(() =>
  import('./components/InferenceWorkspace').then((module) => ({ default: module.InferenceWorkspace })),
)
const SignalWorkspace = lazy(() =>
  import('./components/SignalWorkspace').then((module) => ({ default: module.SignalWorkspace })),
)
const FourierWorkspace = lazy(() =>
  import('./components/FourierWorkspace').then((module) => ({ default: module.FourierWorkspace })),
)
const LaplaceWorkspace = lazy(() =>
  import('./components/LaplaceWorkspace').then((module) => ({ default: module.LaplaceWorkspace })),
)
const UnitsWorkspace = lazy(() =>
  import('./components/UnitsWorkspace').then((module) => ({ default: module.UnitsWorkspace })),
)
const RootFindingWorkbench = lazy(() =>
  import('./components/RootFindingWorkbench').then((module) => ({ default: module.RootFindingWorkbench })),
)
const ContinuationWorkbench = lazy(() =>
  import('./components/ContinuationWorkbench').then((module) => ({ default: module.ContinuationWorkbench })),
)
const CalculationNotebook = lazy(() =>
  import('./components/CalculationNotebook').then((module) => ({ default: module.CalculationNotebook })),
)
const OptimizationWorkspace = lazy(() =>
  import('./components/OptimizationWorkspace').then((module) => ({ default: module.OptimizationWorkspace })),
)
const NonlinearSystemWorkspace = lazy(() =>
  import('./components/NonlinearSystemWorkspace').then((module) => ({
    default: module.NonlinearSystemWorkspace,
  })),
)
const LinearProgrammingWorkspace = lazy(() =>
  import('./components/LinearProgrammingWorkspace').then((module) => ({
    default: module.LinearProgrammingWorkspace,
  })),
)
const GeometryWorkspace = lazy(() =>
  import('./components/GeometryWorkspace').then((module) => ({ default: module.GeometryWorkspace })),
)
const GraphTheoryWorkspace = lazy(() =>
  import('./components/GraphTheoryWorkspace').then((module) => ({ default: module.GraphTheoryWorkspace })),
)
const TopologyExplorer = lazy(() =>
  import('./components/TopologyExplorer').then((module) => ({ default: module.TopologyExplorer })),
)
const MarkovWorkspace = lazy(() =>
  import('./components/MarkovWorkspace').then((module) => ({ default: module.MarkovWorkspace })),
)
const ExperimentWorkspace = lazy(() =>
  import('./components/ExperimentWorkspace').then((module) => ({ default: module.ExperimentWorkspace })),
)
const PrecisionWorkspace = lazy(() =>
  import('./components/PrecisionWorkspace').then((module) => ({ default: module.PrecisionWorkspace })),
)
const PolynomialWorkspace = lazy(() =>
  import('./components/PolynomialWorkspace').then((module) => ({ default: module.PolynomialWorkspace })),
)
const ConstraintExplorer = lazy(() =>
  import('./components/ConstraintExplorer').then((module) => ({ default: module.ConstraintExplorer })),
)
const RealDomainInspector = lazy(() =>
  import('./components/RealDomainInspector').then((module) => ({ default: module.RealDomainInspector })),
)
const RationalWorkspace = lazy(() =>
  import('./components/RationalWorkspace').then((module) => ({ default: module.RationalWorkspace })),
)

type Dialog =
  | 'save'
  | 'library'
  | 'scenario'
  | 'share'
  | 'help'
  | 'lab'
  | 'analysis'
  | 'graph-analysis'
  | 'sensitivity'
  | 'root-finding'
  | 'continuation'
  | 'ode'
  | 'stability'
  | 'discrete'
  | 'pde'
  | 'fem'
  | 'complex'
  | 'real-domain'
  | 'matrix'
  | 'linear-algebra'
  | 'distribution'
  | 'inference'
  | 'report'
  | 'new'
  | null
const KEY_GROUPS: Record<string, [string, string][]> = {
  Basic: [
    ['7', '7'],
    ['8', '8'],
    ['9', '9'],
    ['÷', '\\frac{#0}{#?}'],
    ['(', '('],
    ['4', '4'],
    ['5', '5'],
    ['6', '6'],
    ['×', '\\times'],
    [')', ')'],
    ['1', '1'],
    ['2', '2'],
    ['3', '3'],
    ['−', '-'],
    ['x', 'x'],
    ['0', '0'],
    ['.', '.'],
    ['=', '='],
    ['+', '+'],
    ['x²', '^2'],
    ['√x', '\\sqrt{#0}'],
    ['xʸ', '^{#0}'],
    ['|x|', '\\left|#0\\right|'],
    ['π', '\\pi'],
    ['θ', '\\theta'],
    [',', ','],
    ['∞', '\\infty'],
  ],
  Functions: [
    ['sin', '\\sin\\left(#0\\right)'],
    ['cos', '\\cos\\left(#0\\right)'],
    ['tan', '\\tan\\left(#0\\right)'],
    ['asin', '\\arcsin\\left(#0\\right)'],
    ['acos', '\\arccos\\left(#0\\right)'],
    ['atan', '\\arctan\\left(#0\\right)'],
    ['ln', '\\ln\\left(#0\\right)'],
    ['log', '\\log\\left(#0\\right)'],
    ['exp', 'e^{#0}'],
    ['√', '\\sqrt{#0}'],
    ['∛', '\\sqrt[3]{#0}'],
    ['log₁₀', '\\operatorname{log10}\\left(#0\\right)'],
    ['log₂', '\\operatorname{log2}\\left(#0\\right)'],
    ['ceil', '\\operatorname{ceil}\\left(#0\\right)'],
    ['round', '\\operatorname{round}\\left(#0\\right)'],
    ['abs', '\\operatorname{abs}\\left(#0\\right)'],
    ['floor', '\\operatorname{floor}\\left(#0\\right)'],
  ],
  Symbols: [
    ['<', '<'],
    ['>', '>'],
    ['≤', '\\le'],
    ['≥', '\\ge'],
    ['≠', '\\ne'],
    ['±', '\\pm'],
    ['[', '['],
    [']', ']'],
    ['{', '\\left\\{#0\\right\\}'],
    ['}', '\\right\\}'],
    ['α', '\\alpha'],
    ['β', '\\beta'],
    ['λ', '\\lambda'],
    ['μ', '\\mu'],
    ['Σ', '\\sum_{#0}^{#?}'],
    ['∫', '\\int_{#0}^{#?}'],
    ['∞', '\\infty'],
    ['π', '\\pi'],
  ],
}
function App() {
  const [workspace, setWorkspace] = useState<Workspace>(loadWorkspace)
  const current = useRef(workspace)
  current.current = workspace
  const past = useRef<Workspace[]>([]),
    future = useRef<Workspace[]>([])
  const merge = useRef({ key: '', time: 0 })
  const [historyVersion, setHistoryVersion] = useState(0)
  const [active, setActive] = useState<string | null>(() => workspace.rows[0]?.id ?? null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [sidebar, setSidebar] = useState(true),
    [keyboard, setKeyboard] = useState(false),
    [keyGroup, setKeyGroup] = useState('Basic')
  const [activeMode, setMode] = useState<Mode>('graph')
  const [labIndex, setLabIndex] = useState<number | null>(null)
  const [addMenu, setAddMenu] = useState(false),
    [dialog, setDialog] = useState<Dialog>(null)
  const [commandOpen, setCommandOpen] = useState(false)
  const [titleDraft, setTitleDraft] = useState(workspace.title),
    [library, setLibrary] = useState<SavedGraph[]>(loadLibrary)
  const [collections, setCollections] = useState<string[]>(() =>
    [
      ...new Set([
        ...loadCollections(),
        ...loadLibrary()
          .map((g) => g.collection)
          .filter((name): name is string => !!name),
      ]),
    ].slice(0, 100),
  )
  const [collectionFilter, setCollectionFilter] = useState(''),
    [collectionDraft, setCollectionDraft] = useState('')
  const [savedId, setSavedId] = useState<string | null>(null),
    [notice, setNotice] = useState('')
  const [playing, setPlaying] = useState<string | null>(null),
    [sidebarWidth, setSidebarWidth] = useState(360)
  const graph = useRef<GraphHandle>(null),
    input = useRef<MathInputHandle | null>(null),
    file = useRef<HTMLInputElement>(null)
  const workspaceRegion = useRef<HTMLElement>(null),
    workspaceLauncher = useRef<HTMLButtonElement | null>(null)
  const specializedKey: SpecializedKey | null =
    activeMode === 'precision' ||
    activeMode === 'rational' ||
    activeMode === 'topology' ||
    activeMode === 'graph' ||
    activeMode === 'graphTheory' ||
    activeMode === 'markov' ||
    activeMode === 'polynomial' ||
    activeMode === 'constraints' ||
    activeMode === 'nonlinearSystem'
      ? null
      : activeMode === 'signals'
        ? 'signal'
        : activeMode === 'field'
          ? 'vectorField'
          : activeMode
  const workspaceNames: Record<typeof activeMode, string> = {
    rational: 'Rational arithmetic workspace',
    topology: 'Simplicial topology explorer',
    precision: 'Numerical precision lab',
    nonlinearSystem: 'Nonlinear equation system workspace',
    constraints: 'Polynomial constraint explorer',
    polynomial: 'Curve fitting and polynomial tools',
    experiment: 'Numerical experiment runner',
    markov: 'Markov chain workbench',
    graphTheory: 'Graph theory workspace',
    graph: 'Graph workspace',
    geometry: 'Computational geometry workspace',
    notebook: 'Calculation notebook workspace',
    optimization: 'Optimization workspace',
    linearProgramming: 'Linear programming workspace',
    units: 'Unit calculation workspace',
    laplace: 'Laplace transform workspace',
    signals: 'Signal analysis workspace',
    fourier: 'Fourier approximation workspace',
    field: 'Vector field workspace',
    surface: '3D surface graph workspace',
    calculus: 'Calculus workspace',
  }
  const previousMode = useRef(activeMode)
  useEffect(() => {
    if (previousMode.current === activeMode) return
    previousMode.current = activeMode
    if (activeMode === 'graph') workspaceLauncher.current?.focus()
    else workspaceRegion.current?.focus()
  }, [activeMode])
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const notify = useCallback((message: string) => {
    setNotice(message)
    if (noticeTimer.current) clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(''), 3000)
  }, [])
  const commit = useCallback((update: (w: Workspace) => Workspace, key = '') => {
    setWorkspace((previous) => {
      const next = update(previous)
      if (next === previous) return previous
      const now = Date.now()
      if (!key || merge.current.key !== key || now - merge.current.time > 800) {
        past.current = [...past.current.slice(-99), previous]
      }
      merge.current = { key, time: now }
      future.current = []
      return next
    })
    setHistoryVersion((v) => v + 1)
  }, [])
  const undo = useCallback(() => {
    const previous = past.current.pop()
    if (!previous) return
    future.current.push(current.current)
    setWorkspace(previous)
    merge.current = { key: '', time: 0 }
    setPlaying(null)
    setHistoryVersion((v) => v + 1)
  }, [])
  const redo = useCallback(() => {
    const next = future.current.pop()
    if (!next) return
    past.current.push(current.current)
    setWorkspace(next)
    merge.current = { key: '', time: 0 }
    setPlaying(null)
    setHistoryVersion((v) => v + 1)
  }, [])
  useEffect(() => {
    const persist = () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current.current))
      if (location.hash.startsWith('#graph='))
        history.replaceState(null, '', location.pathname + location.search)
    }
    const timer = setTimeout(() => {
      try {
        persist()
      } catch {
        notify('Local storage is unavailable.')
      }
    }, 400)
    return () => clearTimeout(timer)
  }, [workspace, notify])
  useEffect(() => {
    const flush = () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(current.current))
        if (location.hash.startsWith('#graph='))
          history.replaceState(null, '', location.pathname + location.search)
      } catch {
        /* Storage may be unavailable while the page is closing. */
      }
    }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [])
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      const editing =
        e.target instanceof Element &&
        e.target.closest(
          'input, textarea, select, [contenteditable]:not([contenteditable="false"]), math-field',
        )
      if (editing && (e.metaKey || e.ctrlKey) && (key === 's' || key === 'z' || key === 'y')) return
      if (!editing && (e.metaKey || e.ctrlKey) && key === 's') {
        e.preventDefault()
        setTitleDraft(current.current.title)
        setDialog('save')
      }
      if ((e.metaKey || e.ctrlKey) && key === 'z' && !dialog) {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      }
      if ((e.metaKey || e.ctrlKey) && key === 'y' && !dialog) {
        e.preventDefault()
        redo()
      }
      if ((e.metaKey || e.ctrlKey) && key === 'k') {
        e.preventDefault()
        setLabIndex(null)
        setDialog(null)
        setCommandOpen((open) => !open)
        return
      }
      if (e.key === 'Escape') {
        if (commandOpen) {
          setCommandOpen(false)
          return
        }
        setAddMenu(false)
        if (!dialog && labIndex === null) setMode('graph')
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [undo, redo, dialog, activeMode, commandOpen, labIndex])
  const program = useMemo(
    () => compileRows(workspace.rows, workspace.settings),
    [workspace.rows, workspace.settings],
  )
  const shareLink = useMemo(() => {
    if (dialog !== 'share') return null
    try {
      return makeShareUrl(workspace, location.origin, location.pathname)
    } catch {
      return null
    }
  }, [dialog, workspace])
  const patchRow = useCallback(
    (id: string, patch: Partial<Row>, key = '') => {
      commit((w) => ({ ...w, rows: w.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) }), key)
    },
    [commit],
  )
  const addRow = (kind: RowKind, source?: string, after?: string) => {
    if (current.current.rows.length >= MAX_ROWS) {
      notify(`A graph can contain at most ${MAX_ROWS} items.`)
      return
    }
    const row = newRow(kind, current.current.rows.length)
    if (source) {
      row.expr = source
      row.latex = toLatex(source)
    }
    const parent = current.current.rows.find((r) => r.id === (after ?? active))
    if (parent?.kind === 'folder' && kind !== 'folder') row.folderId = parent.id
    else if (parent?.folderId && kind !== 'folder') row.folderId = parent.folderId
    commit((w) => {
      const rows = [...w.rows]
      let index = after ? rows.findIndex((r) => r.id === after) + 1 : rows.length
      if (parent?.kind === 'folder' && row.folderId) {
        index = rows.findIndex((r) => r.id === parent.id) + 1
        while (index < rows.length && rows[index].folderId === parent.id) index++
      }
      rows.splice(index < 0 ? rows.length : index, 0, row)
      return { ...w, rows }
    })
    if (parent?.kind === 'folder' && parent.collapsed) patchRow(parent.id, { collapsed: false })
    setActive(row.id)
    setFocusId(row.id)
    setAddMenu(false)
    setSidebar(true)
  }
  const addAnalysisRow = (row: Row) => {
    if (current.current.rows.length >= MAX_ROWS) {
      notify(`A graph can contain at most ${MAX_ROWS} items.`)
      return
    }
    commit((w) => ({ ...w, rows: [...w.rows, row] }))
    setActive(row.id)
    setSidebar(true)
  }
  const deleteRow = (id: string) => {
    if (playing === id) setPlaying(null)
    commit((w) => ({
      ...w,
      rows: w.rows
        .filter((r) => r.id !== id)
        .map((r) => (r.folderId === id ? { ...r, folderId: undefined } : r)),
    }))
    if (active === id) setActive(null)
  }
  const duplicate = (row: Row) => {
    if (current.current.rows.length >= MAX_ROWS) {
      notify(`A graph can contain at most ${MAX_ROWS} items.`)
      return
    }
    const copy = { ...row, id: crypto.randomUUID(), points: row.points?.map((p) => ({ ...p })) }
    commit((w) => {
      const rows = [...w.rows]
      rows.splice(rows.findIndex((r) => r.id === row.id) + 1, 0, copy)
      return { ...w, rows }
    })
    setActive(copy.id)
  }
  const move = (id: string, direction: number) =>
    commit((w) => {
      const rows = [...w.rows],
        index = rows.findIndex((r) => r.id === id),
        dest = index + direction
      if (index < 0 || dest < 0 || dest >= rows.length) return w
      ;[rows[index], rows[dest]] = [rows[dest], rows[index]]
      return { ...w, rows }
    })
  const changeBounds = useCallback((bounds: Bounds) => commit((w) => ({ ...w, bounds }), 'view'), [commit])
  const changeSettings = useCallback(
    (settings: GraphSettings) => commit((w) => ({ ...w, settings })),
    [commit],
  )
  const changeAnnotations = useCallback(
    (annotations: Workspace['annotations']) => commit((w) => ({ ...w, annotations })),
    [commit],
  )
  useEffect(() => {
    if (!playing) return
    let direction = 1,
      previous = 0
    const tick = (time: number) => {
      const row = current.current.rows.find((r) => r.id === playing)
      if (row && row.kind === 'expression' && row.expr.trim().startsWith('(') && /\bt\b/.test(row.expr)) {
        const min = row.min ?? -10,
          max = row.max ?? 10,
          value = row.parameter ?? min
        if (!previous) previous = time
        if (time - previous > 45) {
          let next = value + (direction * (max - min)) / 120
          if (next >= max) {
            next = max
            direction = -1
          } else if (next <= min) {
            next = min
            direction = 1
          }
          patchRow(row.id, { parameter: next }, 'animation-' + row.id)
          previous = time
        }
        frame = requestAnimationFrame(tick)
        return
      }
      const match = row?.expr.match(/^([A-Za-z][A-Za-z0-9_]*)\s*=\s*(-?[\d.]+)$/)
      if (!row || !match) {
        setPlaying(null)
        return
      }
      if (!previous) previous = time
      if (time - previous > 45) {
        const min = row.min ?? -5,
          max = row.max ?? 5,
          value = Number(match[2])
        let next = value + (direction * (max - min)) / 120
        if (next >= max) {
          next = max
          direction = -1
        } else if (next <= min) {
          next = min
          direction = 1
        }
        const n = formatValue(next),
          expr = `${match[1]}=${n}`
        patchRow(row.id, { expr, latex: expr }, 'animation-' + row.id)
        previous = time
      }
      frame = requestAnimationFrame(tick)
    }
    let frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, patchRow])
  const closeDialog = useCallback(() => setDialog(null), [])
  const save = () => {
    const title = titleDraft.trim().slice(0, 80) || 'Untitled graph'
    const next = { ...current.current, title }
    const id = savedId ?? crypto.randomUUID()
    const existing = library.find((g) => g.id === id)
    const entries = [
      {
        id,
        updated: Date.now(),
        workspace: next,
        ...(existing?.collection ? { collection: existing.collection } : {}),
      },
      ...library.filter((g) => g.id !== id),
    ].slice(0, 50)
    try {
      localStorage.setItem(LIBRARY_KEY, JSON.stringify(entries))
      setLibrary(entries)
      setSavedId(id)
      commit(() => next)
      setDialog(null)
      notify('Graph saved on this device')
    } catch {
      notify('Could not save this graph locally')
    }
  }
  const copyLink = async () => {
    if (!shareLink) {
      notify('This graph is too large to share by link. Export it as a graph file instead.')
      return
    }
    try {
      await navigator.clipboard.writeText(shareLink)
      notify('Link copied')
      setDialog(null)
    } catch {
      notify('Select and copy the link below')
    }
  }
  const exportFile = () => {
    const blob = new Blob([JSON.stringify(current.current, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob),
      a = document.createElement('a')
    a.href = url
    a.download = 'calcgreatness-graph.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const downloadJson = (value: unknown, filename: string) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })),
      a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const exportLibrary = () =>
    downloadJson(makeLibraryBackup(library, collections), 'calcgreatness-library.json')
  const exportSpecialized = () => {
    if (!specializedKey) return
    const backup = makeSpecializedExport(specializedKey, currentSpecializedState(specializedKey))
    if (!backup) {
      notify('This workspace cannot be exported because its data is invalid.')
      return
    }
    downloadJson(backup, `calcgreatness-${specializedKey}.json`)
    notify('Workspace exported')
  }
  const updateLibrary = (entries: SavedGraph[]) => {
    if (!persistLibrary(entries)) {
      notify('Could not update saved graphs locally')
      return false
    }
    setLibrary(entries)
    return true
  }
  const addCollection = () => {
    const name = normalizeCollectionName(collectionDraft)
    if (!name) return
    if (!collections.includes(name) && collections.length >= 100) {
      notify('You can create up to 100 collections')
      return
    }
    const next = [...new Set([...collections, name])]
    if (!persistCollections(next)) {
      notify('Could not save collections locally')
      return
    }
    setCollections(next)
    setCollectionFilter(name)
    setCollectionDraft('')
  }
  const renameCollection = () => {
    const name = normalizeCollectionName(collectionDraft)
    if (!collectionFilter || collectionFilter === '__unfiled' || !name) return
    if (name !== collectionFilter && collections.includes(name)) {
      notify('A collection with that name already exists')
      return
    }
    const nextCollections = collections.map((existing) => (existing === collectionFilter ? name : existing))
    const nextLibrary = library.map((g) =>
      g.collection === collectionFilter ? { ...g, collection: name } : g,
    )
    if (!persistCollections(nextCollections)) {
      notify('Could not save collections locally')
      return
    }
    if (!updateLibrary(nextLibrary)) {
      persistCollections(collections)
      return
    }
    setCollections(nextCollections)
    setCollectionFilter(name)
    setCollectionDraft('')
    notify('Collection renamed')
  }
  const deleteCollection = () => {
    if (!collectionFilter || collectionFilter === '__unfiled') return
    const nextCollections = collections.filter((name) => name !== collectionFilter)
    if (!persistCollections(nextCollections)) {
      notify('Could not save collections locally')
      return
    }
    if (
      updateLibrary(
        library.map((g) => (g.collection === collectionFilter ? { ...g, collection: undefined } : g)),
      )
    ) {
      setCollections(nextCollections)
      setCollectionFilter('')
      notify(`Collection “${collectionFilter}” deleted`)
    } else persistCollections(collections)
  }
  const importFile = async (f?: File) => {
    if (!f) return
    try {
      if (f.size > 20000000) throw new Error()
      const raw = JSON.parse(await f.text())
      if (
        raw &&
        typeof raw === 'object' &&
        'format' in raw &&
        raw.format === 'calcgreatness-specialized-workspace'
      ) {
        if (f.size > 1000000) throw new Error()
        const backup = importSpecializedExport(raw)
        if (!backup) throw new Error()
        window.dispatchEvent(
          new CustomEvent(SPECIALIZED_IMPORT_EVENT, { detail: { workspace: backup.workspace } }),
        )
        setDialog(null)
        notify(`Imported ${backup.workspace} workspace`)
        return
      }
      const backup = validateLibraryBackup(raw)
      if (backup) {
        const entries = [
          ...backup.graphs,
          ...library.filter((g) => !backup.graphs.some((imported) => imported.id === g.id)),
        ].slice(0, 50)
        const nextCollections = [
          ...new Set([
            ...collections,
            ...backup.collections,
            ...backup.graphs.map((g) => g.collection).filter((name): name is string => !!name),
          ]),
        ]
        if (nextCollections.length > 100) throw new Error('This backup would exceed the 100 collection limit')
        if (!persistCollections(nextCollections)) throw new Error()
        if (!updateLibrary(entries)) return
        setCollections(nextCollections)
        setDialog(null)
        notify(`Imported ${backup.graphs.length} saved graph${backup.graphs.length === 1 ? '' : 's'}`)
      } else {
        if (f.size > 1000000) throw new Error()
        const w = validateWorkspace(raw)
        if (!w) throw new Error()
        commit(() => w)
        setSavedId(null)
        setActive(w.rows[0]?.id ?? null)
        setDialog(null)
        notify('Graph imported')
      }
    } catch (error) {
      notify(
        error instanceof Error && error.message.includes('100 collection')
          ? error.message
          : 'This file is not a valid CalcGreatness graph, library backup, or workspace file',
      )
    } finally {
      if (file.current) file.current.value = ''
    }
  }
  const runCommand = (command: ScientificCommand) => {
    setCommandOpen(false)
    workspaceLauncher.current?.focus()
    if (command.id.startsWith('lab:')) {
      setLabIndex(Number(command.id.slice(4)))
      return
    }
    if (command.id.startsWith('workspace:')) {
      const id = command.id.slice(10) as keyof typeof workspaces
      setMode(workspaces[id] ?? 'graph')
      return
    }
    if (command.id.startsWith('graph:') || command.id === 'help:keyboard') {
      setMode('graph')
      setSidebar(true)
    }
    const dialogs: Record<string, Dialog> = {
      'analysis:matrix': 'matrix',
      'analysis:stability': 'stability',
      'file:report': 'report',
      'analysis:math': 'lab',
      'analysis:data': 'analysis',
      'analysis:graph': 'graph-analysis',
      'analysis:roots': 'root-finding',
      'analysis:ode': 'ode',
      'analysis:discrete': 'discrete',
      'analysis:pde': 'pde',
      'analysis:fem': 'fem',
      'analysis:distribution': 'distribution',
      'analysis:inference': 'inference',
      'analysis:complex': 'complex',
      'analysis:linear-algebra': 'linear-algebra',
      'analysis:sensitivity': 'sensitivity',
      'analysis:continuation': 'continuation',
      'analysis:real-domain': 'real-domain',
      'file:library': 'library',
      'file:share': 'share',
      'help:help': 'help',
    }
    if (dialogs[command.id]) {
      setDialog(dialogs[command.id])
      return
    }
    if (command.id === 'file:save') {
      setTitleDraft(workspace.title)
      setDialog('save')
    } else if (command.id === 'edit:undo') undo()
    else if (command.id === 'edit:redo') redo()
    else if (command.id === 'help:keyboard') setKeyboard((open) => !open)
    else if (command.id.startsWith('graph:add-')) addRow(command.id.split('-')[1] as RowKind)
  }
  const visibleRows = workspace.rows.filter(
    (r) => !r.folderId || !workspace.rows.find((f) => f.id === r.folderId)?.collapsed,
  )
  const addItems: [RowKind, string, React.ReactNode][] = [
    ['expression', 'Expression', <List size={17} />],
    ['table', 'Table', <Table2 size={17} />],
    ['note', 'Note', <Type size={17} />],
    ['folder', 'Folder', <Folder size={17} />],
  ]
  void historyVersion
  return (
    <div className="app-shell">
      <aside className="studio-rail" aria-label="Studio navigation">
        <div className="rail-brand">
          <img src="/mark.svg" alt="CalcGreatness" />
        </div>
        <div className="rail-actions">
          {(
            [
              ['graph', 'Graph workspace', ChartSpline],
              ['notebook', 'Notebook', BookMarked],
              ['calculus', 'Calculus', Sigma],
              ['geometry', 'Geometry', Shapes],
              ['surface', '3D plot', Box],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              className={'rail-button ' + (activeMode === id ? 'active' : '')}
              aria-label={label}
              title={label}
              aria-current={activeMode === id ? 'page' : undefined}
              onClick={() => setMode(id)}
            >
              <Icon size={22} />
            </button>
          ))}
          <button
            className="rail-button"
            aria-label="Math tools"
            title="Math tools"
            onClick={() => setDialog('lab')}
          >
            <Calculator size={21} />
          </button>
          <button
            className="rail-button"
            aria-label="Scientific lab"
            title="Scientific lab"
            onClick={() => setLabIndex(6)}
          >
            <Microscope size={21} />
          </button>
          <button
            className="rail-button"
            aria-label="All tools"
            title="All tools"
            onClick={() => setCommandOpen(true)}
          >
            <Layers size={21} />
          </button>
        </div>
        <div className="rail-spacer" />
        <button
          className="rail-button"
          aria-label="Saved graphs"
          title="Saved graphs"
          onClick={() => setDialog('library')}
        >
          <FolderOpen size={19} />
        </button>
      </aside>
      <div className="studio-main">
        <header className="topbar">
          <div className="brand">
            <span>CalcGreatness</span>
          </div>
          <button
            ref={workspaceLauncher}
            className="command-launcher"
            onClick={() => setCommandOpen(true)}
            aria-label="Open command palette, Control or Command K"
          >
            <Search size={17} />
            <span>Find a tool</span>
            <kbd>⌘ K</kbd>
          </button>
          <span className="header-divider" />
          <button
            className="graph-title"
            onClick={() => {
              setTitleDraft(workspace.title)
              setDialog('save')
            }}
          >
            {workspace.title}
            <ChevronDown size={15} />
          </button>
          <div className="header-spacer" />
          {specializedKey && (
            <>
              <button
                className="header-icon"
                title="Import workspace file"
                aria-label="Import workspace file"
                onClick={() => file.current?.click()}
              >
                <ArrowUpFromLine size={19} />
              </button>
              <button
                className="header-icon"
                title="Export workspace file"
                aria-label="Export workspace file"
                onClick={exportSpecialized}
              >
                <ArrowDownToLine size={19} />
              </button>
            </>
          )}

          <button
            className="header-icon"
            title="Share graph"
            aria-label="Share graph"
            onClick={() => setDialog('share')}
          >
            <Share2 size={19} />
          </button>
          <button
            className="header-icon"
            title="Build scientific report"
            aria-label="Build scientific report"
            onClick={() => setDialog('report')}
          >
            <FileText size={19} />
          </button>
          <button
            aria-label="Save graph"
            className="save-button"
            onClick={() => {
              setTitleDraft(workspace.title)
              setDialog('save')
            }}
          >
            <Save size={16} />
            <span>Save</span>
          </button>
          <button
            className="header-icon help-button"
            title="Help"
            aria-label="Help"
            onClick={() => setDialog('help')}
          >
            <CircleHelp size={20} />
          </button>
        </header>
        {labIndex !== null && (
          <DeferredScreen onClose={() => setLabIndex(null)}>
            <ScientificLab
              key={labIndex}
              index={labIndex}
              onSelect={setLabIndex}
              onClose={() => setLabIndex(null)}
            />
          </DeferredScreen>
        )}
        {commandOpen && (
          <CommandPalette context={activeMode} onClose={() => setCommandOpen(false)} onRun={runCommand} />
        )}
        <main
          ref={workspaceRegion}
          tabIndex={-1}
          aria-label={workspaceNames[activeMode]}
          className={activeMode !== 'graph' ? 'workspace surface-mode' : 'workspace'}
        >
          {activeMode !== 'graph' ? (
            <DeferredScreen onClose={() => setMode('graph')}>
              {
                {
                  rational: <RationalWorkspace />,
                  topology: <TopologyExplorer />,
                  precision: <PrecisionWorkspace />,
                  nonlinearSystem: <NonlinearSystemWorkspace />,
                  constraints: <ConstraintExplorer />,
                  polynomial: <PolynomialWorkspace />,
                  experiment: <ExperimentWorkspace />,
                  markov: <MarkovWorkspace />,
                  graphTheory: <GraphTheoryWorkspace />,
                  geometry: <GeometryWorkspace />,
                  notebook: <CalculationNotebook />,
                  optimization: <OptimizationWorkspace />,
                  linearProgramming: <LinearProgrammingWorkspace />,
                  units: <UnitsWorkspace />,
                  laplace: <LaplaceWorkspace />,
                  signals: <SignalWorkspace />,
                  fourier: <FourierWorkspace />,
                  field: <VectorFieldWorkspace />,
                  surface: <SurfaceWorkspace />,
                  calculus: <CalculusWorkspace />,
                }[activeMode]
              }
            </DeferredScreen>
          ) : (
            <>
              {sidebar ? (
                <aside
                  className="expressions-panel"
                  style={{ '--panel-width': sidebarWidth + 'px' } as React.CSSProperties}
                >
                  <div className="panel-toolbar">
                    <strong>Expressions</strong>
                    <div className="add-wrap">
                      <button
                        className="toolbar-add"
                        aria-label="Add item"
                        aria-expanded={addMenu}
                        title="Add item"
                        onClick={() => setAddMenu(!addMenu)}
                      >
                        <Plus size={23} />
                      </button>
                      {addMenu && (
                        <div className="add-menu">
                          {addItems.map(([kind, label, icon]) => (
                            <button key={kind} onClick={() => addRow(kind)}>
                              {icon}
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="toolbar-divider" />
                    <button
                      className="tool-button"
                      title="Undo"
                      aria-label="Undo"
                      disabled={!past.current.length}
                      onClick={undo}
                    >
                      <Undo2 size={19} />
                    </button>
                    <button
                      className="tool-button"
                      title="Redo"
                      aria-label="Redo"
                      disabled={!future.current.length}
                      onClick={redo}
                    >
                      <Redo2 size={19} />
                    </button>
                    <span className="toolbar-spacer" />
                    <button
                      className="tool-button"
                      title="Collapse expressions"
                      aria-label="Collapse expressions"
                      onClick={() => setSidebar(false)}
                    >
                      <PanelLeftClose size={19} />
                    </button>
                  </div>
                  <div className="expression-list">
                    {visibleRows.map((row) => {
                      const index = workspace.rows.findIndex((r) => r.id === row.id)
                      return (
                        <ExpressionRow
                          key={row.id}
                          row={row}
                          index={index}
                          active={active === row.id}
                          compiled={program.rows[index]}
                          playing={playing === row.id}
                          autoFocus={focusId === row.id}
                          onSelect={() => setActive(row.id)}
                          onUpdate={(patch) => patchRow(row.id, patch, 'row-' + row.id)}
                          onDelete={() => deleteRow(row.id)}
                          onDuplicate={() => duplicate(row)}
                          onMove={(n) => move(row.id, n)}
                          onEnter={() => addRow('expression', undefined, row.id)}
                          onFocus={(h) => {
                            input.current = h
                            setActive(row.id)
                          }}
                          onPlay={() => setPlaying(playing === row.id ? null : row.id)}
                        />
                      )
                    })}
                    {!workspace.rows.length && (
                      <button className="empty-add" onClick={() => addRow('expression')}>
                        <Plus size={16} /> Add an expression
                      </button>
                    )}
                    {!!workspace.rows.length && (
                      <button
                        className="add-expression-space"
                        aria-label="Add expression below"
                        onClick={() => addRow('expression')}
                      >
                        <span>Click to add an expression</span>
                      </button>
                    )}
                  </div>
                  <div className="panel-bottom">
                    <button
                      className={keyboard ? 'keyboard-toggle on' : 'keyboard-toggle'}
                      aria-label="Toggle math keyboard"
                      aria-expanded={keyboard}
                      title="Math keyboard"
                      onClick={() => setKeyboard(!keyboard)}
                    >
                      <Keyboard size={21} />
                      <ChevronDown size={13} />
                    </button>
                    <span>Math keyboard</span>
                  </div>
                  {keyboard && (
                    <div className="math-keyboard">
                      <div className="keyboard-tabs">
                        {Object.keys(KEY_GROUPS).map((g) => (
                          <button
                            key={g}
                            className={g === keyGroup ? 'chosen' : ''}
                            onClick={() => setKeyGroup(g)}
                          >
                            {g}
                          </button>
                        ))}
                        <button
                          className="keyboard-close"
                          aria-label="Close keyboard"
                          onClick={() => setKeyboard(false)}
                        >
                          <X size={15} />
                        </button>
                      </div>
                      <div className="keys">
                        {KEY_GROUPS[keyGroup].map(([label, latex], i) => (
                          <button
                            key={i}
                            data-tooltip={`Insert ${label} into the expression`}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              if (!input.current) {
                                addRow('expression')
                                return
                              }
                              input.current.insert(latex)
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div
                    className="resize-handle"
                    role="separator"
                    aria-label="Resize expressions panel"
                    aria-orientation="vertical"
                    aria-valuemin={260}
                    aria-valuemax={600}
                    aria-valuenow={sidebarWidth}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      const step = e.shiftKey ? 50 : 10
                      if (e.key === 'ArrowLeft') setSidebarWidth((width) => Math.max(260, width - step))
                      else if (e.key === 'ArrowRight') setSidebarWidth((width) => Math.min(600, width + step))
                      else if (e.key === 'Home') setSidebarWidth(260)
                      else if (e.key === 'End') setSidebarWidth(600)
                      else return
                      e.preventDefault()
                    }}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId)
                    }}
                    onPointerMove={(e) => {
                      if (e.buttons === 1) setSidebarWidth(Math.max(260, Math.min(600, e.clientX)))
                    }}
                  />
                </aside>
              ) : (
                <button
                  className="expand-panel"
                  aria-label="Show expressions"
                  onClick={() => setSidebar(true)}
                >
                  <PanelLeftOpen size={20} />
                </button>
              )}
              <Graph
                ref={graph}
                plots={program.plots}
                bounds={workspace.bounds}
                settings={workspace.settings}
                annotations={workspace.annotations}
                onBounds={changeBounds}
                onSettings={changeSettings}
                onAnnotations={changeAnnotations}
              />
            </>
          )}
        </main>
        <footer className="studio-status" aria-label="Workspace status">
          <span>
            <i className="status-dot" /> {workspaceNames[activeMode]}
          </span>
          <span className="status-spacer" />
          {activeMode === 'graph' && (
            <button
              className="angle-button"
              onClick={() => changeSettings({ ...workspace.settings, degrees: !workspace.settings.degrees })}
            >
              {workspace.settings.degrees ? 'Degrees' : 'Radians'} <ChevronDown size={14} />
            </button>
          )}
        </footer>
      </div>
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => void importFile(e.target.files?.[0])}
      />
      {dialog === 'save' && (
        <Modal title="Save graph" onClose={closeDialog}>
          <form
            className="dialog-body"
            onSubmit={(e) => {
              e.preventDefault()
              save()
            }}
          >
            <label>
              Graph name
              <input
                autoFocus
                value={titleDraft}
                maxLength={80}
                onChange={(e) => setTitleDraft(e.target.value)}
              />
            </label>
            <p>Saved graphs are stored in this browser.</p>
            <button className="primary-button" type="submit">
              <Save size={16} /> Save graph
            </button>
          </form>
        </Modal>
      )}
      {dialog === 'library' && (
        <Modal title="Saved graphs" onClose={closeDialog}>
          <div className="dialog-body">
            <div className="library-actions">
              <button className="secondary-button" onClick={() => setDialog('new')}>
                <FilePlus2 size={16} /> New graph
              </button>
              <button
                className="secondary-button"
                disabled={library.length < 2}
                onClick={() => setDialog('scenario')}
              >
                <ChartNoAxesCombined size={16} /> Compare graphs
              </button>
              <button className="secondary-button" onClick={() => file.current?.click()}>
                <ArrowDownToLine size={16} /> Import
              </button>
              <button className="secondary-button" onClick={exportLibrary}>
                <ArrowDownToLine size={16} /> Export library
              </button>
            </div>
            <div className="collection-tools">
              <label>
                Collection
                <select
                  aria-label="Filter saved graphs by collection"
                  value={collectionFilter}
                  onChange={(e) => setCollectionFilter(e.target.value)}
                >
                  <option value="">All collections</option>
                  <option value="__unfiled">Unfiled</option>
                  {collections
                    .slice()
                    .sort()
                    .map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                </select>
              </label>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  addCollection()
                }}
              >
                <input
                  aria-label="New collection name"
                  placeholder="Collection name"
                  maxLength={40}
                  value={collectionDraft}
                  onChange={(e) => setCollectionDraft(e.target.value)}
                />
                <button className="secondary-button" type="submit">
                  Create
                </button>
                {collectionFilter && collectionFilter !== '__unfiled' && (
                  <button className="secondary-button" type="button" onClick={renameCollection}>
                    Rename
                  </button>
                )}
              </form>
              {collectionFilter && collectionFilter !== '__unfiled' && (
                <button className="text-danger" onClick={deleteCollection}>
                  Delete collection
                </button>
              )}
            </div>
            {!library.length && <p>No saved graphs on this device yet.</p>}
            <div className="library-list">
              {library
                .filter(
                  (g) =>
                    !collectionFilter ||
                    (collectionFilter === '__unfiled' ? !g.collection : g.collection === collectionFilter),
                )
                .map((g) => (
                  <div className="library-item" key={g.id}>
                    <button
                      onClick={() => {
                        commit(() => g.workspace)
                        setSavedId(g.id)
                        setActive(g.workspace.rows[0]?.id ?? null)
                        setDialog(null)
                      }}
                    >
                      <strong>{g.workspace.title}</strong>
                      <small>{new Date(g.updated).toLocaleDateString()}</small>
                    </button>
                    <select
                      aria-label={`Collection for ${g.workspace.title}`}
                      value={g.collection ?? ''}
                      onChange={(e) =>
                        updateLibrary(
                          library.map((item) =>
                            item.id === g.id ? { ...item, collection: e.target.value || undefined } : item,
                          ),
                        )
                      }
                    >
                      <option value="">Unfiled</option>
                      {collections
                        .slice()
                        .sort()
                        .map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                    </select>
                    <button
                      className="icon-button"
                      aria-label={`Export ${g.workspace.title}`}
                      title="Export graph"
                      onClick={() =>
                        downloadJson(
                          g.workspace,
                          `${g.workspace.title.replace(/[^\w-]+/g, '-').slice(0, 50) || 'graph'}.json`,
                        )
                      }
                    >
                      <ArrowDownToLine size={16} />
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`Delete ${g.workspace.title}`}
                      onClick={() => {
                        const next = library.filter((x) => x.id !== g.id)
                        if (!updateLibrary(next)) return
                        if (savedId === g.id) setSavedId(null)
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </Modal>
      )}
      {dialog === 'scenario' && (
        <ScenarioCompare
          graphs={library.filter(
            (g) =>
              !collectionFilter ||
              (collectionFilter === '__unfiled' ? !g.collection : g.collection === collectionFilter),
          )}
          onClose={closeDialog}
        />
      )}
      {dialog === 'new' && (
        <Modal title="Start a new graph?" onClose={closeDialog}>
          <div className="dialog-body">
            <p>Your current workspace will be replaced. Save it first if you want to keep it.</p>
            <button
              className="primary-button"
              onClick={() => {
                const w = initialWorkspace()
                w.rows = [newRow('expression', 0)]
                commit(() => w)
                setSavedId(null)
                setActive(w.rows[0].id)
                setDialog(null)
              }}
            >
              New graph
            </button>
          </div>
        </Modal>
      )}
      {dialog === 'share' && (
        <Modal title="Share graph" onClose={closeDialog}>
          <div className="dialog-body">
            <p>Anyone with this link can open a copy of your current graph.</p>
            <input
              aria-label="Graph share link"
              readOnly
              value={shareLink ?? ''}
              onFocus={(e) => e.target.select()}
            />
            {!shareLink && (
              <p className="error-text" role="alert">
                This graph is too large to share by link. Export it as a graph file instead.
              </p>
            )}
            <div className="share-actions">
              <button className="primary-button" disabled={!shareLink} onClick={() => void copyLink()}>
                <Clipboard size={16} /> Copy link
              </button>
              <button className="secondary-button" onClick={exportFile}>
                <ArrowDownToLine size={16} /> Graph file
              </button>
              <button
                className="secondary-button"
                onClick={() => {
                  graph.current?.exportImage()
                  setDialog(null)
                }}
              >
                <ArrowDownToLine size={16} /> PNG
              </button>
            </div>
          </div>
        </Modal>
      )}
      {(dialog === 'lab' ||
        dialog === 'analysis' ||
        dialog === 'graph-analysis' ||
        dialog === 'sensitivity' ||
        dialog === 'root-finding' ||
        dialog === 'continuation' ||
        dialog === 'ode' ||
        dialog === 'stability' ||
        dialog === 'discrete' ||
        dialog === 'pde' ||
        dialog === 'fem' ||
        dialog === 'distribution' ||
        dialog === 'inference' ||
        dialog === 'complex' ||
        dialog === 'real-domain' ||
        dialog === 'matrix' ||
        dialog === 'linear-algebra') && (
        <DeferredScreen onClose={closeDialog}>
          {dialog === 'lab' && (
            <MathLab
              scope={program.scope}
              names={program.names}
              degrees={workspace.settings.degrees}
              onClose={closeDialog}
              onOpenMatrices={() => setDialog('matrix')}
              onInsert={(s) => addRow('expression', s)}
            />
          )}
          {dialog === 'analysis' && (
            <DataAnalysis
              rows={workspace.rows}
              onUpdate={(id, points) => patchRow(id, { points }, 'dataset-' + id)}
              onAdd={addAnalysisRow}
              onClose={closeDialog}
            />
          )}
          {dialog === 'graph-analysis' && <GraphAnalysis plots={program.plots} onClose={closeDialog} />}
          {dialog === 'sensitivity' && <SensitivityWorkspace onClose={closeDialog} />}
          {dialog === 'root-finding' && <RootFindingWorkbench onClose={closeDialog} />}
          {dialog === 'continuation' && <ContinuationWorkbench onClose={closeDialog} />}
          {dialog === 'ode' && <ODEExplorer onClose={closeDialog} />}
          {dialog === 'stability' && <StabilityExplorer onClose={closeDialog} />}
          {dialog === 'discrete' && <DiscreteSystemsExplorer onClose={closeDialog} />}
          {dialog === 'pde' && <PDEExplorer onClose={closeDialog} />}
          {dialog === 'fem' && <FiniteElementExplorer onClose={closeDialog} />}
          {dialog === 'distribution' && <DistributionExplorer onClose={closeDialog} />}
          {dialog === 'inference' && <InferenceWorkspace onClose={closeDialog} />}
          {dialog === 'complex' && <ComplexExplorer onClose={closeDialog} />}
          {dialog === 'real-domain' && <RealDomainInspector onClose={closeDialog} />}
          {dialog === 'matrix' && <MatrixWorkspace onClose={closeDialog} />}
          {dialog === 'linear-algebra' && <LinearAlgebraWorkspace onClose={closeDialog} />}
        </DeferredScreen>
      )}
      {dialog === 'report' && <ScientificReportBuilder workspace={workspace} onClose={closeDialog} />}
      {dialog === 'help' && (
        <Modal title="Calculator guide" onClose={closeDialog} wide>
          <div className="dialog-body guide">
            <p>
              <BookOpen size={18} /> Enter an expression to plot it. Use the colored icon to show or hide a
              graph.
            </p>
            <div className="guide-examples">
              {[
                ['y=sin(x)', 'Function'],
                ['x^2+y^2=9', 'Implicit curve'],
                ['a=2', 'Slider'],
                ['f(x)=x^2', 'Function definition'],
                ['(2,3)', 'Point'],
                ['(cos(t),sin(t))', 'Parametric curve'],
                ['r=2*cos(3*theta)', 'Polar curve'],
                ['y=x^2 { -2<x<2 }', 'Domain restriction'],
              ].map(([s, label]) => (
                <button
                  key={s}
                  onClick={() => {
                    addRow('expression', s)
                    setDialog(null)
                  }}
                >
                  <code>{s}</code>
                  <small>{label}</small>
                </button>
              ))}
            </div>
            <p>
              <Menu size={16} /> Use + to add tables, notes, and folders. Math tools handle calculus, roots,
              matrices, and statistics; Graph analysis finds intercepts, intersections, and extrema estimates.
            </p>
            <button className="secondary-button" onClick={closeDialog}>
              <Check size={16} /> Done
            </button>
          </div>
        </Modal>
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  )
}
export default App
