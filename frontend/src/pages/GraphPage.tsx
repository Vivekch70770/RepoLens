import {
  Background, Controls, MarkerType, MiniMap, ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type Node,
} from '@xyflow/react'
import {
  Activity, AlertTriangle, ArrowRight, Download, Expand, FileCode2, Filter, Focus, GitFork, FolderTree, Layers, LayoutGrid, Minimize,
  PanelRightClose, PanelRightOpen, RotateCcw, Search, Share2, ZoomIn, ZoomOut,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { EmptyState, ErrorState, GraphSkeleton, SegmentedControl } from '../components/ui'
import { downloadJson, exportGraphImage } from '../features/graph/exportImage'
import { moduleClusterKey } from '../features/graph/forceLayout'
import { layoutView, NODE_W, nodeHeightFor, type GraphLayout } from '../features/graph/layout'
import { NetworkCanvas, type NetworkCanvasHandle } from '../features/graph/NetworkCanvas'
import { NodeSidebar } from '../features/graph/NodeSidebar'
import { RepoNode, type RepoNodeData } from '../features/graph/RepoNode'
import { TreemapView, type TreemapViewHandle } from '../features/graph/TreemapView'
import {
  buildView, connectedTo, defaultGranularityForNodeCount, focusView, foldersOf, type Granularity,
} from '../features/graph/view'
import { useAsync, useDebounced } from '../hooks/useAsync'
import { api } from '../services/api'
import {
  useGraphUi, type GraphMode, type NetworkColorBy, type NetworkSizeBy, type TreemapColorBy, type TreemapMetric,
} from '../stores/graph'
import { useToasts, useUi } from '../stores/ui'
import { complexityColor, formatBytes, formatNumber, languageColor } from '../utils/format'
import { useAnalysis } from './AnalysisLayout'

const nodeTypes = { repo: RepoNode }
const MAX_RENDER = 600

const MODE_OPTIONS: { value: GraphMode; label: string; icon: JSX.Element }[] = [
  { value: 'network', label: 'Network', icon: <Share2 className="h-3.5 w-3.5" /> },
  { value: 'architecture', label: 'Architecture', icon: <GitFork className="h-3.5 w-3.5" /> },
  { value: 'treemap', label: 'Treemap', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
]

function GraphInner() {
  const { id, overview } = useAnalysis()
  const location = useLocation()
  const ui = useGraphUi()
  const showInferredByDefault = useUi((s) => s.showInferredByDefault)
  const push = useToasts((s) => s.push)
  const flow = useReactFlow()

  const wrapRef = useRef<HTMLDivElement>(null)
  const networkRef = useRef<NetworkCanvasHandle>(null)
  const treemapRef = useRef<TreemapViewHandle>(null)
  const fittedKey = useRef<string | null>(null)
  const centeredSelection = useRef<string | null>(null)

  const [fullscreen, setFullscreen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false)
  const data = useAsync(() => api.graph(id), [id])
  const query = useDebounced(ui.query, 180)
  const requestedMode = useMemo(() => {
    const mode = new URLSearchParams(location.search).get('mode')
    return mode === 'architecture' || mode === 'treemap' || mode === 'network' ? mode : 'network'
  }, [location.search])

  useEffect(() => {
    useGraphUi.getState().reset()
    useGraphUi.getState().set({
      showInferred: showInferredByDefault,
      mode: requestedMode,
      granularity: requestedMode === 'architecture' ? 'modules' : 'files',
      expandedModules: [],
    })
    fittedKey.current = null
  }, [id, showInferredByDefault, requestedMode])

  useEffect(() => {
    if (data.data && useGraphUi.getState().granularity === 'files') {
      const granularity = defaultGranularityForNodeCount(data.data.nodes.length)
      if (granularity === 'folders') useGraphUi.getState().set({ granularity })
    }
  }, [data.data])

  useEffect(() => {
    const h = () => setFullscreen(document.fullscreenElement === wrapRef.current)
    document.addEventListener('fullscreenchange', h)
    return () => document.removeEventListener('fullscreenchange', h)
  }, [])

  const filteredRawNodes = useMemo(() => {
    if (!data.data) return []
    const hidden = new Set(ui.languages)
    const q = query.trim().toLowerCase()
    return data.data.nodes.filter(
      (n) => !(ui.hideTests && n.is_test) && !(n.language && hidden.has(n.language)) && (!q || n.id.toLowerCase().includes(q)),
    )
  }, [data.data, ui.hideTests, ui.languages, query])

  const view = useMemo(
    () => data.data ? buildView(data.data, {
      granularity: ui.granularity,
      depth: ui.depth,
      collapsed: ui.collapsed,
      expandedFolders: ui.expandedFolders,
      expandedModules: ui.expandedModules,
      showInferred: ui.showInferred,
      hiddenLanguages: ui.languages,
      hideTests: ui.hideTests,
      query,
    }) : null,
    [data.data, ui.granularity, ui.depth, ui.collapsed, ui.expandedFolders, ui.expandedModules, ui.showInferred, ui.languages, ui.hideTests, query],
  )

  const selectedInView = view?.nodes.find((n) => n.id === ui.selected) ?? null
  const focusedView = useMemo(
    () => (view && ui.focusMode && selectedInView?.kind === 'file' ? focusView(view, selectedInView.id) : view),
    [view, ui.focusMode, selectedInView],
  )

  const capped = useMemo(() => {
    if (!focusedView || focusedView.nodes.length <= MAX_RENDER) return { view: focusedView, hidden: 0 }
    const nodes = [...focusedView.nodes].sort((a, b) =>
      Number(b.id === ui.selected) - Number(a.id === ui.selected)
      || (b.in_degree + b.out_degree) - (a.in_degree + a.out_degree),
    ).slice(0, MAX_RENDER)
    const keep = new Set(nodes.map((n) => n.id))
    return {
      view: { nodes, edges: focusedView.edges.filter((e) => keep.has(e.source) && keep.has(e.target)) },
      hidden: focusedView.nodes.length - MAX_RENDER,
    }
  }, [focusedView, ui.selected])

  const positions = useMemo(
    () => (ui.mode === 'architecture' && capped.view ? layoutView(capped.view, ui.layout) : {}),
    [ui.mode, capped.view, ui.layout],
  )

  const conn = useMemo(
    () => (capped.view && ui.highlightConnected ? connectedTo(capped.view, ui.selected) : { nodes: new Set<string>(), edges: new Set<string>() }),
    [capped.view, ui.selected, ui.highlightConnected],
  )

  const selectedNode = useMemo(() => {
    if (!ui.selected) return null
    if (ui.mode === 'treemap' && data.data) {
      const raw = data.data.nodes.find((n) => n.id === ui.selected)
      if (raw) {
        return {
          id: raw.id,
          label: raw.label,
          kind: 'file' as const,
          language: raw.language,
          files: 1,
          loc: raw.loc,
          in_degree: raw.in_degree,
          out_degree: raw.out_degree,
          members: [raw.id],
          path: raw.id,
        }
      }
    }
    return capped.view?.nodes.find((n) => n.id === ui.selected || (n.members.includes(ui.selected ?? '\0') && n.kind === 'file')) ?? null
  }, [ui.selected, ui.mode, data.data, capped.view])

  const handleExpandGroup = useCallback((path: string, groupType?: 'folder' | 'module') => {
    if (groupType === 'module') ui.toggleExpandedModule(path)
    else if (groupType === 'folder' && ui.granularity === 'folders') ui.toggleExpandedFolder(path)
    else if (groupType === 'folder' && ui.granularity === 'files') ui.toggleCollapse(path)
  }, [ui])

  const { nodes, edges } = useMemo(() => {
    if (ui.mode !== 'architecture' || !capped.view) return { nodes: [] as Node[], edges: [] as Edge[] }
    const dimming = ui.highlightConnected && ui.selected !== null
    const ns: Node[] = capped.view.nodes.map((n) => ({
      id: n.id,
      type: 'repo',
      position: positions[n.id] ?? { x: 0, y: 0 },
      draggable: true,
      initialWidth: NODE_W,
      initialHeight: nodeHeightFor(n),
      data: {
        label: n.label,
        path: n.path,
        kind: n.kind,
        groupType: n.groupType,
        language: n.language,
        files: n.files,
        loc: n.loc,
        inDegree: n.in_degree,
        outDegree: n.out_degree,
        members: n.members,
        nodeHeight: nodeHeightFor(n),
        maxComplexity: n.max_complexity,
        languageCounts: n.languageCounts,
        dim: dimming && !conn.nodes.has(n.id),
        selected: n.id === ui.selected,
        match: false,
        layout: ui.layout,
        onExpandGroup: handleExpandGroup,
      } satisfies RepoNodeData,
    }))
    const es: Edge[] = capped.view.edges.map((e) => {
      const active = !dimming || conn.edges.has(e.id)
      const color = e.cyclic ? 'rgb(var(--bad))' : e.kind === 'verified' ? 'rgb(var(--accent))' : 'rgb(var(--warn))'
      const inferred = e.kinds.includes('inferred')
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'smoothstep',
        animated: false,
        selectable: false,
        style: {
          stroke: color,
          strokeWidth: Math.min(1.2 + Math.log2(e.weight + 1) * 0.45, 2.6),
          strokeDasharray: inferred ? '6 5' : undefined,
          opacity: active ? 0.72 : 0.08,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 15, height: 15 },
      }
    })
    return { nodes: ns, edges: es }
  }, [ui.mode, capped.view, positions, conn, ui.selected, ui.highlightConnected, ui.layout, handleExpandGroup])

  // Fit architecture view cleanly on mode/layout/granularity switches without excessive zoom-out
  useEffect(() => {
    if (ui.mode !== 'architecture' || data.loading || !data.data || !capped.view?.nodes.length) return
    const key = `${id}:${ui.layout}:${ui.granularity}:${ui.depth}:${ui.collapsed.join('|')}:${ui.expandedFolders.join('|')}:${ui.expandedModules.join('|')}:${ui.focusMode}`
    if (fittedKey.current === key) return
    const timer = setTimeout(() => {
      flow.fitView({ padding: 0.12, minZoom: 0.12, maxZoom: 1.05, duration: 240 })
      fittedKey.current = key
    }, 60)
    return () => clearTimeout(timer)
  }, [id, ui.mode, ui.layout, ui.granularity, ui.depth, ui.collapsed, ui.expandedFolders, ui.expandedModules, ui.focusMode, data.loading, data.data, capped.view, flow])

  // Center selected node in architecture view
  useEffect(() => {
    if (ui.mode !== 'architecture') return
    const selectedId = ui.selected
    if (!selectedId || !capped.view) {
      centeredSelection.current = null
      return
    }
    const selected = capped.view.nodes.find((n) => n.id === selectedId || n.members.includes(selectedId))
    if (!selected) {
      centeredSelection.current = null
      return
    }
    const position = positions[selected.id]
    if (!position) return
    const centerKey = `${selectedId}:${position.x}:${position.y}`
    if (centeredSelection.current === centerKey) return
    const timer = setTimeout(() => {
      flow.setCenter(position.x + NODE_W / 2, position.y + nodeHeightFor(selected) / 2, {
        zoom: Math.min(Math.max(flow.getZoom(), 0.72), 1.3),
        duration: 220,
      })
      centeredSelection.current = centerKey
    }, 100)
    return () => clearTimeout(timer)
  }, [ui.mode, ui.selected, capped.view, positions, flow])

  const repositoryMetrics = useMemo(() => {
    const directories = new Map<string, { loc: number; size: number }>()
    const modules = new Set<string>()
    let loc = 0
    let size = 0
    for (const node of filteredRawNodes) {
      loc += node.loc
      size += node.size
      modules.add(moduleClusterKey(node.module, node.folder))
      const parts = node.folder.split('/').filter(Boolean)
      for (let index = 1; index <= parts.length; index++) {
        const path = parts.slice(0, index).join('/')
        const value = directories.get(path) ?? { loc: 0, size: 0 }
        value.loc += node.loc
        value.size += node.size
        directories.set(path, value)
      }
    }
    const metricTotal = ui.treemapMetric === 'size' ? size : loc
    const largest = [...directories.entries()].sort((a, b) =>
      (ui.treemapMetric === 'size' ? b[1].size - a[1].size : b[1].loc - a[1].loc),
    )[0]
    return {
      files: filteredRawNodes.length,
      loc,
      modules: modules.size,
      directories: directories.size,
      largestDirectory: largest?.[0] ?? '—',
      largestShare: largest && metricTotal > 0
        ? Math.round(((ui.treemapMetric === 'size' ? largest[1].size : largest[1].loc) / metricTotal) * 100)
        : 0,
      largestValue: largest
        ? ui.treemapMetric === 'size' ? largest[1].size : largest[1].loc
        : 0,
    }
  }, [filteredRawNodes, ui.treemapMetric])

  if (data.loading) return <GraphSkeleton />
  if (data.error) return <ErrorState message={data.error} onRetry={data.reload} />
  if (!data.data || data.data.nodes.length === 0) {
    return <EmptyState title="No dependency graph" description="No source files with supported import analysis were found in this repository." />
  }

  const languages = [...new Set(data.data.nodes.map((n) => n.language).filter((l): l is string => !!l))].sort()
  const folders = foldersOf(data.data, 1)
  const clusterCount = new Set(data.data.nodes.map((node) => moduleClusterKey(node.module, node.folder))).size

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await wrapRef.current?.requestFullscreen()
    } catch {
      push('error', 'Fullscreen is not available in this browser.')
    }
  }

  const doExport = async (format: 'png' | 'svg' | 'json') => {
    try {
      if (ui.mode === 'network') {
        if (format === 'json') downloadJson({ nodes: capped.view?.nodes, edges: capped.view?.edges }, 'repolens-network.json')
        else if (format === 'png') networkRef.current?.exportPng('repolens-network.png')
        else networkRef.current?.exportSvg('repolens-network.svg')
      } else if (ui.mode === 'treemap') {
        if (format === 'json') treemapRef.current?.exportJson('repolens-treemap.json')
        else if (format === 'png') await treemapRef.current?.exportPng('repolens-treemap.png')
        else treemapRef.current?.exportSvg('repolens-treemap.svg')
      } else {
        if (format === 'json') downloadJson({ nodes: capped.view?.nodes, edges: capped.view?.edges }, 'repolens-architecture.json')
        else await exportGraphImage(nodes, format, `repolens-architecture.${format}`)
      }
    } catch (e) {
      push('error', e instanceof Error ? e.message : 'Export failed.')
    }
  }

  const handleGroupOrFileDoubleClick = (nodeId: string) => {
    if (nodeId.startsWith('group:')) {
      const group = capped.view?.nodes.find((node) => node.id === nodeId)
      if (!group) return
      if (group.groupType === 'module') {
        ui.toggleExpandedModule(group.path)
        if (group.members[0]) ui.set({ selected: group.members[0], focusMode: false })
      } else if (group.groupType === 'folder' && ui.granularity === 'folders') {
        ui.toggleExpandedFolder(group.path)
        if (group.members[0]) ui.set({ selected: group.members[0] })
      } else if (group.groupType === 'folder' && ui.granularity === 'files') {
        ui.toggleCollapse(group.path)
        if (group.members[0]) ui.set({ selected: group.members[0] })
      }
      return
    }
    ui.set({ selected: nodeId, focusMode: !ui.focusMode })
  }

  return (
    <div ref={wrapRef} className={`flex flex-col bg-bg ${fullscreen ? 'h-screen' : 'h-[calc(100dvh-62px)] min-h-[480px]'}`}>
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-panel/70 px-3 py-2 text-xs">
          <SegmentedControl
            ariaLabel="Visualization mode"
            value={ui.mode}
            onChange={(mode) => {
              if (mode === 'architecture') {
                ui.set({ mode, granularity: 'modules', expandedModules: [], selected: null, focusMode: false })
              } else if (mode === 'network') {
                ui.set({
                  mode,
                  granularity: defaultGranularityForNodeCount(data.data?.nodes.length ?? 0),
                  expandedModules: [],
                  focusMode: false,
                })
              } else {
                ui.set({ mode, focusMode: false })
              }
            }}
            options={MODE_OPTIONS}
          />

          <div className="relative ml-1">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted" />
            <input
              className="input h-8 w-44 py-1 pl-8 text-xs sm:w-52"
              placeholder="Filter files…"
              aria-label="Search files in graph"
              value={ui.query}
              onChange={(e) => ui.set({ query: e.target.value })}
            />
          </div>

          {ui.mode !== 'treemap' && (
            <select
              className="input h-8 w-auto py-1 text-xs"
              aria-label="Granularity"
              value={ui.granularity}
              onChange={(e) => ui.set({ granularity: e.target.value as Granularity })}
            >
              <option value="files">Files</option>
              <option value="folders">Folders</option>
              <option value="modules">Modules</option>
            </select>
          )}

          {ui.mode === 'network' && (
            <>
              <select
                className="input h-8 w-auto py-1 text-xs"
                aria-label="Color nodes by"
                value={ui.networkColorBy}
                onChange={(e) => ui.set({ networkColorBy: e.target.value as NetworkColorBy })}
              >
                <option value="monochrome">Color: Monochrome</option>
                <option value="language">Color: Language</option>
                <option value="module">Color: Module</option>
              </select>
              <select
                className="input h-8 w-auto py-1 text-xs"
                aria-label="Size nodes by"
                value={ui.networkSizeBy}
                onChange={(e) => ui.set({ networkSizeBy: e.target.value as NetworkSizeBy })}
              >
                <option value="degree">Size: Connections</option>
                <option value="loc">Size: Lines of code</option>
              </select>
            </>
          )}

          {ui.mode === 'architecture' && (
            <>
              <select
                className="input h-8 w-auto py-1 text-xs"
                aria-label="Graph layout"
                value={ui.layout}
                onChange={(e) => {
                  fittedKey.current = null
                  ui.set({ layout: e.target.value as GraphLayout })
                }}
              >
                <option value="LR">Left → Right</option>
                  <option value="TB">Top → Bottom</option>
                  <option value="GRID">Balanced Grid</option>
              </select>
              {ui.granularity === 'folders' && (
                <label className="flex items-center gap-1.5 text-muted">
                  <span>Depth</span>
                  <select className="input h-8 w-auto py-1 text-xs text-fg" value={ui.depth} onChange={(e) => ui.set({ depth: Number(e.target.value) })}>
                    {[1, 2, 3, 4].map((d) => <option key={d}>{d}</option>)}
                  </select>
                </label>
              )}
              {ui.granularity === 'files' && folders.length > 0 && (
                <div className="hidden items-center gap-1 xl:flex">
                  <button type="button" className="btn h-8 px-2 text-xs" onClick={() => ui.set({ collapsed: folders })}>Collapse</button>
                  <button type="button" className="btn h-8 px-2 text-xs" onClick={() => ui.set({ collapsed: [] })}>Expand</button>
                </div>
              )}
              {ui.granularity === 'modules' && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="btn h-8 px-2 text-xs"
                    onClick={() => ui.set({ expandedModules: [] })}
                    disabled={ui.expandedModules.length === 0}
                  >
                    Collapse all
                  </button>
                  <button
                    type="button"
                    className="btn h-8 px-2 text-xs"
                    onClick={() => ui.set({
                      expandedModules: [...new Set(filteredRawNodes.map((node) => moduleClusterKey(node.module, node.folder)))],
                    })}
                    disabled={ui.expandedModules.length >= new Set(filteredRawNodes.map((node) => moduleClusterKey(node.module, node.folder))).size}
                  >
                    Expand all
                  </button>
                </div>
              )}
            </>
          )}

          {ui.mode === 'treemap' && (
            <>
              <select
                className="input h-8 w-auto py-1 text-xs"
                aria-label="Size metric"
                value={ui.treemapMetric}
                onChange={(e) => ui.set({ treemapMetric: e.target.value as TreemapMetric })}
              >
                <option value="loc">Size: Lines of code</option>
                <option value="size">Size: File bytes</option>
              </select>
              <select
                className="input h-8 w-auto py-1 text-xs"
                aria-label="Treemap coloring"
                value={ui.treemapColorBy}
                onChange={(e) => ui.set({ treemapColorBy: e.target.value as TreemapColorBy })}
              >
                <option value="monochrome">Color: Monochrome</option>
                <option value="language">Color: Language</option>
                <option value="complexity">Color: Complexity</option>
              </select>
            </>
          )}

          {ui.mode !== 'treemap' && (
            <button
              type="button"
              className={`btn h-8 px-2.5 text-xs ${ui.focusMode ? 'btn-primary' : ''}`}
              disabled={!ui.focusMode && (!selectedNode || selectedNode.kind !== 'file')}
              aria-pressed={ui.focusMode}
              onClick={() => ui.set({ focusMode: !ui.focusMode })}
              title="Isolate selected file and its direct dependencies"
            >
              <Focus className="h-3.5 w-3.5" />
              <span>{ui.focusMode ? 'Exit focus' : 'Focus'}</span>
            </button>
          )}

          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              className={`btn h-8 px-2.5 text-xs ${filtersOpen || ui.languages.length > 0 || ui.hideTests || !ui.showInferred ? 'border-accent/50 text-fg' : ''}`}
            >
              <Filter className="h-3.5 w-3.5 text-muted" />
              <span>Filters</span>
            </button>

            {ui.mode === 'architecture' && (
              <div className="hidden items-center gap-0.5 sm:flex">
                <button type="button" className="btn btn-ghost h-8 px-2" onClick={() => flow.zoomOut({ duration: 180 })} aria-label="Zoom out" title="Zoom out"><ZoomOut className="h-3.5 w-3.5" /></button>
                <button type="button" className="btn btn-ghost h-8 px-2" onClick={() => flow.zoomIn({ duration: 180 })} aria-label="Zoom in" title="Zoom in"><ZoomIn className="h-3.5 w-3.5" /></button>
                <button type="button" className="btn h-8 px-2 text-xs" onClick={() => flow.fitView({ padding: 0.14, minZoom: 0.12, maxZoom: 1.1, duration: 280 })}>Fit</button>
              </div>
            )}

            <div className="hidden items-center gap-1 md:flex">
              <button type="button" className="btn h-8 px-2 text-xs" onClick={() => doExport('png')} title="Export PNG"><Download className="h-3.5 w-3.5 text-muted" />PNG</button>
              <button type="button" className="btn h-8 px-2 text-xs" onClick={() => doExport('svg')} title="Export SVG">SVG</button>
              <button type="button" className="btn h-8 px-2 text-xs" onClick={() => doExport('json')} title="Export JSON">JSON</button>
            </div>

            <button
              type="button"
              className="btn btn-ghost h-8 px-2"
              onClick={() => {
                fittedKey.current = null
                ui.reset()
                ui.set({ showInferred: showInferredByDefault })
              }}
              aria-label="Reset filters"
              title="Reset filters"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button type="button" className="btn btn-ghost h-8 px-2" onClick={toggleFullscreen} aria-label="Toggle fullscreen" title="Toggle fullscreen">
              {fullscreen ? <Minimize className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
            </button>
            {selectedNode && (
              <button
                type="button"
                className="btn btn-ghost h-8 px-2"
                onClick={() => setInspectorCollapsed((v) => !v)}
                aria-label={inspectorCollapsed ? 'Show details panel' : 'Collapse details panel'}
                title={inspectorCollapsed ? 'Show details panel' : 'Collapse details panel'}
              >
                {inspectorCollapsed ? <PanelRightOpen className="h-4 w-4 text-accent" /> : <PanelRightClose className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Filter & Legend Strip */}
        <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-bg/60 px-3 py-1.5 text-[11px] ${filtersOpen ? '' : 'hidden sm:flex'}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            {languages.map((l) => {
              const hidden = ui.languages.includes(l)
              return (
                <button
                  key={l}
                  type="button"
                  onClick={() => ui.toggleLanguage(l)}
                  aria-pressed={!hidden}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 transition-all ${
                    hidden
                      ? 'border-line bg-transparent text-muted line-through opacity-50'
                      : 'border-line bg-panel text-fg hover:border-fg/25'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: languageColor(l) }} />
                  <span>{l}</span>
                </button>
              )
            })}
          </div>

          {ui.mode !== 'treemap' && (
            <div className="flex flex-wrap items-center gap-3 text-muted">
              <label className="inline-flex cursor-pointer items-center gap-1.5 hover:text-fg">
                <input type="checkbox" className="accent-accent" checked={ui.showInferred} onChange={(e) => ui.set({ showInferred: e.target.checked })} />
                <span>Inferred edges</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 hover:text-fg">
                <input type="checkbox" className="accent-accent" checked={ui.hideTests} onChange={(e) => ui.set({ hideTests: e.target.checked })} />
                <span>Hide tests</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 hover:text-fg">
                <input type="checkbox" className="accent-accent" checked={ui.highlightConnected} onChange={(e) => ui.set({ highlightConnected: e.target.checked })} />
                <span>Highlight connected</span>
              </label>
            </div>
          )}

          {ui.mode === 'treemap' && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted hover:text-fg">
              <input type="checkbox" className="accent-accent" checked={ui.hideTests} onChange={(e) => ui.set({ hideTests: e.target.checked })} />
              <span>Hide tests</span>
            </label>
          )}

          {ui.mode === 'architecture' && (
            <span className="hidden text-[10px] text-muted xl:inline">
              Static imports only · arrows point to imported modules, not runtime flow
            </span>
          )}
          <div className="ml-auto flex items-center gap-3 text-muted">
            {ui.mode === 'treemap' && ui.treemapColorBy === 'complexity' ? (
              <span className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: complexityColor(2) }} />CC ≤5</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: complexityColor(8) }} />6–10</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: complexityColor(15) }} />11–20</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: complexityColor(25) }} />&gt;20</span>
              </span>
            ) : ui.mode !== 'treemap' && (
              <>
                <span className="flex items-center gap-1"><svg width="18" height="6"><line x1="0" y1="3" x2="18" y2="3" stroke={ui.mode === 'network' ? 'rgb(var(--fg))' : 'rgb(var(--accent))'} strokeWidth="2" /></svg>verified</span>
                <span className="flex items-center gap-1"><svg width="18" height="6"><line x1="0" y1="3" x2="18" y2="3" stroke={ui.mode === 'network' ? 'rgb(var(--muted))' : 'rgb(var(--warn))'} strokeWidth="2" strokeDasharray="4 3" /></svg>inferred</span>
                <span className="flex items-center gap-1"><svg width="18" height="6"><line x1="0" y1="3" x2="18" y2="3" stroke={ui.mode === 'network' ? 'rgb(var(--fg))' : 'rgb(var(--bad))'} strokeWidth="2.5" /></svg>circular</span>
              </>
            )}
            <span className="font-mono tabular-nums">
              {ui.mode === 'treemap'
                ? `${filteredRawNodes.length} files`
                : `${capped.view?.nodes.length ?? 0} nodes · ${capped.view?.edges.length ?? 0} edges`}
            </span>
          </div>
        </div>

        {(data.data.truncated || (ui.mode !== 'treemap' && capped.hidden > 0)) && (
          <div className="flex items-center gap-2 border-b border-warn/40 bg-warn/5 px-3 py-1.5 text-xs" role="status">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warn" />
            <span>
              {data.data.truncated ? `Graph capped by server to its ${data.data.nodes.length} most connected files (of ${data.data.total_nodes}). ` : ''}
              {ui.mode !== 'treemap' && capped.hidden > 0 ? `Showing the ${MAX_RENDER} most connected of ${capped.hidden + MAX_RENDER} nodes — switch to Folders or Modules for the full picture.` : ''}
            </span>
          </div>
        )}

        {/* Active Canvas */}
        <div className="relative min-h-0 flex-1">
          {ui.mode === 'treemap' ? (
            filteredRawNodes.length === 0 ? (
              <EmptyState title="No matching files" description="Adjust the search or language filters." />
            ) : (
              <TreemapView
                ref={treemapRef}
                nodes={filteredRawNodes}
                metric={ui.treemapMetric}
                colorBy={ui.treemapColorBy}
                path={ui.treemapPath}
                selectedId={ui.selected}
                onPathChange={(p) => ui.set({ treemapPath: p, selected: null })}
                onSelectFile={(fid) => ui.set({ selected: fid })}
              />
            )
          ) : !capped.view || capped.view.nodes.length === 0 ? (
            <EmptyState title="No matching nodes" description="Adjust the search or filters." />
          ) : ui.mode === 'network' ? (
            <NetworkCanvas
              ref={networkRef}
              view={capped.view}
              selectedId={ui.selected}
              highlightConnected={ui.highlightConnected}
              colorBy={ui.networkColorBy}
              sizeBy={ui.networkSizeBy}
              onSelect={(nid) => ui.set({ selected: nid })}
              onDoubleClickNode={handleGroupOrFileDoubleClick}
              showLegend
            />
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              minZoom={0.12}
              maxZoom={2}
              nodesConnectable={false}
              onNodeClick={(_, n) => ui.set({ selected: n.id })}
              onPaneClick={() => ui.set({ selected: null })}
              onNodeDoubleClick={(_, n) => handleGroupOrFileDoubleClick(n.id)}
            >
              <Background gap={22} size={1} color="rgb(var(--line))" />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(n) => ((n.data as RepoNodeData).kind === 'group' ? 'rgb(45 212 191)' : languageColor((n.data as RepoNodeData).language))}
                maskColor="rgb(var(--bg) / 0.65)"
                nodeStrokeWidth={0}
              />
            </ReactFlow>
          )}

          {selectedNode && ui.mode !== 'treemap' && !inspectorCollapsed && (
            <div
              className="absolute inset-y-3 right-3 z-20"
              style={{ width: 'min(336px, calc(100% - 1.5rem))' }}
            >
              <NodeSidebar
                analysisId={id}
                node={selectedNode}
                onClose={() => ui.set({ selected: null })}
                floating
              />
            </div>
          )}
        </div>
      </div>

      {ui.mode === 'network' && (
        <section
          className="grid shrink-0 grid-cols-2 items-center gap-y-2 border-t border-line bg-panel/70 px-3 py-2 sm:grid-cols-4 sm:px-5 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
          aria-label="Repository graph statistics"
        >
          {[
            { label: 'Clusters', value: formatNumber(clusterCount), detail: 'Modules represented', icon: GitFork },
            { label: 'Dependencies', value: formatNumber(overview.analytics.graph.edges_verified), detail: 'Verified imports', icon: Layers },
            { label: 'Cycles', value: formatNumber(overview.analytics.graph.circular_dependency_groups), detail: 'Circular dependencies', icon: RotateCcw },
            { label: 'Complexity', value: overview.analytics.complexity.average == null ? '—' : overview.analytics.complexity.average.toFixed(2), detail: 'Average complexity', icon: Activity },
          ].map(({ label, value, detail, icon: Icon }) => (
            <div key={label} className="flex min-w-0 items-center gap-2.5 border-r border-line px-2 last:border-r-0">
              <Icon className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold tabular-nums text-fg">
                  <span>{value}</span><span className="ml-1.5 font-normal uppercase tracking-wide text-muted">{label}</span>
                </p>
                <p className="truncate text-[10px] text-muted">{detail}</p>
              </div>
            </div>
          ))}
          <Link
            to={{ pathname: `/analysis/${id}`, hash: '#architecture-insights' }}
            className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-md border border-line bg-raised px-3 py-2 text-[11px] font-medium text-fg transition-colors hover:border-fg/25 hover:bg-raised/80 sm:col-span-4 lg:col-span-1"
          >
            View insights <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </section>
      )}
      {ui.mode !== 'network' && (
        <section
          className="grid shrink-0 grid-cols-2 items-center gap-y-2 border-t border-line bg-panel/70 px-3 py-2 sm:grid-cols-4 sm:px-5 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
          aria-label={ui.mode === 'architecture' ? 'Architecture repository statistics' : 'Treemap repository statistics'}
        >
          {(ui.mode === 'architecture'
            ? [
              { label: 'Modules', value: formatNumber(repositoryMetrics.modules), detail: 'Detected repository modules', icon: GitFork },
              { label: 'Relationships', value: formatNumber(capped.view?.edges.length ?? 0), detail: 'Visible static import links', icon: Share2 },
              { label: 'Files', value: formatNumber(repositoryMetrics.files), detail: 'Files included in view', icon: FileCode2 },
              { label: 'LOC', value: formatNumber(repositoryMetrics.loc), detail: 'Analyzed lines of code', icon: Layers },
            ]
            : [
              { label: 'Files', value: formatNumber(repositoryMetrics.files), detail: 'Included in view', icon: FileCode2 },
              { label: 'LOC', value: formatNumber(repositoryMetrics.loc), detail: 'Analyzed lines of code', icon: Layers },
              { label: 'Directories', value: formatNumber(repositoryMetrics.directories), detail: 'Nested repository folders', icon: FolderTree },
              {
                label: 'Largest directory',
                value: `${repositoryMetrics.largestShare}%`,
                detail: `${repositoryMetrics.largestDirectory} · ${ui.treemapMetric === 'size' ? formatBytes(repositoryMetrics.largestValue) : `${formatNumber(repositoryMetrics.largestValue)} LOC`}`,
                icon: Activity,
              },
            ]
          ).map(({ label, value, detail, icon: Icon }) => (
            <div key={label} className="flex min-w-0 items-center gap-2.5 border-r border-line px-2 last:border-r-0">
              <Icon className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold tabular-nums text-fg">
                  <span>{value}</span><span className="ml-1.5 font-normal uppercase tracking-wide text-muted">{label}</span>
                </p>
                <p className="truncate text-[10px] text-muted">{detail}</p>
              </div>
            </div>
          ))}
          <Link
            to={{ pathname: `/analysis/${id}`, hash: '#architecture-insights' }}
            className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-md border border-line bg-raised px-3 py-2 text-[11px] font-medium text-fg transition-colors hover:border-fg/25 hover:bg-raised/80 sm:col-span-4 lg:col-span-1"
          >
            View insights <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </section>
      )}
    </div>
  )
}

export default function GraphPage() {
  return (
    <ReactFlowProvider>
      <GraphInner />
    </ReactFlowProvider>
  )
}
