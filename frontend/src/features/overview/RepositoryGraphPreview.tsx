import { Expand, GitFork, LayoutGrid, Network } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorState } from '../../components/ui'
import { NetworkCanvas } from '../graph/NetworkCanvas'
import { TreemapView } from '../graph/TreemapView'
import { buildView } from '../graph/view'
import { useAsync } from '../../hooks/useAsync'
import { api } from '../../services/api'
import type { GraphData } from '../../types/api'
import type { GraphMode } from '../../stores/graph'

const PREVIEW_NODE_LIMIT = 32

const PREVIEW_MODES: { value: GraphMode; label: string; icon: typeof Network }[] = [
  { value: 'network', label: 'Network', icon: Network },
  { value: 'architecture', label: 'Architecture', icon: GitFork },
  { value: 'treemap', label: 'Treemap', icon: LayoutGrid },
]

function networkSample(data: GraphData): GraphData {
  const nodes = [...data.nodes]
    .sort((a, b) => (b.in_degree + b.out_degree) - (a.in_degree + a.out_degree) || a.label.localeCompare(b.label))
    .slice(0, PREVIEW_NODE_LIMIT)
  const visible = new Set(nodes.map((node) => node.id))
  return {
    ...data,
    nodes,
    edges: data.edges.filter((edge) => visible.has(edge.source) && visible.has(edge.target)),
  }
}

export function RepositoryGraphPreview({ analysisId }: { analysisId: string }) {
  const navigate = useNavigate()
  const [mode, setMode] = useState<GraphMode>('network')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [treemapPath, setTreemapPath] = useState('')
  const graph = useAsync(() => api.graph(analysisId), [analysisId])
  const previewData = useMemo(() => {
    if (!graph.data) return null
    return mode === 'network' ? networkSample(graph.data) : graph.data
  }, [graph.data, mode])
  const view = useMemo(() => {
    if (!previewData || mode === 'treemap') return null
    return buildView(previewData, {
      granularity: mode === 'architecture' ? 'modules' : 'files',
      depth: 2,
      collapsed: [],
      expandedFolders: [],
      showInferred: true,
      hiddenLanguages: [],
      hideTests: false,
      query: '',
    })
  }, [mode, previewData])

  function changeMode(next: GraphMode) {
    setMode(next)
    setSelectedId(null)
    setTreemapPath('')
  }

  return (
    <section className="overview-graph-card" aria-labelledby="overview-graph-title">
      <header className="overview-graph-header">
        <div className="overview-graph-heading">
          <Network aria-hidden="true" />
          <div>
            <h2 id="overview-graph-title">Repository graph</h2>
            <p>Module dependencies and code structure</p>
          </div>
        </div>
        <div className="overview-graph-actions">
          <div className="overview-preview-modes" role="group" aria-label="Repository graph preview view">
            {PREVIEW_MODES.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => changeMode(value)}
              >
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <Link className="overview-open-graph" to={`/analysis/${analysisId}/graph`} aria-label="Open full repository graph" title="Open full repository graph">
            <Expand aria-hidden="true" />
          </Link>
        </div>
      </header>

      <div className="overview-graph-stage">
        {graph.loading && !graph.data ? (
          <div className="overview-graph-message" role="status">Loading repository graph…</div>
        ) : graph.error ? (
          <div className="overview-graph-error">
            <ErrorState message={graph.error} onRetry={graph.reload} />
          </div>
        ) : graph.data && graph.data.nodes.length === 0 ? (
          <div className="overview-graph-message">No dependency nodes were found in this analysis.</div>
        ) : graph.data && mode === 'treemap' ? (
          <div className="overview-graph-canvas" role="group" aria-label="Interactive repository treemap preview">
            <TreemapView
              nodes={graph.data.nodes}
              metric="loc"
              colorBy="language"
              path={treemapPath}
              selectedId={selectedId}
              onPathChange={setTreemapPath}
              onSelectFile={setSelectedId}
            />
          </div>
        ) : view ? (
          <div className="overview-graph-canvas" role="group" aria-label={`${mode === 'network' ? 'Network' : 'Architecture'} dependency graph preview`}>
            <NetworkCanvas
              view={view}
              selectedId={selectedId}
              highlightConnected
              colorBy="monochrome"
              sizeBy="degree"
              onSelect={setSelectedId}
              onDoubleClickNode={() => navigate(`/analysis/${analysisId}/graph`)}
            />
          </div>
        ) : null}
      </div>

      {graph.data && (
        <footer className="overview-graph-footer">
          <span>
            {mode === 'network' && graph.data.nodes.length > PREVIEW_NODE_LIMIT
              ? `Showing ${Math.min(PREVIEW_NODE_LIMIT, graph.data.nodes.length)} most-connected files`
              : `${graph.data.nodes.length} files`}
            {' · '}{previewData?.edges.length ?? 0} dependency links
          </span>
          {graph.data.truncated && (
            <span className="overview-graph-truncated" title="The API returned the most-connected subset for graph rendering">
              Showing the API’s most-connected subset
            </span>
          )}
        </footer>
      )}
    </section>
  )
}
