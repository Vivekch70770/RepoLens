import { Download, GitBranch } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useOutletContext, useParams } from 'react-router-dom'
import { ErrorState, PageLoader, ProgressBar } from '../components/ui'
import { api } from '../services/api'
import type { Analysis, Overview } from '../types/api'
import { useAsync } from '../hooks/useAsync'

export interface AnalysisCtx { id: string; analysis: Analysis; overview: Overview }
export const useAnalysis = () => useOutletContext<AnalysisCtx>()

const STAGES: Record<string, string> = {
  queued: 'Waiting in queue', fetching: 'Fetching repository', scanning: 'Scanning files', parsing: 'Parsing source code', graph: 'Building dependency graph',
  analytics: 'Computing analytics', insights: 'Generating insights', saving: 'Saving results', completed: 'Done',
}
const tabs = [['', 'Overview'], ['graph', 'Graph'], ['explorer', 'Explorer'], ['dependencies', 'Dependencies'], ['analytics', 'Analytics'], ['health', 'Health']] as const

export function AnalysisLayout() {
  const { id = '' } = useParams()
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    setAnalysis(null); setError(null)
    const poll = async () => {
      try {
        const a = await api.get(id)
        if (stop) return
        setAnalysis(a)
        if (a.status === 'queued' || a.status === 'running') timer = setTimeout(poll, 1000)
      } catch (e) { if (!stop) setError(e instanceof Error ? e.message : 'Failed to load the analysis.') }
    }
    void poll()
    return () => { stop = true; clearTimeout(timer) }
  }, [id])

  const done = analysis?.status === 'completed'
  const overview = useAsync(() => (done ? api.overview(id) : Promise.resolve(null)), [id, done])

  if (error) return <ErrorState message={error} />
  if (!analysis) return <PageLoader label="Loading analysis…" />
  if (analysis.status === 'failed') return <ErrorState message={analysis.error ?? 'The analysis failed.'} />
  if (!done) {
    return (
      <div className="mx-auto mt-24 max-w-md px-4 text-center">
        <h1 className="text-lg font-semibold">{analysis.name}</h1>
        <p className="mb-4 mt-1 text-sm text-muted" role="status">{STAGES[analysis.stage] ?? analysis.stage}… {analysis.progress}%</p>
        <ProgressBar value={analysis.progress} />
        <p className="mt-4 text-xs text-muted">Large repositories can take a few minutes. You can leave this page and come back from Analyses.</p>
      </div>
    )
  }
  if (overview.error) return <ErrorState message={overview.error} onRetry={overview.reload} />
  if (!overview.data) return <PageLoader label="Loading results…" />

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-5">
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-lg font-semibold">{analysis.name}</h1>
        {analysis.branch && <span className="inline-flex items-center gap-1 text-xs text-muted"><GitBranch className="h-3.5 w-3.5" />{analysis.branch}</span>}
        {analysis.commit_sha && <code className="text-xs text-muted">{analysis.commit_sha.slice(0, 7)}</code>}
        <div className="ml-auto flex items-center gap-1 text-xs">
          <Download className="h-3.5 w-3.5 text-muted" aria-hidden />
          {(['markdown', 'json', 'mermaid', 'graph'] as const).map((f) => (
            <a key={f} className="btn btn-ghost px-2 py-1 text-xs" href={api.exportUrl(id, f)} download>{f === 'markdown' ? 'Report .md' : f === 'json' ? 'JSON' : f === 'mermaid' ? 'Mermaid' : 'Graph JSON'}</a>
          ))}
        </div>
      </div>
      <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-line" aria-label="Analysis sections">
        {tabs.map(([to, label]) => (
          <NavLink key={to} to={to} end={to === ''} className={({ isActive }) => `-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-[13px] font-medium ${isActive ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'}`}>{label}</NavLink>
        ))}
      </nav>
      <Outlet context={{ id, analysis, overview: overview.data } satisfies AnalysisCtx} />
    </div>
  )
}
