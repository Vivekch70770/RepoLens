import {
  Background, Controls, MarkerType, MiniMap, ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type Node,
} from '@xyflow/react'
import { AlertTriangle, Download, Expand, Minimize, RotateCcw, Search, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EmptyState, ErrorState, PageLoader } from '../components/ui'
import { exportGraphImage, downloadJson } from '../features/graph/exportImage'
import { layoutView, NODE_H, NODE_W, type GraphLayout } from '../features/graph/layout'
import { NodeSidebar } from '../features/graph/NodeSidebar'
import { RepoNode, type RepoNodeData } from '../features/graph/RepoNode'
import { buildView, connectedTo, defaultGranularityForNodeCount, focusView, foldersOf, type Granularity } from '../features/graph/view'
import { useAsync, useDebounced } from '../hooks/useAsync'
import { api } from '../services/api'
import { useGraphUi } from '../stores/graph'
import { useToasts } from '../stores/ui'
import { languageColor } from '../utils/format'
import { useAnalysis } from './AnalysisLayout'

const nodeTypes = { repo: RepoNode }
const MAX_RENDER = 600

function GraphInner() {
  const { id } = useAnalysis()
  const ui = useGraphUi()
  const push = useToasts((s) => s.push)
  const flow = useReactFlow()
  const wrapRef = useRef<HTMLDivElement>(null)
  const fittedAnalysis = useRef<string | null>(null)
  const centeredSelection = useRef<string | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const data = useAsync(() => api.graph(id), [id])
  const query = useDebounced(ui.query, 200)

  useEffect(() => { useGraphUi.getState().reset() }, [id])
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

  const view = useMemo(() => data.data ? buildView(data.data, {
    granularity: ui.granularity, depth: ui.depth, collapsed: ui.collapsed, expandedFolders: ui.expandedFolders, showInferred: ui.showInferred,
    hiddenLanguages: ui.languages, hideTests: ui.hideTests, query,
  }) : null, [data.data, ui.granularity, ui.depth, ui.collapsed, ui.expandedFolders, ui.showInferred, ui.languages, ui.hideTests, query])

  const selectedInView = view?.nodes.find((n) => n.id === ui.selected) ?? null
  const focusedView = useMemo(() => (
    view && ui.focusMode && selectedInView?.kind === 'file' ? focusView(view, selectedInView.id) : view
  ), [view, ui.focusMode, selectedInView])

  const capped = useMemo(() => {
    if (!focusedView || focusedView.nodes.length <= MAX_RENDER) return { view: focusedView, hidden: 0 }
    const nodes = [...focusedView.nodes].sort((a, b) =>
      Number(b.id === ui.selected) - Number(a.id === ui.selected) ||
      (b.in_degree + b.out_degree) - (a.in_degree + a.out_degree),
    ).slice(0, MAX_RENDER)
    const keep = new Set(nodes.map((n) => n.id))
    return { view: { nodes, edges: focusedView.edges.filter((e) => keep.has(e.source) && keep.has(e.target)) }, hidden: focusedView.nodes.length - MAX_RENDER }
  }, [focusedView, ui.selected])
  const positions = useMemo(() => (capped.view ? layoutView(capped.view, ui.layout) : {}), [capped.view, ui.layout])
  const conn = useMemo(() => (capped.view && ui.highlightConnected ? connectedTo(capped.view, ui.selected) : { nodes: new Set<string>(), edges: new Set<string>() }), [capped.view, ui.selected, ui.highlightConnected])
  const selectedNode = capped.view?.nodes.find((n) => n.id === ui.selected || n.members.includes(ui.selected ?? '\0') && n.kind === 'file') ?? null

  const { nodes, edges } = useMemo(() => {
    if (!capped.view) return { nodes: [] as Node[], edges: [] as Edge[] }
    const dimming = ui.highlightConnected && ui.selected !== null
    const ns: Node[] = capped.view.nodes.map((n) => ({
      id: n.id, type: 'repo', position: positions[n.id] ?? { x: 0, y: 0 }, draggable: true, initialWidth: NODE_W, initialHeight: NODE_H,
      data: { label: n.label, kind: n.kind, language: n.language, files: n.files, loc: n.loc, dim: dimming && !conn.nodes.has(n.id), selected: n.id === ui.selected, match: false, layout: ui.layout } satisfies RepoNodeData,
    }))
    const es: Edge[] = capped.view.edges.map((e) => {
      const active = !dimming || conn.edges.has(e.id)
      const color = e.cyclic ? 'rgb(var(--bad))' : e.kind === 'verified' ? 'rgb(var(--accent))' : 'rgb(var(--warn))'
      const inferred = e.kinds.includes('inferred')
      return {
        id: e.id, source: e.source, target: e.target, type: 'smoothstep', animated: false, selectable: false,
        style: { stroke: color, strokeWidth: Math.min(1.2 + Math.log2(e.weight + 1) * 0.45, 2.8), strokeDasharray: inferred ? '6 5' : undefined, opacity: active ? 0.72 : 0.08 },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
      }
    })
    return { nodes: ns, edges: es }
  }, [capped.view, positions, conn, ui.selected, ui.highlightConnected, ui.layout])

  useEffect(() => {
    if (data.loading || !data.data || !capped.view?.nodes.length || fittedAnalysis.current === id) return
    const timer = setTimeout(() => {
      flow.fitView({ padding: 0.08, minZoom: 0.72, maxZoom: 1.1, duration: 250 })
      fittedAnalysis.current = id
    }, 50)
    return () => clearTimeout(timer)
  }, [id, data.loading, data.data, capped.view, flow])
  useEffect(() => {
    const selectedId = ui.selected
    if (!selectedId || !capped.view) {
      centeredSelection.current = null
      return
    }
    const selected = capped.view.nodes.find((n) => n.id === selectedId || n.kind === 'file' && n.members.includes(selectedId))
    if (!selected) {
      centeredSelection.current = null
      return
    }
    const position = positions[selected.id]
    if (!position) return
    const centerKey = `${selectedId}:${position.x}:${position.y}`
    if (centeredSelection.current === centerKey) return
    const timer = setTimeout(() => {
      flow.setCenter(position.x + NODE_W / 2, position.y + NODE_H / 2, {
        zoom: Math.min(Math.max(flow.getZoom(), 0.65), 1.4), duration: 220,
      })
      centeredSelection.current = centerKey
    }, 100)
    return () => clearTimeout(timer)
  }, [ui.selected, capped.view, positions, flow])

  if (data.loading) return <PageLoader label="Loading graph…" />
  if (data.error) return <ErrorState message={data.error} onRetry={data.reload} />
  if (!data.data || data.data.nodes.length === 0) {
    return <EmptyState title="No dependency graph" description="No source files with supported import analysis were found in this repository." />
  }
  const languages = [...new Set(data.data.nodes.map((n) => n.language).filter((l): l is string => !!l))].sort()
  const folders = foldersOf(data.data, 1)

  const toggleFullscreen = async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await wrapRef.current?.requestFullscreen() } catch { push('error', 'Fullscreen is not available in this browser.') }
  }
  const doExport = async (format: 'png' | 'svg' | 'json') => {
    try {
      if (format === 'json') downloadJson({ nodes: capped.view?.nodes, edges: capped.view?.edges }, 'repolens-graph-view.json')
      else await exportGraphImage(nodes, format, `repolens-graph.${format}`)
    } catch (e) { push('error', e instanceof Error ? e.message : 'Export failed.') }
  }

  return (
    <div ref={wrapRef} className={`flex gap-3 bg-bg ${fullscreen ? 'h-screen p-3' : 'h-[calc(100dvh-180px)] min-h-[280px]'}`}>
      <div className="card relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-2 text-xs">
          <div className="relative"><Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-muted" />
            <input className="input w-48 py-1.5 pl-7 text-xs" placeholder="Search files…" aria-label="Search files in graph" value={ui.query} onChange={(e) => ui.set({ query: e.target.value })} /></div>
          <select className="input w-auto py-1.5 text-xs" aria-label="Granularity" value={ui.granularity} onChange={(e) => ui.set({ granularity: e.target.value as Granularity })}>
            <option value="files">Files</option><option value="folders">Folders</option><option value="modules">Modules</option>
          </select>
          <select className="input w-auto py-1.5 text-xs" aria-label="Graph layout" value={ui.layout} onChange={(e) => ui.set({ layout: e.target.value as GraphLayout })}>
            <option value="LR">Horizontal</option><option value="TB">Vertical</option><option value="GRID">Grid</option>
          </select>
          {ui.granularity === 'folders' && (
            <label className="flex items-center gap-1">Depth<select className="input w-auto py-1 text-xs" value={ui.depth} onChange={(e) => ui.set({ depth: Number(e.target.value) })}>{[1, 2, 3, 4].map((d) => <option key={d}>{d}</option>)}</select></label>
          )}
          {ui.granularity === 'files' && (
            <>
              <button className="btn px-2 py-1 text-xs" onClick={() => ui.set({ collapsed: folders })}>Collapse folders</button>
              <button className="btn px-2 py-1 text-xs" onClick={() => ui.set({ collapsed: [] })}>Expand all</button>
            </>
          )}
          <label className="flex items-center gap-1"><input type="checkbox" checked={ui.showInferred} onChange={(e) => ui.set({ showInferred: e.target.checked })} />Inferred edges</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={ui.hideTests} onChange={(e) => ui.set({ hideTests: e.target.checked })} />Hide tests</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={ui.highlightConnected} onChange={(e) => ui.set({ highlightConnected: e.target.checked })} />Highlight connected</label>
          <button className="btn px-2 py-1 text-xs" disabled={!ui.focusMode && (!selectedNode || selectedNode.kind !== 'file')} aria-pressed={ui.focusMode}
            onClick={() => ui.set({ focusMode: !ui.focusMode })}>{ui.focusMode ? 'Exit focus' : 'Focus file'}</button>
          <div className="ml-auto flex items-center gap-1">
            <button className="btn btn-ghost px-2 py-1" onClick={() => flow.zoomOut({ duration: 180 })} aria-label="Zoom out" title="Zoom out"><ZoomOut className="h-3.5 w-3.5" /></button>
            <button className="btn btn-ghost px-2 py-1" onClick={() => flow.zoomIn({ duration: 180 })} aria-label="Zoom in" title="Zoom in"><ZoomIn className="h-3.5 w-3.5" /></button>
            <button className="btn px-2 py-1 text-xs" onClick={() => flow.fitView({ padding: 0.18, duration: 300 })}>Fit graph</button>
            <button className="btn px-2 py-1 text-xs" onClick={() => flow.zoomTo(1, { duration: 200 })}>100%</button>
            <button className="btn px-2 py-1 text-xs" onClick={() => doExport('png')}><Download className="h-3.5 w-3.5" />PNG</button>
            <button className="btn px-2 py-1 text-xs" onClick={() => doExport('svg')}>SVG</button>
            <button className="btn px-2 py-1 text-xs" onClick={() => doExport('json')}>JSON</button>
            <button className="btn btn-ghost px-2 py-1" onClick={() => ui.reset()} aria-label="Reset filters" title="Reset filters"><RotateCcw className="h-3.5 w-3.5" /></button>
            <button className="btn btn-ghost px-2 py-1" onClick={toggleFullscreen} aria-label="Toggle fullscreen">{fullscreen ? <Minimize className="h-4 w-4" /> : <Expand className="h-4 w-4" />}</button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-2 py-1.5">
          {languages.map((l) => (
            <button key={l} onClick={() => ui.toggleLanguage(l)} aria-pressed={!ui.languages.includes(l)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] ${ui.languages.includes(l) ? 'border-line text-muted line-through opacity-60' : 'border-line'}`}>
              <span className="h-2 w-2 rounded-full" style={{ background: languageColor(l) }} />{l}</button>
          ))}
          <span className="ml-auto flex items-center gap-3 text-[11px] text-muted">
            <span className="flex items-center gap-1"><svg width="22" height="6"><line x1="0" y1="3" x2="22" y2="3" stroke="rgb(var(--accent))" strokeWidth="2" /></svg>verified</span>
            <span className="flex items-center gap-1"><svg width="22" height="6"><line x1="0" y1="3" x2="22" y2="3" stroke="rgb(var(--warn))" strokeWidth="2" strokeDasharray="4 3" /></svg>inferred</span>
            <span className="flex items-center gap-1"><svg width="22" height="6"><line x1="0" y1="3" x2="22" y2="3" stroke="rgb(var(--bad))" strokeWidth="2" /></svg>circular</span>
            <span>{capped.view?.nodes.length ?? 0} nodes · {capped.view?.edges.length ?? 0} edges</span>
          </span>
        </div>
        {(data.data.truncated || capped.hidden > 0) && (
          <div className="flex items-center gap-2 border-b border-warn/40 bg-warn/5 px-3 py-1.5 text-xs" role="status"><AlertTriangle className="h-3.5 w-3.5 text-warn" />
            {data.data.truncated ? `The server limited this graph to its ${data.data.nodes.length} most connected files (of ${data.data.total_nodes}). ` : ''}
            {capped.hidden > 0 ? `Showing the ${MAX_RENDER} most connected of ${capped.hidden + MAX_RENDER} nodes — switch to Folders or Modules for the full picture.` : ''}</div>
        )}
        <div className="relative min-h-0 flex-1">
          {nodes.length === 0 ? <EmptyState title="No matching nodes" description="Adjust the search or filters." /> : (
            <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} minZoom={0.05} maxZoom={2} nodesConnectable={false} proOptions={{ hideAttribution: true }}
              onNodeClick={(_, n) => ui.set({ selected: n.id })} onPaneClick={() => ui.set({ selected: null })}
              onNodeDoubleClick={(_, n) => {
                if (!n.id.startsWith('group:')) return
                const folder = n.id.slice(6)
                const group = capped.view?.nodes.find((node) => node.id === n.id)
                if (!group || !group.members[0]) return
                if (ui.granularity === 'folders' && group.groupType === 'folder') {
                  ui.toggleExpandedFolder(folder)
                  ui.set({ selected: group.members[0] })
                } else if (ui.granularity === 'files') {
                  ui.toggleCollapse(folder)
                  ui.set({ selected: group.members[0] })
                }
              }}>
              <Background gap={20} color="rgb(var(--line))" />
              <Controls showInteractive={false} />
              <MiniMap pannable zoomable nodeColor={(n) => ((n.data as RepoNodeData).kind === 'group' ? 'rgb(45 212 191)' : languageColor((n.data as RepoNodeData).language))} maskColor="rgb(var(--bg) / 0.6)" nodeStrokeWidth={0} />
            </ReactFlow>
          )}
        </div>
      </div>
      {selectedNode && <NodeSidebar analysisId={id} node={selectedNode} onClose={() => ui.set({ selected: null })} />}
    </div>
  )
}

export default function GraphPage() {
  return <ReactFlowProvider><GraphInner /></ReactFlowProvider>
}
