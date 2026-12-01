import { ExternalLink, Network, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, EdgeBadge, EmptyState, ErrorState, PageLoader, Section, Spinner } from '../components/ui'
import { useAsync, useDebounced } from '../hooks/useAsync'
import { api } from '../services/api'
import { useGraphUi } from '../stores/graph'
import { formatNumber, languageColor } from '../utils/format'
import { useAnalysis } from './AnalysisLayout'

export default function DependenciesPage() {
  const { id, overview } = useAnalysis()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'in_degree' | 'out_degree'>('in_degree')
  const [selected, setSelected] = useState<string | null>(null)
  const dq = useDebounced(q)
  const files = useAsync(() => api.files(id, { q: dq, sort, order: 'desc', limit: 100 }), [id, dq, sort])
  const detail = useAsync(() => (selected ? api.file(id, selected) : Promise.resolve(null)), [id, selected])
  const g = overview.analytics.graph
  const cycles = overview.analytics.circular_dependencies

  if (files.error) return <ErrorState message={files.error} onRetry={files.reload} />

  return (
    <div className="space-y-5">
      {/* Dependency Summary Strip */}
      <div className="surface-group grid grid-cols-2 divide-x divide-y divide-line sm:grid-cols-4 sm:divide-y-0">
        <div className="p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted">Verified edges</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-fg">{formatNumber(g.edges_verified)}</div>
          <div className="mt-0.5 text-xs text-muted">Resolved static imports</div>
        </div>
        <div className="p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted">Inferred edges</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-fg">{formatNumber(g.edges_inferred)}</div>
          <div className="mt-0.5 text-xs text-muted">Heuristic relationships</div>
        </div>
        <div className="p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted">Circular groups</div>
          <div className={`mt-1 text-2xl font-semibold tabular-nums ${g.circular_dependency_groups > 0 ? 'text-bad' : 'text-ok'}`}>
            {formatNumber(g.circular_dependency_groups)}
          </div>
          <div className="mt-0.5 text-xs text-muted">Among verified imports</div>
        </div>
        <div className="p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted">External packages</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-fg">{formatNumber(g.external_package_total)}</div>
          <div className="mt-0.5 text-xs text-muted">Graph density {g.density}</div>
        </div>
      </div>

      {/* Master-detail Explorer */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Section
          title="Files by dependency count"
          noPadding
          action={
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted" />
                <input className="input h-8 w-44 py-1 pl-7 text-xs" placeholder="Filter files…" aria-label="Filter files" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <select className="input h-8 w-auto py-1 text-xs" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort by">
                <option value="in_degree">Most imported</option>
                <option value="out_degree">Most imports</option>
              </select>
            </div>
          }
        >
          {files.loading && !files.data ? (
            <PageLoader />
          ) : (
            <div className="max-h-[500px] overflow-auto">
              <table className="w-full text-[13px]">
                <thead className="sticky top-0 border-b border-line bg-panel">
                  <tr>
                    <th className="th">File</th>
                    <th className="th text-right">In</th>
                    <th className="th text-right">Out</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {files.data?.items.map((f) => (
                    <tr
                      key={f.path}
                      className={`cursor-pointer transition-colors hover:bg-raised/70 ${selected === f.path ? 'bg-accent/10' : ''}`}
                      onClick={() => setSelected(f.path)}
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter') setSelected(f.path) }}
                    >
                      <td className="td flex items-center gap-2 truncate font-mono text-xs" title={f.path}>
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: languageColor(f.language) }} />
                        <span className="truncate">{f.path}</span>
                      </td>
                      <td className="td text-right font-mono text-xs tabular-nums">{f.in_degree}</td>
                      <td className="td text-right font-mono text-xs tabular-nums">{f.out_degree}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {files.data && files.data.total > 100 && (
                <p className="border-t border-line px-3.5 py-2 text-xs text-muted">Showing 100 of {formatNumber(files.data.total)} files.</p>
              )}
            </div>
          )}
        </Section>

        <Section title={selected ?? 'Dependency inspector'} subtitle={selected ? 'Direct internal links and import statements' : undefined}>
          {!selected ? (
            <EmptyState
              title="Select a file"
              description="Choose any row on the left to inspect its incoming dependents, outgoing imports, and raw import statements."
            />
          ) : detail.loading ? (
            <div className="flex justify-center py-12"><Spinner /></div>
          ) : detail.data && (
            <div className="space-y-4 text-[13px]">
              {(['out_deps', 'in_deps'] as const).map((k) => (
                <div key={k}>
                  <h4 className="label">{k === 'out_deps' ? 'Imports' : 'Imported by'} ({detail.data!.info[k].length})</h4>
                  <ul className="max-h-40 space-y-1 overflow-auto font-mono text-xs">
                    {detail.data!.info[k].map((d) => (
                      <li key={d.path} className="flex items-center gap-2">
                        <button className="truncate text-left text-fg/90 hover:text-accent" onClick={() => setSelected(d.path)}>{d.path}</button>
                        <span className="ml-auto shrink-0"><EdgeBadge kind={d.kind} reason={d.reason} /></span>
                      </li>
                    ))}
                    {detail.data!.info[k].length === 0 && <li className="text-muted">None</li>}
                  </ul>
                </div>
              ))}
              <div>
                <h4 className="label">All import statements ({detail.data.info.imports.length})</h4>
                <ul className="max-h-48 space-y-1 overflow-auto rounded-md border border-line bg-bg p-2.5 font-mono text-xs">
                  {detail.data.info.imports.map((i, k) => (
                    <li key={k} className="flex gap-2">
                      <span className="truncate">{i.raw || '.'}</span>
                      <span className="ml-auto shrink-0 text-[11px] text-muted">
                        L{i.line} · {i.external ? (i.stdlib ? 'builtin' : 'external') : i.resolved ? 'internal' : 'unresolved'}
                      </span>
                    </li>
                  ))}
                  {detail.data.info.imports.length === 0 && <li className="text-muted">None</li>}
                </ul>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link className="btn btn-primary text-xs" to={`../explorer?file=${encodeURIComponent(selected)}`}>
                  <ExternalLink className="h-3.5 w-3.5" /> Open in explorer
                </Link>
                <Link
                  className="btn text-xs"
                  to="../graph"
                  onClick={() => useGraphUi.getState().set({ selected, focusMode: true })}
                >
                  <Network className="h-3.5 w-3.5 text-teal" /> Focus in graph
                </Link>
              </div>
            </div>
          )}
        </Section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title={`Circular dependencies (${g.circular_dependency_groups})`} subtitle="Only verified static imports are considered">
          {cycles.length === 0 ? (
            <p className="text-sm text-muted">No circular dependencies detected among verified imports.</p>
          ) : (
            <ul className="space-y-3 text-xs">
              {cycles.map((c, i) => (
                <li key={i} className="rounded-md border border-bad/30 bg-bad/5 p-3">
                  <Badge tone="bad">{c.length} files in cycle</Badge>
                  <ul className="mt-2 space-y-0.5 font-mono text-fg/90">
                    {c.slice(0, 12).map((p) => (
                      <li key={p} className="truncate">
                        <button type="button" onClick={() => setSelected(p)} className="hover:text-accent hover:underline">{p}</button>
                      </li>
                    ))}
                    {c.length > 12 && <li className="text-muted">… {c.length - 12} more</li>}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={`External packages (${g.external_package_total})`} noPadding>
          {g.external_packages.length === 0 ? (
            <p className="p-4 text-sm text-muted">No external packages detected.</p>
          ) : (
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-[13px]">
                <tbody className="divide-y divide-line">
                  {g.external_packages.map((p) => (
                    <tr key={p.name}>
                      <td className="td font-mono text-xs text-fg">{p.name}</td>
                      <td className="td text-right font-mono text-xs tabular-nums text-muted">
                        {p.files} file{p.files > 1 ? 's' : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </div>
  )
}
