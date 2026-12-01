import { Check, ChevronDown, ChevronRight, Copy, FileText, Folder, FolderOpen, Network, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge, EdgeBadge, EmptyState, ErrorState, PageLoader, Skeleton, Spinner } from '../components/ui'
import { highlightLines } from '../features/explorer/highlight'
import { useAsync, useDebounced } from '../hooks/useAsync'
import { api } from '../services/api'
import { useGraphUi } from '../stores/graph'
import type { TreeNode } from '../types/api'
import { formatBytes, formatNumber, languageColor } from '../utils/format'
import { useAnalysis } from './AnalysisLayout'

function TreeRow({ node, depth, expanded, toggle, selected, onSelect }: {
  node: TreeNode; depth: number; expanded: Set<string>; toggle: (p: string) => void; selected: string | null; onSelect: (p: string) => void
}) {
  const open = expanded.has(node.path)
  const isDir = node.type === 'dir'
  const active = selected === node.path
  return (
    <>
      <button
        role="treeitem"
        aria-expanded={isDir ? open : undefined}
        aria-selected={active}
        onClick={() => (isDir ? toggle(node.path) : onSelect(node.path))}
        className={`flex w-full items-center gap-1.5 truncate rounded-md px-1.5 py-1 text-left text-[12.5px] transition-colors ${
          active ? 'bg-accent/15 font-medium text-fg' : 'text-fg/85 hover:bg-raised'
        }`}
        style={{ paddingLeft: 8 + depth * 14 }}
        title={node.path}
      >
        {isDir ? (
          open ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" />
        ) : (
          <span className="w-3.5 shrink-0" />
        )}
        {isDir ? (
          open ? <FolderOpen className="h-3.5 w-3.5 shrink-0 text-teal" /> : <Folder className="h-3.5 w-3.5 shrink-0 text-teal" />
        ) : (
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: languageColor(node.language) }} />
        )}
        <span className="truncate">{node.name}</span>
        {!isDir && <span className="ml-auto shrink-0 pl-2 font-mono text-[10px] text-muted">{node.loc}</span>}
      </button>
      {isDir && open && node.children?.map((c) => (
        <TreeRow key={c.path} node={c} depth={depth + 1} expanded={expanded} toggle={toggle} selected={selected} onSelect={onSelect} />
      ))}
    </>
  )
}

function CodePreview({ id, path, line }: { id: string; path: string; line: number | null }) {
  const file = useAsync(() => api.file(id, path), [id, path])
  const lines = useMemo(() => (file.data?.content != null ? highlightLines(file.data.content, file.data.info.language) : []), [file.data])
  const ref = useRef<HTMLDivElement>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (line && ref.current) ref.current.querySelector(`[data-line="${line}"]`)?.scrollIntoView({ block: 'center' })
  }, [line, lines])

  if (file.loading) {
    return (
      <div className="space-y-2 p-4">
        <Skeleton className="h-6 w-64" />
        {Array.from({ length: 14 }).map((_, i) => <Skeleton key={i} className="h-4 w-full" />)}
      </div>
    )
  }
  if (file.error || !file.data) return <ErrorState message={file.error ?? 'File not found'} onRetry={file.reload} />

  const { info } = file.data
  const MAXL = 3000

  const copyContent = async () => {
    if (!file.data?.content) return
    try {
      await navigator.clipboard.writeText(file.data.content)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* ignore */ }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-line bg-panel/80 px-3.5 py-2 text-xs">
        <span className="truncate font-mono text-fg">{info.path}</span>
        {info.language && <Badge tone="accent">{info.language}</Badge>}
        {info.redactions > 0 && <Badge tone="warn" title="Credential-like values were replaced with [REDACTED]">redacted</Badge>}
        <div className="ml-auto flex items-center gap-1.5">
          <Link
            to="../graph"
            onClick={() => useGraphUi.getState().set({ selected: info.path })}
            className="btn btn-ghost h-6 px-2 text-[11px]"
            title="Locate in dependency graph"
          >
            <Network className="h-3 w-3" /> Graph
          </Link>
          {file.data.content != null && (
            <button type="button" onClick={copyContent} className="btn btn-ghost h-6 px-2 text-[11px]" title="Copy source">
              {copied ? <Check className="h-3 w-3 text-ok" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          )}
        </div>
      </div>

      {file.data.content_hidden ? (
        <EmptyState title="Content hidden" description={file.data.content_hidden} />
      ) : (
        <div ref={ref} className="min-h-0 flex-1 overflow-auto bg-bg py-2.5 font-mono text-[12.5px] leading-5">
          {lines.slice(0, MAXL).map((html, i) => (
            <div key={i} data-line={i + 1} className={`flex transition-colors ${line === i + 1 ? 'bg-accent/15' : 'hover:bg-raised/40'}`}>
              <span className="w-12 shrink-0 select-none pr-3 text-right text-[11px] text-muted/60">{i + 1}</span>
              <code className="whitespace-pre pr-4" dangerouslySetInnerHTML={{ __html: html || ' ' }} />
            </div>
          ))}
          {lines.length > MAXL && <p className="px-4 py-2 text-xs text-muted">Preview limited to the first {MAXL} lines.</p>}
          {file.data.content_truncated && <p className="px-4 py-2 text-xs text-muted">Stored preview truncated at the configured size limit.</p>}
        </div>
      )}
    </div>
  )
}

