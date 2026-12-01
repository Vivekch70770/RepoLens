import { Info } from 'lucide-react'
import { Badge, Section } from '../components/ui'
import { useAnalysis } from './AnalysisLayout'

export default function HealthPage() {
  const { overview: o } = useAnalysis()
  const h = o.health
  const cats = [...new Set(h.criteria.map((c) => c.category))]
  const tone = h.score == null ? 'text-muted' : h.score >= 80 ? 'text-ok' : h.score >= 60 ? 'text-accent' : h.score >= 40 ? 'text-warn' : 'text-bad'
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="card flex flex-col items-center justify-center p-6 text-center">
          <div className="text-xs uppercase tracking-wide text-muted">Health indicators</div>
          <div className={`mt-2 text-6xl font-semibold tabular-nums ${tone}`}>{h.score ?? '—'}</div>
          <div className="text-sm text-muted">out of 100</div>
          <div className="mt-2 font-medium">{h.label ?? 'Not enough data'}</div>
        </div>
        <Section title="Score by category">
          <ul className="space-y-3">{h.categories.map((c) => {
            const pct = c.max ? (c.points / c.max) * 100 : 0
            return (<li key={c.name}><div className="mb-1 flex justify-between text-[13px]"><span>{c.name}</span><span className="tabular-nums text-muted">{c.points} / {c.max}</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-teal" style={{ width: `${pct}%` }} /></div></li>)
          })}</ul>
          {h.unmeasured.length > 0 && <p className="mt-4 text-xs text-muted">Not measured for this repository (excluded from the score): {h.unmeasured.join('; ')}.</p>}
        </Section>
      </div>
      <div className="flex gap-2 rounded-lg border border-line bg-raised/40 p-3 text-[13px]"><Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <div><p><strong>How it is calculated.</strong> {h.method}</p><p className="mt-1 text-muted">{h.disclaimer}</p></div></div>
      {cats.map((cat) => (
        <Section key={cat} title={cat}>
          <table className="w-full text-[13px]"><thead><tr><th className="th">Criterion</th><th className="th text-right">Points</th><th className="th">Detail</th></tr></thead>
            <tbody>{h.criteria.filter((c) => c.category === cat).map((c) => (
              <tr key={c.key} className="border-t border-line"><td className="td">{c.name}</td>
                <td className="td whitespace-nowrap text-right tabular-nums">{c.measured ? `${c.points} / ${c.max}` : <Badge title="Excluded from the score">n/a</Badge>}</td><td className="td text-muted">{c.detail}</td></tr>
            ))}</tbody></table>
        </Section>
      ))}
    </div>
  )
}
