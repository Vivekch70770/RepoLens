import { AlertTriangle, Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Section, StatCard } from '../components/ui'
import { formatBytes, formatNumber, languageColor } from '../utils/format'
import { useAnalysis } from './AnalysisLayout'

export function Overview() {
  const { overview: o } = useAnalysis()
  const t = o.analytics.totals
  const h = o.health
  return (
    <div className="space-y-5">
      {o.meta.warnings.length > 0 && (
        <div className="flex gap-2 rounded-lg border border-warn/40 bg-warn/5 p-3 text-[13px]" role="status">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" /><div>{o.meta.warnings.map((w) => <p key={w}>{w}</p>)}</div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <StatCard label="Files" value={formatNumber(t.files)} hint={`${formatNumber(t.directories)} directories`} />
        <StatCard label="Lines of code" value={formatNumber(t.lines_of_code)} hint={`${formatNumber(t.comment_lines)} comments · ${formatNumber(t.blank_lines)} blank`} />
        <StatCard label="Functions" value={formatNumber(t.functions)} />
        <StatCard label="Classes" value={formatNumber(t.classes)} />
        <StatCard label="Dependencies" value={formatNumber(o.analytics.graph.edges_verified)} hint={`+ ${o.analytics.graph.edges_inferred} inferred`} />
        <Link to="health" className="card block p-4 transition-colors hover:border-accent/60">
          <div className="text-xs text-muted">Health indicators</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{h.score ?? '—'}<span className="text-sm text-muted"> / 100</span></div>
          <div className="mt-0.5 text-xs text-muted">{h.label ?? 'Not enough data'}</div>
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Section title="Languages" className="lg:col-span-1">
          {o.analytics.languages.length === 0 ? <p className="text-muted">No source code detected.</p> : (
            <>
              <div className="mb-3 flex h-2 overflow-hidden rounded-full bg-raised" aria-hidden>
                {o.analytics.languages.map((l) => <div key={l.language} style={{ width: `${l.pct_code}%`, background: languageColor(l.language) }} />)}
              </div>
              <ul className="space-y-1.5">
                {o.analytics.languages.slice(0, 8).map((l) => (
                  <li key={l.language} className="flex items-center gap-2 text-[13px]">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: languageColor(l.language) }} />
                    <span className="flex-1">{l.language}</span><span className="text-muted">{formatNumber(l.code)} LOC</span><span className="w-12 text-right tabular-nums">{l.pct_code}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Section>

        <Section title="Detected technologies" className="lg:col-span-2">
          {o.technologies.length === 0 ? <p className="text-muted">No known technologies were detected.</p> : (
            <>
              <ul className="grid gap-2 sm:grid-cols-2">
                {o.technologies.map((tech) => (
                  <li key={tech.name} className="rounded-md border border-line p-2.5">
                    <div className="flex items-center gap-2"><span className="font-medium">{tech.name}</span><Badge>{tech.category}</Badge>
                      {tech.heuristic ? <Badge tone="warn" title="Not declared in a manifest; detected from imports or file names">heuristic</Badge> : <Badge tone="ok" title="Declared in a package manifest">declared</Badge>}</div>
                    <p className="mt-1 truncate text-xs text-muted" title={tech.evidence.join('\n')}>{tech.evidence[0]}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><Info className="h-3.5 w-3.5" />“Declared” = found in a package manifest. “Heuristic” = inferred from imports, config files or file names.</p>
            </>
          )}
        </Section>
      </div>

      {o.patterns.length > 0 && (
        <Section title="Detected architectural patterns">
          <ul className="grid gap-2 md:grid-cols-2">{o.patterns.map((p) => (
            <li key={p.name} className="rounded-md border border-line p-2.5"><span className="font-medium">{p.name}</span> <Badge tone="warn">heuristic</Badge><p className="mt-1 text-xs text-muted">{p.evidence}</p></li>
          ))}</ul>
        </Section>
      )}

      <Section title={`Architecture insights (${o.insights.length})`}>
        {o.insights.length === 0 ? <p className="text-muted">No rule-based findings for this repository.</p> : (
          <ul className="divide-y divide-line">
            {o.insights.map((i) => (
              <li key={i.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{i.title}</span>
                  <Badge tone={i.severity === 'warning' ? 'warn' : 'neutral'}>{i.category}</Badge>
                  <Badge tone={i.basis === 'heuristic' ? 'warn' : 'teal'} title="How this finding was derived">{i.basis}</Badge>
                </div>
                <p className="mt-1 text-[13px] text-muted">{i.description}</p>
                {i.evidence.length > 0 && (
                  <details className="mt-1.5"><summary className="cursor-pointer text-xs text-accent">Show {i.evidence.length} item{i.evidence.length > 1 ? 's' : ''}</summary>
                    <ul className="mt-1 max-h-48 overflow-auto font-mono text-xs text-muted">{i.evidence.map((e) => <li key={e} className="truncate" title={e}>{e}</li>)}</ul></details>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted">Findings are produced by static rules. Items marked “heuristic” are review hints, not confirmed bugs.</p>
      </Section>
      <p className="text-xs text-muted">Analysed {new Date(o.meta.analyzed_at).toLocaleString()} · {formatBytes(t.size_bytes)} of text analysed · RepoLens {o.meta.repolens_version}</p>
    </div>
  )
}
