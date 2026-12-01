import {
  Archive, ArrowLeft, ArrowRight, Check, ChevronDown, ChevronRight, Clock, Download, ExternalLink, GitBranch, GitCommitHorizontal, Github, ShieldCheck,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom'
import { DashboardSkeleton, ErrorState, GraphSkeleton, ProgressBar, ScoreRing } from '../components/ui'
import { PixelMosaic } from '../components/landing/PixelMosaic'
import { useAsync } from '../hooks/useAsync'
import { ApiError, api } from '../services/api'
import { useActiveAnalysis } from '../stores/activeAnalysis'
import type { Analysis, Overview } from '../types/api'
import { formatNumber, timeAgo } from '../utils/format'
import './AnalysisLayout.css'

export interface AnalysisCtx { id: string; analysis: Analysis; overview: Overview }
export const useAnalysis = () => useOutletContext<AnalysisCtx>()

const STAGES: Record<string, string> = {
  queued: 'Waiting in queue',
  fetching: 'Fetching repository',
  scanning: 'Scanning files',
  parsing: 'Parsing source code',
  graph: 'Building dependency graph',
  analytics: 'Computing analytics',
  insights: 'Generating insights',
  saving: 'Saving results',
  completed: 'Done',
}

const mobileTabs = [
  ['', 'Overview'],
  ['graph', 'Graph'],
  ['explorer', 'Explorer'],
  ['dependencies', 'Dependencies'],
  ['analytics', 'Analytics'],
  ['health', 'Health'],
] as const

const EXPORT_ITEMS: { format: 'markdown' | 'json' | 'mermaid' | 'graph'; label: string; desc: string }[] = [
  { format: 'markdown', label: 'Architecture report (.md)', desc: 'Full human-readable markdown summary' },
  { format: 'json', label: 'Analysis bundle (.json)', desc: 'Complete metrics, insights & metadata' },
  { format: 'mermaid', label: 'Mermaid diagram (.mmd)', desc: 'Dependency graph as Mermaid syntax' },
  { format: 'graph', label: 'Graph dataset (.json)', desc: 'Nodes and edges with verification kind' },
]

function ExportMenu({ id }: { id: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="btn h-8 px-2.5 text-xs"
      >
        <Download className="h-3.5 w-3.5 text-muted" />
        <span>Export</span>
        <ChevronDown className={`h-3.5 w-3.5 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          role="menu"
          className="card absolute right-0 top-full z-40 mt-1.5 w-64 p-1.5 shadow-xl"
        >
          {EXPORT_ITEMS.map((item) => (
            <a
              key={item.format}
              role="menuitem"
              href={api.exportUrl(id, item.format)}
              download
              onClick={() => setOpen(false)}
              className="block rounded-md px-2.5 py-2 transition-colors hover:bg-raised"
            >
              <div className="text-xs font-medium text-fg">{item.label}</div>
              <div className="text-[11px] text-muted">{item.desc}</div>
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

function OverviewRepositoryHeader({ id, analysis, overview }: { id: string; analysis: Analysis; overview: Overview }) {
  const location = useLocation()
  const basePath = `/analysis/${id}`
  const isOverview = location.pathname === basePath && !location.hash
  const isStructure = location.pathname.endsWith('/graph') && new URLSearchParams(location.search).get('mode') === 'architecture'
  const isDependencies = location.pathname.endsWith('/dependencies')
  const isInsights = location.hash === '#architecture-insights'
  const SourceIcon = analysis.source_type === 'github' ? Github : Archive

  return (
    <header className="analysis-repository-header">
      <div className="analysis-breadcrumb-bar">
        <Link className="analysis-breadcrumb-back" to="/history" aria-label="Back to analyses" title="Back to analyses">
          <ArrowLeft aria-hidden="true" />
        </Link>
        <Link to="/history">Analyses</Link>
        <ChevronRight aria-hidden="true" />
        <span className="analysis-breadcrumb-current" aria-current="page">{analysis.name}</span>
        <div className="analysis-breadcrumb-actions">
          {analysis.source_type === 'github' && analysis.source.startsWith('https://') && (
            <a className="analysis-header-action" href={analysis.source} target="_blank" rel="noreferrer">
              <Github aria-hidden="true" /><span>GitHub</span>
            </a>
          )}
          <ExportMenu id={id} />
        </div>
      </div>

      <div className="analysis-repository-summary">
        <div className="analysis-mosaic-layer" aria-hidden="true"><PixelMosaic /></div>
        <div className="analysis-repository-main">
          <div className="analysis-source-mark"><SourceIcon aria-hidden="true" /></div>
          <div className="analysis-repository-copy">
            <div className="analysis-repository-title">
              <h1 title={analysis.name}>{analysis.name}</h1>
              <span className="analysis-source-badge">{analysis.source_type === 'github' ? 'GitHub' : 'ZIP archive'}</span>
            </div>
            <div className="analysis-repository-meta">
              <span>{formatNumber(overview.analytics.totals.files)} files</span>
              <span className="analysis-meta-separator">·</span>
              <span>{formatNumber(overview.analytics.totals.lines_of_code)} LOC</span>
              {analysis.branch && <>
                <span className="analysis-meta-separator">·</span>
                <span className="analysis-branch"><GitBranch aria-hidden="true" />{analysis.branch}</span>
              </>}
              {analysis.commit_sha && <>
                <span className="analysis-meta-separator">·</span>
                <code className="analysis-commit"><GitCommitHorizontal aria-hidden="true" />{analysis.commit_sha.slice(0, 7)}</code>
              </>}
              <span className="analysis-meta-separator">·</span>
              <span>Analysed {timeAgo(overview.meta.analyzed_at)}</span>
            </div>
          </div>
        </div>

        <Link className="analysis-health-card" to={`${basePath}/health`} title="View health details">
          <span className="analysis-health-ring"><ScoreRing score={overview.health.score} size={54} stroke={3.5} /></span>
          <span className="analysis-health-copy">
            <span className="analysis-health-label">Health score</span>
            <strong>{overview.health.label ?? 'Health indicators'}</strong>
            <span className="analysis-health-link">View details <ArrowRight aria-hidden="true" /></span>
          </span>
        </Link>
      </div>

      <nav className="analysis-header-tabs" aria-label="Repository overview sections">
        <Link className={isOverview ? 'is-active' : ''} aria-current={isOverview ? 'page' : undefined} to={basePath}>Overview</Link>
        <Link className={isStructure ? 'is-active' : ''} aria-current={isStructure ? 'page' : undefined} to={`${basePath}/graph?mode=architecture`}>Structure</Link>
        <Link className={isDependencies ? 'is-active' : ''} aria-current={isDependencies ? 'page' : undefined} to={`${basePath}/dependencies`}>Dependencies</Link>
        <Link
          className={isInsights ? 'is-active' : ''}
          aria-current={isInsights ? 'location' : undefined}
          to={{ pathname: basePath, hash: '#architecture-insights' }}
        >
          Insights
        </Link>
      </nav>
    </header>
  )
}

export function AnalysisLayout() {
  const { id = '' } = useParams()
  const location = useLocation()
  const isGraphRoute = location.pathname.endsWith('/graph')
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    setAnalysis(null)
    setError(null)
    const poll = async () => {
      try {
        const a = await api.get(id)
        if (stop) return
        setAnalysis(a)
        if (a.status === 'completed') useActiveAnalysis.getState().registerCompletedAnalysis(a)
        if (a.status === 'queued' || a.status === 'running') timer = setTimeout(poll, 1000)
      } catch (e) {
        if (!stop) {
          setError(e instanceof Error ? e.message : 'Failed to load the analysis.')
          if (e instanceof ApiError && e.status === 404) void useActiveAnalysis.getState().refresh()
        }
      }
    }
    void poll()
    return () => { stop = true; clearTimeout(timer) }
  }, [id])

  const done = analysis?.status === 'completed'
  const overview = useAsync(() => (done ? api.overview(id) : Promise.resolve(null)), [id, done])
  const isOverviewRoute = location.pathname === `/analysis/${id}`

  useEffect(() => {
    if (!isOverviewRoute || location.hash !== '#architecture-insights') return
    const frame = requestAnimationFrame(() => {
      document.getElementById('architecture-insights')?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [isOverviewRoute, location.hash])

  if (error) return (
    <div className="p-6">
      <ErrorState message={error} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Link className="btn btn-monochrome text-xs" to="/history">Choose another analysis</Link>
        <Link className="btn text-xs" to="/">New analysis</Link>
      </div>
    </div>
  )
  if (!analysis) {
    return (
      <div className="mx-auto max-w-[1520px] px-4 py-6 sm:px-6">
        {isGraphRoute ? <GraphSkeleton /> : <DashboardSkeleton />}
      </div>
    )
  }
  if (analysis.status === 'failed') {
    return (
      <div className="p-6">
        <ErrorState message={analysis.error ?? 'The analysis failed.'} />
        <div className="mt-4 flex flex-wrap gap-2">
          <Link className="btn btn-monochrome text-xs" to="/history">Choose another analysis</Link>
          <Link className="btn text-xs" to="/">New analysis</Link>
        </div>
      </div>
    )
  }
  if (!done) {
    const orderedStages = ['fetching', 'scanning', 'parsing', 'graph', 'analytics', 'insights', 'saving']
    const activeIdx = orderedStages.indexOf(analysis.stage)
    return (
      <div className="mx-auto mt-16 max-w-lg px-4">
        <div className="card p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted">Static analysis in progress</div>
              <h1 className="mt-0.5 truncate text-lg font-semibold text-fg">{analysis.name}</h1>
            </div>
            <span className="font-mono text-sm font-semibold tabular-nums text-accent">{analysis.progress}%</span>
          </div>
          <div className="mt-4">
            <ProgressBar value={analysis.progress} />
          </div>
          <p className="mt-3 text-xs font-medium text-fg" role="status">
            {STAGES[analysis.stage] ?? analysis.stage}…
          </p>
          <ul className="mt-4 grid grid-cols-2 gap-1.5 border-t border-line pt-4 text-[11px]">
            {orderedStages.map((s, idx) => {
              const past = activeIdx > idx
              const current = activeIdx === idx
              return (
                <li key={s} className={`flex items-center gap-1.5 ${past ? 'text-ok' : current ? 'text-fg font-medium' : 'text-muted/60'}`}>
                  <span className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
                    past ? 'border-ok/40 bg-ok/15' : current ? 'border-accent bg-accent/20' : 'border-line'
                  }`}>
                    {past && <Check className="h-2.5 w-2.5" />}
                  </span>
                  <span>{STAGES[s]}</span>
                </li>
              )
            })}
          </ul>
          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-teal" />
            <span>Large repositories can take a few minutes. You can safely check back from Analyses.</span>
          </p>
        </div>
      </div>
    )
  }
  if (overview.error) return <div className="p-6"><ErrorState message={overview.error} onRetry={overview.reload} /></div>
  if (!overview.data) {
    return (
      <div className="mx-auto max-w-[1520px] px-4 py-6 sm:px-6">
        {isGraphRoute ? <GraphSkeleton /> : <DashboardSkeleton />}
      </div>
    )
  }

  const o = overview.data

  return (
    <div className={`analysis-layout flex min-h-full flex-col${isGraphRoute ? ' is-graph-route' : ''}`}>
      {isGraphRoute ? (
        <header className="border-b border-line bg-panel/60">
          <div className="mx-auto flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-raised text-fg">
                {analysis.source_type === 'github' ? <Github className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-[15px] font-semibold tracking-tight text-fg">{analysis.name}</h1>
                  {analysis.branch && (
                    <span className="inline-flex items-center gap-1 rounded border border-line bg-raised px-1.5 py-0.5 font-mono text-[11px] text-muted">
                      <GitBranch className="h-3 w-3 text-teal" />{analysis.branch}
                    </span>
                  )}
                  {analysis.commit_sha && (
                    <code className="inline-flex items-center gap-1 rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[11px] text-muted">
                      <GitCommitHorizontal className="h-3 w-3" />{analysis.commit_sha.slice(0, 7)}
                    </code>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11px] text-muted">
                  <span>{formatNumber(o.analytics.totals.files)} files</span><span>·</span>
                  <span>{formatNumber(o.analytics.totals.lines_of_code)} LOC</span><span>·</span>
                  <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{timeAgo(o.meta.analyzed_at)}</span>
                </div>
              </div>
            </div>
            <div className="ml-auto flex items-center gap-2.5">
              {o.health.score != null && (
                <Link to={`/analysis/${id}/health`} className="hidden items-center gap-2 rounded-md border border-line bg-bg px-2.5 py-1 transition-colors hover:border-fg/20 sm:inline-flex" title="View health indicators">
                  <ScoreRing score={o.health.score} size={28} stroke={2.5} />
                  <div className="text-left leading-tight"><div className="text-[10px] uppercase tracking-wider text-muted">Health</div><div className="text-[11px] font-medium text-fg">{o.health.label ?? 'Scored'}</div></div>
                </Link>
              )}
              {analysis.source_type === 'github' && analysis.source.startsWith('https://') && (
                <a href={analysis.source} target="_blank" rel="noreferrer" className="btn h-8 px-2.5 text-xs" title="View repository on GitHub">
                  <ExternalLink className="h-3.5 w-3.5 text-muted" /><span className="hidden md:inline">GitHub</span>
                </a>
              )}
              <ExportMenu id={id} />
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto border-t border-line/70 px-4 lg:hidden" aria-label="Analysis sections">
            {mobileTabs.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end={to === ''}
                className={({ isActive }) => `-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium transition-colors ${isActive ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'}`}
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </header>
      ) : (
        <OverviewRepositoryHeader id={id} analysis={analysis} overview={o} />
      )}

      <div className={isGraphRoute ? 'min-h-0 w-full flex-1' : 'mx-auto w-full max-w-[1520px] flex-1 px-4 py-5 sm:px-6'}>
        <Outlet context={{ id, analysis, overview: o } satisfies AnalysisCtx} />
      </div>
    </div>
  )
}
