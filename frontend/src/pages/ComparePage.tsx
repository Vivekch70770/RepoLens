import { GitCompare } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState, ErrorState, PageLoader, Section } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import type { CompareSide } from '../types/api'
import { formatNumber } from '../utils/format'

const yn = (v: boolean) => (v ? 'Yes' : 'No')

const rows: { label: string; get: (s: CompareSide) => string | number }[] = [
  { label: 'Files', get: (s) => formatNumber(s.files) },
  { label: 'Directories', get: (s) => formatNumber(s.directories) },
  { label: 'Lines of code', get: (s) => formatNumber(s.lines_of_code) },
  { label: 'Comment lines', get: (s) => formatNumber(s.comment_lines) },
  { label: 'Functions', get: (s) => formatNumber(s.functions) },
  { label: 'Classes', get: (s) => formatNumber(s.classes) },
  { label: 'Average complexity', get: (s) => s.avg_complexity ?? '—' },
  { label: 'Max complexity', get: (s) => s.max_complexity ?? '—' },
  { label: 'Internal dependency edges', get: (s) => formatNumber(s.dependency_edges) },
  { label: 'Circular dependency groups', get: (s) => s.circular_groups },
  { label: 'External packages', get: (s) => s.external_packages },
  { label: 'README', get: (s) => yn(s.has_readme) },
  { label: 'Extra documentation', get: (s) => yn(s.has_docs) },
  { label: 'License file', get: (s) => yn(s.has_license) },
  { label: 'Test files', get: (s) => s.test_files },
  { label: 'Test / source file ratio', get: (s) => s.test_ratio ?? '—' },
  { label: 'Health indicators score', get: (s) => s.health_score ?? '—' },
]

export default function ComparePage() {
  const list = useAsync(() => api.list(), [])
  const done = (list.data ?? []).filter((a) => a.status === 'completed')
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const cmp = useAsync(() => (a && b && a !== b ? api.compare(a, b) : Promise.resolve(null)), [a, b])

  if (list.loading) return <PageLoader label="Loading analyses…" />
  if (list.error) return <div className="p-6"><ErrorState message={list.error} onRetry={list.reload} /></div>

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-fg">Compare repositories</h1>
        <p className="mt-0.5 text-xs text-muted">Benchmark size, structural complexity, testing ratios, and language mix across two analyses.</p>
      </div>

      {done.length < 2 ? (
        <div className="card">
          <EmptyState
            icon={<GitCompare className="h-5 w-5" />}
            title="Two completed analyses are needed"
            description="Analyse at least two repositories, then compare them side by side here."
            action={<Link className="btn btn-primary" to="/">Analyse a repository</Link>}
          />
        </div>
      ) : (
        <>
          <div className="surface-group grid divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            {[
              ['Repository A', a, setA],
              ['Repository B', b, setB],
            ].map(([label, val, set]) => (
              <div key={label as string} className="p-4">
                <label className="label">{label as string}</label>
                <select className="input h-9 text-xs" value={val as string} onChange={(e) => (set as (v: string) => void)(e.target.value)}>
                  <option value="">Select an analysis…</option>
                  {done.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name} · {new Date(x.created_at).toLocaleDateString()}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {a && a === b && <p className="text-xs text-warn">Choose two different analyses to compare.</p>}
          {cmp.loading && a && b && a !== b && <PageLoader label="Computing comparison…" />}
          {cmp.error && <ErrorState message={cmp.error} onRetry={cmp.reload} />}

          {cmp.data && (
            <>
              <Section title="Metrics comparison" noPadding>
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-line">
                      <th className="th">Metric</th>
                      <th className="th text-right font-mono">{cmp.data.a.name}</th>
                      <th className="th text-right font-mono">{cmp.data.b.name}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((r) => (
                      <tr key={r.label}>
                        <td className="td text-muted">{r.label}</td>
                        <td className="td text-right font-mono text-xs tabular-nums text-fg">{r.get(cmp.data!.a)}</td>
                        <td className="td text-right font-mono text-xs tabular-nums text-fg">{r.get(cmp.data!.b)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Section>

              <Section title="Language distribution (% of code lines)">
                <div className="h-64">
                  <ResponsiveContainer>
                    <BarChart data={cmp.data.languages}>
                      <CartesianGrid stroke="rgb(var(--line))" vertical={false} />
                      <XAxis dataKey="language" stroke="rgb(var(--muted))" fontSize={11} />
                      <YAxis stroke="rgb(var(--muted))" fontSize={11} unit="%" />
                      <Tooltip contentStyle={{ background: 'rgb(var(--panel))', border: '1px solid rgb(var(--line))', borderRadius: 8, fontSize: 12 }} />
                      <Legend />
                      <Bar dataKey="a" name={cmp.data.a.name} fill="rgb(var(--accent))" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="b" name={cmp.data.b.name} fill="rgb(var(--teal))" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Section>
            </>
          )}
        </>
      )}
    </div>
  )
}
