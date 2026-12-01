import { FolderGit2, Trash2 } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Badge, EmptyState, ErrorState, PageLoader } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import { useToasts } from '../stores/ui'
import { formatNumber, timeAgo } from '../utils/format'

export default function HistoryPage() {
  const list = useAsync(() => api.list(), [])
  const push = useToasts((s) => s.push)
  const active = list.data?.some((a) => a.status === 'queued' || a.status === 'running')
  useEffect(() => { if (!active) return; const t = setInterval(list.reload, 2000); return () => clearInterval(t) }, [active, list.reload])

  async function remove(id: string, name: string) {
    if (!window.confirm(`Delete the cached analysis of “${name}”? This cannot be undone.`)) return
    try { await api.remove(id); push('success', 'Analysis deleted.'); list.reload() } catch (e) { push('error', e instanceof Error ? e.message : 'Delete failed.') }
  }
  if (list.loading && !list.data) return <PageLoader />
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />
  const items = list.data ?? []
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="mb-4 text-lg font-semibold">Analysis history</h1>
      {items.length === 0 ? (
        <div className="card"><EmptyState icon={<FolderGit2 className="h-8 w-8" />} title="No analyses yet" description="Analyse a GitHub repository or upload a ZIP to get started." action={<Link className="btn btn-primary" to="/">Analyse a repository</Link>} /></div>
      ) : (
        <div className="card divide-y divide-line">
          {items.map((a) => (
            <div key={a.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <Link to={`/analysis/${a.id}`} className="truncate font-medium hover:text-accent">{a.name}</Link>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span>{a.source_type === 'github' ? 'GitHub' : 'ZIP upload'}{a.branch ? ` · ${a.branch}` : ''}</span><span>{timeAgo(a.created_at)}</span>
                  {a.summary && <span>{formatNumber(a.summary.files)} files · {formatNumber(a.summary.lines_of_code)} LOC{a.summary.top_languages.length ? ` · ${a.summary.top_languages.slice(0, 3).join(', ')}` : ''}</span>}
                </div>
              </div>
              {a.status === 'completed' ? <Badge tone="ok">completed</Badge> : a.status === 'failed' ? <Badge tone="bad" title={a.error ?? ''}>failed</Badge> : <Badge tone="accent">{a.status} {a.progress}%</Badge>}
              <button className="btn btn-ghost px-2 text-muted hover:text-bad" onClick={() => remove(a.id, a.name)} aria-label={`Delete ${a.name}`}><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
