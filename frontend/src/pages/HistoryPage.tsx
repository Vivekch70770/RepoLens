import { Archive, FolderGit2, Github, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, EmptyState, ErrorState, PageLoader, ScoreRing } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import { useActiveAnalysis } from '../stores/activeAnalysis'
import { useToasts } from '../stores/ui'
import { formatNumber, timeAgo } from '../utils/format'

export default function HistoryPage() {
  const list = useAsync(() => api.list(), [])
  const push = useToasts((s) => s.push)
  const refreshActiveAnalyses = useActiveAnalysis((state) => state.refresh)
  const [query, setQuery] = useState('')
  const active = list.data?.some((a) => a.status === 'queued' || a.status === 'running')

  useEffect(() => {
    if (!active) return
    const t = setInterval(list.reload, 2000)
    return () => clearInterval(t)
  }, [active, list.reload])

  async function remove(id: string, name: string) {
    if (!window.confirm(`Delete the cached analysis of “${name}”? This cannot be undone.`)) return
    try {
      await api.remove(id)
      await refreshActiveAnalyses()
      push('success', 'Analysis deleted.')
      list.reload()
    } catch (e) {
      push('error', e instanceof Error ? e.message : 'Delete failed.')
    }
  }

  if (list.loading && !list.data) return <PageLoader label="Loading analyses…" />
  if (list.error) return <div className="p-6"><ErrorState message={list.error} onRetry={list.reload} /></div>

  const items = list.data ?? []
  const q = query.trim().toLowerCase()
  const filtered = q ? items.filter((a) => a.name.toLowerCase().includes(q) || (a.branch ?? '').toLowerCase().includes(q)) : items

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-fg">Analysis history</h1>
          <p className="mt-0.5 text-xs text-muted">{items.length} cached repositor{items.length === 1 ? 'y' : 'ies'}</p>
        </div>
        <div className="flex items-center gap-2">
          {items.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted" />
              <input
                className="input h-8 w-48 py-1 pl-8 text-xs"
                placeholder="Filter analyses…"
                aria-label="Filter analyses"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          )}
          <Link to="/" className="btn btn-monochrome h-8 px-3 text-xs">
            <Plus className="h-3.5 w-3.5" /> New analysis
          </Link>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<FolderGit2 className="h-5 w-5" />}
            title="No analyses yet"
            description="Analyse a GitHub repository or upload a ZIP archive to inspect its architecture."
            action={<Link className="btn btn-monochrome" to="/">Analyse a repository</Link>}
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState title="No matching analyses" description={`No repositories match “${query}”.`} />
        </div>
      ) : (
        <div className="surface-group divide-y divide-line">
          {filtered.map((a) => {
            const SourceIcon = a.source_type === 'github' ? Github : Archive
            return (
              <div key={a.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-raised/40">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-raised text-muted">
                  <SourceIcon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/analysis/${a.id}`} className="truncate font-mono text-[13px] font-semibold text-fg hover:underline">
                      {a.name}
                    </Link>
                    {a.branch && <Badge>{a.branch}</Badge>}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
                    <span>{timeAgo(a.created_at)}</span>
                    {a.summary && (
                      <>
                        <span>·</span>
                        <span className="font-mono text-[11px]">{formatNumber(a.summary.files)} files</span>
                        <span>·</span>
                        <span className="font-mono text-[11px]">{formatNumber(a.summary.lines_of_code)} LOC</span>
                        {a.summary.top_languages.length > 0 && (
                          <>
                            <span>·</span>
                            <span>{a.summary.top_languages.slice(0, 3).join(', ')}</span>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {a.status === 'completed' && a.summary?.health_score != null && (
                  <div className="hidden sm:block" title={`Health indicators: ${a.summary.health_score}/100`}>
                    <ScoreRing score={a.summary.health_score} size={32} stroke={2.5} />
                  </div>
                )}

                {a.status === 'completed' ? (
                  <Badge tone="ok">completed</Badge>
                ) : a.status === 'failed' ? (
                  <Badge tone="bad" title={a.error ?? ''}>failed</Badge>
                ) : (
                  <Badge tone="accent">{a.status} {a.progress}%</Badge>
                )}

                <button
                  className="btn btn-ghost h-8 px-2 text-muted hover:text-bad"
                  onClick={() => remove(a.id, a.name)}
                  aria-label={`Delete ${a.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
