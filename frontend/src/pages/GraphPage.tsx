import {
  Background, Controls, MarkerType, MiniMap, ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type Node,
} from '@xyflow/react'
import { AlertTriangle, Download, Expand, Minimize, RotateCcw, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EmptyState, ErrorState, PageLoader } from '../components/ui'
import { exportGraphImage, downloadJson } from '../features/graph/exportImage'
import { layoutView, NODE_H, NODE_W } from '../features/graph/layout'
import { NodeSidebar } from '../features/graph/NodeSidebar'
import { RepoNode, type RepoNodeData } from '../features/graph/RepoNode'
import { buildView, connectedTo, foldersOf, type Granularity } from '../features/graph/view'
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
  const [fullscreen, setFullscreen] = useState(false)
  const data = useAsync(() => api.graph(id), [id])
  const query = useDebounced(ui.query, 200)

  useEffect(() => { useGraphUi.getState().reset() }, [id])
  useEffect(() => {
    if (data.data && data.data.nodes.length > 400 && useGraphUi.getState().granularity === 'files') useGraphUi.getState().set({ granularity: 'folders' })
  }, [data.data])
  useEffect(() => {
    const h = () => setFullscreen(document.fullscreenElement === wrapRef.current)
    document.addEventListener('fullscreenchange', h)
    return () => document.removeEventListener('fullscreenchange', h)
  }, [])

  const view = useMemo(() => data.data ? buildView(data.data, {
    granularity: ui.granularity, depth: ui.depth, collapsed: ui.collapsed, showInferred: ui.showInferred,
    hiddenLanguages: ui.languages, hideTests: ui.hideTests, query,
  }) : null, [data.data, ui.granularity, ui.depth, ui.collapsed, ui.showInferred, ui.languages, ui.hideTests, query])

  const capped = useMemo(() => {
    if (!view || view.nodes.length <= MAX_RENDER) return { view, hidden: 0 }
    const nodes = [...view.nodes].sort((a, b) => b.in_degree + b.out_degree - (a.in_degree + a.out_degree)).slice(0, MAX_RENDER)
    const keep = new Set(nodes.map((n) => n.id))
    return { view: { nodes, edges: view.edges.filter((e) => keep.has(e.source) && keep.has(e.target)) }, hidden: view.nodes.length - MAX_RENDER }
  }, [view])

  const positions = useMemo(() => (capped.view ? layoutView(capped.view) : {}), [capped.view])
  const conn = useMemo(() => (capped.view && ui.highlightConnected ? connectedTo(capped.view, ui.selected) : { nodes: new Set<string>(), edges: new Set<string>() }), [capped.view, ui.selected, ui.highlightConnected])
  const selectedNode = capped.view?.nodes.find((n) => n.id === ui.selected || n.members.includes(ui.selected ?? '\0') && n.kind === 'file') ?? null

  const { nodes, edges } = useMemo(() => {
    if (!capped.view) return { nodes: [] as Node[], edges: [] as Edge[] }
    const dimming = ui.highlightConnected && ui.selected !== null
    const ns: Node[] = capped.view.nodes.map((n) => ({
      id: n.id, type: 'repo', position: positions[n.id] ?? { x: 0, y: 0 }, draggable: true, initialWidth: NODE_W, initialHeight: NODE_H,
      data: { label: n.label, kind: n.kind, language: n.language, files: n.files, loc: n.loc, dim: dimming && !conn.nodes.has(n.id), selected: n.id === ui.selected, match: false } satisfies RepoNodeData,
    }))
    const es: Edge[] = capped.view.edges.map((e) => {
      const active = !dimming || conn.edges.has(e.id)
      const color = e.cyclic ? 'rgb(var(--bad))' : e.kind === 'verified' ? 'rgb(var(--accent))' : 'rgb(var(--warn))'
      return {
        id: e.id, source: e.source, target: e.target, animated: false, selectable: false,
        style: { stroke: color, strokeWidth: Math.min(1 + Math.log2(e.weight + 1) * 0.6, 3.5), strokeDasharray: e.kind === 'inferred' ? '5 4' : undefined, opacity: active ? 0.9 : 0.1 },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      }
    })
    return { nodes: ns, edges: es }
  }, [capped.view, positions, conn, ui.selected, ui.highlightConnected])

  useEffect(() => { const t = setTimeout(() => flow.fitView({ padding: 0.15, duration: 200 }), 50); return () => clearTimeout(t) }, [positions, flow])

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
    <div ref={wrapRef} className={`flex gap-3 bg-bg ${fullscreen ? 'h-screen p-3' : 'h-[calc(100vh-190px)] min-h-[480px]'}`}>
      <div className="card relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-2 text-xs">
          <div className="relative"><Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-muted" />
            <input className="input w-48 py-1.5 pl-7 text-xs" placeholder="Search files…" aria-label="Search files in graph" value={ui.query} onChange={(e) => ui.set({ query: e.target.value })} /></div>
          <select className="input w-auto py-1.5 text-xs" aria-label="Granularity" value={ui.granularity} onChange={(e) => ui.set({ granularity: e.target.value as Granularity })}>
            <option value="files">Files</option><option value="folders">Folders</option><option value="modules">Modules</option>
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
          <div className="ml-auto flex items-center gap-1">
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
              onNodeDoubleClick={(_, n) => { if (n.id.startsWith('group:') && ui.granularity === 'files') ui.toggleCollapse(n.id.slice(6)) }}>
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
