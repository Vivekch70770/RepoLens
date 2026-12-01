import { Info } from 'lucide-react'
import { Badge, ScoreRing, Section } from '../components/ui'
import { useAnalysis } from './AnalysisLayout'

export default function HealthPage() {
  const { overview: o } = useAnalysis()
  const h = o.health
  const cats = [...new Set(h.criteria.map((c) => c.category))]

  return (
    <div className="space-y-5">
      {/* Unified Health Header Bento */}
      <div className="surface-group grid divide-y divide-line lg:grid-cols-[280px_minmax(0,1fr)] lg:divide-x lg:divide-y-0">
        <div className="flex flex-col items-center justify-center p-6 text-center">
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted">Health indicators</div>
          <div className="my-3">
            <ScoreRing score={h.score} size={96} stroke={6} />
          </div>
          <div className="text-sm font-semibold text-fg">{h.label ?? 'Not enough data'}</div>
          <div className="mt-0.5 text-xs text-muted">Normalised out of 100</div>
        </div>

        <div className="p-5">
          <h2 className="mb-4 text-[13px] font-semibold text-fg">Score by category</h2>
          <ul className="space-y-3.5">
            {h.categories.map((c) => {
              const pct = c.max ? (c.points / c.max) * 100 : 0
              return (
                <li key={c.name}>
                  <div className="mb-1.5 flex justify-between text-xs">
                    <span className="font-medium text-fg">{c.name}</span>
                    <span className="font-mono tabular-nums text-muted">{c.points} / {c.max}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-raised">
                    <div className="h-full rounded-full bg-teal transition-all duration-300" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
          {h.unmeasured.length > 0 && (
            <p className="mt-4 text-xs text-muted">
              Not measured for this repository (excluded from the score): {h.unmeasured.join('; ')}.
            </p>
          )}
        </div>
      </div>

      <div className="flex gap-2.5 rounded-lg border border-line bg-panel px-4 py-3 text-[13px]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <div>
          <p className="text-fg"><strong>How it is calculated.</strong> <span className="text-muted">{h.method}</span></p>
          <p className="mt-1 text-xs text-muted">{h.disclaimer}</p>
        </div>
      </div>

      {cats.map((cat) => (
        <Section key={cat} title={cat} noPadding>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-line">
                <th className="th">Criterion</th>
                <th className="th text-right">Points</th>
                <th className="th">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {h.criteria.filter((c) => c.category === cat).map((c) => (
                <tr key={c.key}>
                  <td className="td font-medium text-fg">{c.name}</td>
                  <td className="td whitespace-nowrap text-right font-mono text-xs tabular-nums">
                    {c.measured ? `${c.points} / ${c.max}` : <Badge title="Excluded from the score">n/a</Badge>}
                  </td>
                  <td className="td text-muted">{c.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      ))}
    </div>
  )
}
