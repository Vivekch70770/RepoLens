import { Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, EdgeBadge, ErrorState, PageLoader, Section, Spinner } from '../components/ui'
import { useAsync, useDebounced } from '../hooks/useAsync'
import { api } from '../services/api'
import { formatNumber } from '../utils/format'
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
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Section title="Files by dependency count" action={
          <div className="flex items-center gap-2"><div className="relative"><Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-muted" />
            <input className="input w-44 py-1.5 pl-7 text-xs" placeholder="Filter…" aria-label="Filter files" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <select className="input w-auto py-1.5 text-xs" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort by">
              <option value="in_degree">Most imported</option><option value="out_degree">Most imports</option></select></div>}>
          {files.loading && !files.data ? <PageLoader /> : (
            <div className="max-h-[520px] overflow-auto">
              <table className="w-full text-[13px]"><thead className="sticky top-0 bg-panel"><tr><th className="th">File</th><th className="th text-right">In</th><th className="th text-right">Out</th></tr></thead>
                <tbody>{files.data?.items.map((f) => (
                  <tr key={f.path} className={`cursor-pointer border-t border-line hover:bg-raised ${selected === f.path ? 'bg-accent/10' : ''}`} onClick={() => setSelected(f.path)} tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter') setSelected(f.path) }}>
                    <td className="td truncate font-mono text-xs" title={f.path}>{f.path}</td><td className="td text-right tabular-nums">{f.in_degree}</td><td className="td text-right tabular-nums">{f.out_degree}</td></tr>
                ))}</tbody></table>
              {files.data && files.data.total > 100 && <p className="p-2 text-xs text-muted">Showing 100 of {formatNumber(files.data.total)} files.</p>}
            </div>
          )}
        </Section>
        <Section title={selected ?? 'Select a file'}>
          {!selected ? <p className="text-muted">Pick a file to see what it imports and what imports it.</p> : detail.loading ? <Spinner /> : detail.data && (
            <div className="space-y-4 text-[13px]">
              {(['out_deps', 'in_deps'] as const).map((k) => (
                <div key={k}><h4 className="label">{k === 'out_deps' ? 'Imports' : 'Imported by'} ({detail.data!.info[k].length})</h4>
                  <ul className="font-mono text-xs">{detail.data!.info[k].map((d) => (
                    <li key={d.path} className="flex items-center gap-2 py-0.5"><button className="truncate text-left hover:text-accent" onClick={() => setSelected(d.path)}>{d.path}</button><span className="ml-auto"><EdgeBadge kind={d.kind} reason={d.reason} /></span></li>
                  ))}{detail.data!.info[k].length === 0 && <li className="text-muted">None</li>}</ul></div>
              ))}
              <div><h4 className="label">All import statements</h4>
                <ul className="max-h-48 overflow-auto font-mono text-xs">{detail.data.info.imports.map((i, k) => (
                  <li key={k} className="flex gap-2 py-0.5"><span className="truncate">{i.raw || '.'}</span><span className="ml-auto shrink-0 text-muted">L{i.line} · {i.external ? (i.stdlib ? 'builtin' : 'external') : i.resolved ? 'internal' : 'unresolved'}</span></li>
                ))}</ul></div>
              <Link className="btn" to={`../explorer?file=${encodeURIComponent(selected)}`}>Open in explorer</Link>
            </div>
          )}
        </Section>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title={`Circular dependencies (${g.circular_dependency_groups})`}>
          {cycles.length === 0 ? <p className="text-muted">No circular dependencies among verified imports.</p> : (
            <ul className="space-y-3 text-xs">{cycles.map((c, i) => (
              <li key={i} className="rounded-md border border-bad/30 p-2"><Badge tone="bad">{c.length} files</Badge><ul className="mt-1.5 font-mono">{c.slice(0, 12).map((p) => <li key={p} className="truncate">{p}</li>)}{c.length > 12 && <li className="text-muted">… {c.length - 12} more</li>}</ul></li>
            ))}</ul>
          )}
          <p className="mt-3 text-xs text-muted">Only verified imports are considered. Inferred relationships never create cycles.</p>
        </Section>
        <Section title={`External packages (${g.external_package_total})`}>
          {g.external_packages.length === 0 ? <p className="text-muted">No external packages detected.</p> : (
            <table className="w-full text-[13px]"><tbody>{g.external_packages.map((p) => (
              <tr key={p.name} className="border-t border-line first:border-0"><td className="td font-mono text-xs">{p.name}</td><td className="td text-right tabular-nums text-muted">{p.files} file{p.files > 1 ? 's' : ''}</td></tr>
            ))}</tbody></table>
          )}
        </Section>
      </div>
    </div>
  )
}