function InfoPanel({ id, path, onPick, onLine }: { id: string; path: string; onPick: (p: string) => void; onLine: (n: number) => void }) {
  const file = useAsync(() => api.file(id, path), [id, path])
  const info = file.data?.info
  if (!info) return <div className="flex justify-center p-8"><Spinner /></div>

  const row = (l: string, v: string | number) => (
    <div className="flex justify-between py-1 text-xs">
      <span className="text-muted">{l}</span>
      <span className="font-mono tabular-nums text-fg">{v}</span>
    </div>
  )

  return (
    <div className="h-full space-y-4 overflow-auto p-3.5 text-[13px]">
      <div>
        <h4 className="label">Properties</h4>
        <div className="divide-y divide-line/60">
          {row('Language', info.language ?? '—')}
          {row('Size', formatBytes(info.size))}
          {row('Lines of code', formatNumber(info.loc))}
          {row('Comments', formatNumber(info.comment_lines))}
          {row('Blank lines', formatNumber(info.blank_lines))}
          {row('Functions', info.functions.length)}
          {row('Classes', info.classes.length)}
          {row('Max complexity', info.max_complexity)}
        </div>
      </div>

      {info.parse_error && <p className="rounded-md border border-warn/40 bg-warn/5 p-2.5 text-xs text-warn">{info.parse_error}</p>}

      {(['out_deps', 'in_deps'] as const).map((k) => (
        <div key={k}>
          <h4 className="label">{k === 'out_deps' ? 'Outgoing dependencies' : 'Incoming dependencies'} ({info[k].length})</h4>
          <ul className="max-h-36 space-y-1 overflow-auto font-mono text-xs">
            {info[k].map((d) => (
              <li key={d.path} className="flex items-center gap-1.5">
                <button className="truncate text-left text-fg/90 hover:text-accent" onClick={() => onPick(d.path)} title={d.path}>{d.path}</button>
                <span className="ml-auto shrink-0"><EdgeBadge kind={d.kind} reason={d.reason} /></span>
              </li>
            ))}
            {info[k].length === 0 && <li className="text-muted">None</li>}
          </ul>
        </div>
      ))}

      <div>
        <h4 className="label">Functions ({info.functions.length})</h4>
        <ul className="max-h-48 space-y-0.5 overflow-auto font-mono text-xs">
          {info.functions.map((f, i) => (
            <li key={i}>
              <button className="flex w-full gap-2 rounded px-1.5 py-0.5 text-left transition-colors hover:bg-raised hover:text-accent" onClick={() => onLine(f.line)}>
                <span className="truncate">{f.parent ? `${f.parent}.` : ''}{f.name}</span>
                <span className="ml-auto shrink-0 text-muted">L{f.line} · CC {f.complexity}</span>
              </button>
            </li>
          ))}
          {info.functions.length === 0 && <li className="text-muted">None detected</li>}
        </ul>
      </div>

      <div>
        <h4 className="label">Classes &amp; types ({info.classes.length})</h4>
        <ul className="space-y-0.5 font-mono text-xs">
          {info.classes.map((c, i) => (
            <li key={i}>
              <button className="flex w-full gap-2 rounded px-1.5 py-0.5 text-left transition-colors hover:bg-raised hover:text-accent" onClick={() => onLine(c.line)}>
                <span className="truncate">{c.name}</span>
                <span className="ml-auto text-muted">{c.kind}</span>
              </button>
            </li>
          ))}
          {info.classes.length === 0 && <li className="text-muted">None detected</li>}
        </ul>
      </div>
    </div>
  )
}

