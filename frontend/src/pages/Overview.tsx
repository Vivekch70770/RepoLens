import {
  AlertTriangle, ArrowRight, FolderTree, GitFork, Info, LayoutGrid, Share2,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, ScoreRing, Section } from '../components/ui'
import { useGraphUi } from '../stores/graph'
import { formatBytes, formatNumber, languageColor } from '../utils/format'
import { useAnalysis } from './AnalysisLayout'

export function Overview() {
  const { overview: o } = useAnalysis()
  const t = o.analytics.totals
  const g = o.analytics.graph
  const h = o.health

  const summaryItems = [
    { label: 'Files', value: formatNumber(t.files), sub: `${formatNumber(t.directories)} directories` },
    { label: 'Lines of code', value: formatNumber(t.lines_of_code), sub: `${formatNumber(t.comment_lines)} comments · ${formatNumber(t.blank_lines)} blank` },
    { label: 'Symbols', value: formatNumber(t.functions + t.classes), sub: `${formatNumber(t.functions)} fn · ${formatNumber(t.classes)} classes` },
    { label: 'Dependencies', value: formatNumber(g.edges_verified), sub: `+ ${formatNumber(g.edges_inferred)} inferred · ${g.circular_dependency_groups} cycles` },
    { label: 'Avg complexity', value: o.analytics.complexity.average ?? '—', sub: o.analytics.complexity.max != null ? `max CC ${o.analytics.complexity.max}` : 'not measured' },
  ]

  return (
    <div className="space-y-6">
      {o.meta.warnings.length > 0 && (
        <div className="flex gap-2.5 rounded-lg border border-warn/40 bg-warn/5 p-3.5 text-[13px]" role="status">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
          <div className="space-y-1">{o.meta.warnings.map((w) => <p key={w}>{w}</p>)}</div>
        </div>
      )}

      {/* Unified Bento Summary Bar + Health Score */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_270px]">
        <div className="surface-group grid grid-cols-2 divide-x divide-y divide-line sm:grid-cols-3 lg:grid-cols-5 lg:divide-y-0">
          {summaryItems.map((item) => (
            <div key={item.label} className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted">{item.label}</div>
              <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-fg">{item.value}</div>
              <div className="mt-1 truncate text-xs text-muted">{item.sub}</div>
            </div>
          ))}
        </div>

        <Link
          to="health"
          className="card flex items-center justify-between gap-4 p-4 transition-colors hover:border-fg/25"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-medium uppercase tracking-wider text-muted">Health indicators</div>
            <div className="mt-1 text-base font-semibold text-fg">{h.label ?? 'Not enough data'}</div>
            <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-accent">
              <span>Inspect criteria</span>
              <ArrowRight className="h-3 w-3" />
            </div>
          </div>
          <ScoreRing score={h.score} size={56} stroke={4} />
        </Link>
      </div>

      {/* Quick Visualization & Explorer Launch Strip */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-panel/50 px-3.5 py-2.5 text-xs">
        <span className="mr-1 font-medium text-muted">Open in:</span>
        <Link
          to="graph"
          onClick={() => useGraphUi.getState().set({ mode: 'network' })}
          className="btn h-7 px-2.5 text-xs"
        >
          <Share2 className="h-3.5 w-3.5 text-accent" /> Network graph
        </Link>
        <Link
          to="graph"
          onClick={() => useGraphUi.getState().set({ mode: 'architecture' })}
          className="btn h-7 px-2.5 text-xs"
        >
          <GitFork className="h-3.5 w-3.5 text-teal" /> Architecture map
        </Link>
        <Link
          to="graph"
          onClick={() => useGraphUi.getState().set({ mode: 'treemap' })}
          className="btn h-7 px-2.5 text-xs"
        >
          <LayoutGrid className="h-3.5 w-3.5 text-violet" /> Treemap
        </Link>
        <Link to="explorer" className="btn h-7 px-2.5 text-xs">
          <FolderTree className="h-3.5 w-3.5 text-muted" /> Code explorer
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Languages */}
        <Section title="Language mix" subtitle="Based on non-blank, non-comment LOC" className="lg:col-span-1">
          {o.analytics.languages.length === 0 ? (
            <p className="text-sm text-muted">No source code detected.</p>
          ) : (
            <>
              <div className="mb-4 flex h-2.5 overflow-hidden rounded-full bg-raised" aria-hidden="true">
                {o.analytics.languages.map((l) => (
                  <div key={l.language} style={{ width: `${l.pct_code}%`, background: languageColor(l.language) }} />
                ))}
              </div>
              <ul className="divide-y divide-line">
                {o.analytics.languages.slice(0, 8).map((l) => (
                  <li key={l.language} className="flex items-center gap-2.5 py-2 text-[13px] first:pt-0 last:pb-0">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: languageColor(l.language) }} />
                    <span className="flex-1 font-medium text-fg">{l.language}</span>
                    <span className="font-mono text-xs text-muted">{formatNumber(l.code)}</span>
                    <span className="w-12 text-right font-mono text-xs tabular-nums text-fg">{l.pct_code}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Section>

        {/* Detected technologies */}
        <Section
          title="Detected technologies"
          subtitle="Declared in manifests or inferred from imports and filenames"
          className="lg:col-span-2"
          noPadding
        >
          {o.technologies.length === 0 ? (
            <p className="p-4 text-sm text-muted">No known technologies were detected.</p>
          ) : (
            <>
              <div className="grid divide-y divide-line sm:grid-cols-2 sm:divide-x">
                {o.technologies.map((tech) => (
                  <div key={tech.name} className="flex flex-col justify-between gap-1 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-fg">{tech.name}</span>
                      <Badge>{tech.category}</Badge>
                      {tech.heuristic ? (
                        <Badge tone="warn" title="Not declared in a manifest; detected from imports or file names">heuristic</Badge>
                      ) : (
                        <Badge tone="ok" title="Declared in a package manifest">declared</Badge>
                      )}
                    </div>
                    <p className="truncate font-mono text-[11px] text-muted" title={tech.evidence.join('\n')}>
                      {tech.evidence[0]}
                    </p>
                  </div>
                ))}
              </div>
              <p className="flex items-center gap-1.5 border-t border-line bg-bg/40 px-4 py-2.5 text-[11px] text-muted">
                <Info className="h-3.5 w-3.5 shrink-0" />
                <span>“Declared” = found in a package manifest. “Heuristic” = inferred from imports, config files or file names.</span>
              </p>
            </>
          )}
        </Section>
      </div>

      {o.patterns.length > 0 && (
        <Section title="Detected architectural patterns" noPadding>
          <ul className="grid divide-y divide-line md:grid-cols-2 md:divide-x">
            {o.patterns.map((p) => (
              <li key={p.name} className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-fg">{p.name}</span>
                  <Badge tone="warn">heuristic</Badge>
                </div>
                <p className="mt-1 text-xs text-muted">{p.evidence}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={`Architecture insights (${o.insights.length})`} subtitle="Static rules and review hints produced from repository structure" noPadding>
        {o.insights.length === 0 ? (
          <p className="p-4 text-sm text-muted">No rule-based findings for this repository.</p>
        ) : (
          <ul className="divide-y divide-line">
            {o.insights.map((i) => (
              <li key={i.id} className="px-4 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${i.severity === 'warning' ? 'bg-warn' : 'bg-accent'}`} />
                  <span className="font-medium text-fg">{i.title}</span>
                  <Badge tone={i.severity === 'warning' ? 'warn' : 'neutral'}>{i.category}</Badge>
                  <Badge tone={i.basis === 'heuristic' ? 'warn' : 'teal'} title="How this finding was derived">{i.basis}</Badge>
                </div>
                <p className="mt-1.5 pl-4 text-[13px] leading-relaxed text-muted">{i.description}</p>
                {i.evidence.length > 0 && (
                  <details className="mt-2 pl-4">
                    <summary className="cursor-pointer text-xs font-medium text-accent hover:underline">
                      Show {i.evidence.length} matching item{i.evidence.length > 1 ? 's' : ''}
                    </summary>
                    <ul className="mt-1.5 max-h-48 space-y-0.5 overflow-auto rounded-md border border-line bg-bg p-2.5 font-mono text-xs text-muted">
                      {i.evidence.map((e) => <li key={e} className="truncate" title={e}>{e}</li>)}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="border-t border-line bg-bg/40 px-4 py-2.5 text-[11px] text-muted">
          Findings are produced by static rules. Items marked “heuristic” are review hints, not confirmed bugs.
        </p>
      </Section>

      <p className="font-mono text-[11px] text-muted">
        Analysed {new Date(o.meta.analyzed_at).toLocaleString()} · {formatBytes(t.size_bytes)} of text analysed · RepoLens {o.meta.repolens_version}
      </p>
    </div>
  )
}