export default function ExplorerPage() {
  const { id } = useAnalysis()
  const [params, setParams] = useSearchParams()
  const selected = params.get('file')
  const [line, setLine] = useState<number | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['']))
  const [search, setSearch] = useState('')
  const q = useDebounced(search, 220)
  const tree = useAsync(() => api.tree(id), [id])
  const results = useAsync(() => (q ? api.files(id, { q, limit: 50, sort: 'path' }) : Promise.resolve(null)), [id, q])

  useEffect(() => {
    if (!selected) return
    setExpanded((prev) => {
      const next = new Set(prev)
      const parts = selected.split('/')
      for (let i = 1; i < parts.length; i++) next.add(parts.slice(0, i).join('/'))
      return next
    })
  }, [selected])

  const select = (p: string) => { setLine(null); setParams({ file: p }, { replace: true }) }
  const toggle = (p: string) => setExpanded((prev) => { const n = new Set(prev); if (n.has(p)) n.delete(p); else n.add(p); return n })

  if (tree.loading) return <PageLoader label="Loading file tree…" />
  if (tree.error || !tree.data) return <ErrorState message={tree.error ?? 'Failed to load the file tree'} onRetry={tree.reload} />

  return (
    <div className="surface-group grid h-[calc(100dvh-165px)] min-h-[480px] grid-cols-1 divide-y divide-line md:grid-cols-[260px_minmax(0,1fr)] md:divide-x md:divide-y-0 xl:grid-cols-[270px_minmax(0,1fr)_310px]">
      <div className="flex min-h-0 flex-col bg-panel">
        <div className="relative border-b border-line p-2.5">
          <Search className="pointer-events-none absolute left-5 top-5 h-3.5 w-3.5 text-muted" />
          <input className="input h-8 py-1 pl-7 text-xs" placeholder="Search files…" aria-label="Search files" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-1.5" role="tree" aria-label="Repository files">
          {q ? (
            results.loading ? <div className="p-4"><Spinner /></div> : results.data && results.data.items.length > 0 ? (
              <>
                {results.data.items.map((f) => (
                  <button
                    key={f.path}
                    onClick={() => select(f.path)}
                    className={`block w-full truncate rounded-md px-2 py-1 text-left font-mono text-xs transition-colors ${selected === f.path ? 'bg-accent/15 text-fg' : 'text-muted hover:bg-raised hover:text-fg'}`}
                    title={f.path}
                  >
                    {f.path}
                  </button>
                ))}
                {results.data.total > 50 && <p className="p-2 text-xs text-muted">Showing 50 of {formatNumber(results.data.total)} matches.</p>}
              </>
            ) : <p className="p-3 text-xs text-muted">No files match “{q}”.</p>
          ) : tree.data.children?.map((c) => (
            <TreeRow key={c.path} node={c} depth={0} expanded={expanded} toggle={toggle} selected={selected} onSelect={select} />
          ))}
        </div>
      </div>

      <div className="min-h-0 overflow-hidden bg-bg">
        {selected ? (
          <CodePreview id={id} path={selected} line={line} />
        ) : (
          <EmptyState icon={<FileText className="h-5 w-5" />} title="Select a file" description="Choose a file from the tree to inspect syntax-highlighted source, dependencies, and symbols." />
        )}
      </div>

      <div className="hidden min-h-0 overflow-hidden bg-panel xl:block">
        {selected ? (
          <InfoPanel id={id} path={selected} onPick={select} onLine={setLine} />
        ) : (
          <div className="flex h-full items-center justify-center p-6 text-center text-xs text-muted">
            Select a file to inspect its metrics, imports, functions, and classes.
          </div>
        )}
      </div>
    </div>
  )
}
