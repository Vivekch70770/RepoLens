import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Section } from '../components/ui'
import { formatBytes, formatNumber, languageColor } from '../utils/format'
import { useAnalysis } from './AnalysisLayout'

const tip = {
  contentStyle: {
    background: 'rgb(var(--panel))',
    border: '1px solid rgb(var(--line))',
    borderRadius: 8,
    fontSize: 12,
  },
  itemStyle: { color: 'rgb(var(--fg))' },
  labelStyle: { color: 'rgb(var(--muted))' },
}
const axis = { stroke: 'rgb(var(--muted))', fontSize: 11 }

export default function AnalyticsPage() {
  const { overview: o } = useAnalysis()
  const a = o.analytics
  const t = a.totals
  const c = a.complexity
  const g = a.graph

  const codeMetrics = [
    { label: 'Total files', value: formatNumber(t.files) },
    { label: 'Directories', value: formatNumber(t.directories) },
    { label: 'Lines of code', value: formatNumber(t.lines_of_code) },
    { label: 'Comment lines', value: formatNumber(t.comment_lines) },
    { label: 'Blank lines', value: formatNumber(t.blank_lines) },
    { label: 'Text size', value: formatBytes(t.size_bytes) },
  ]

  const structuralMetrics = [
    { label: 'Functions', value: formatNumber(t.functions) },
    { label: 'Classes', value: formatNumber(t.classes) },
    { label: 'Avg complexity', value: c.average ?? '—', hint: c.max != null ? `max ${c.max}` : 'not measured' },
    { label: 'Graph nodes', value: formatNumber(g.nodes), hint: `avg degree ${g.avg_degree}` },
    { label: 'Total edges', value: formatNumber(g.edges_verified + g.edges_inferred), hint: `${g.edges_verified} verified · ${g.edges_inferred} inferred` },
    { label: 'Circular groups', value: g.circular_dependency_groups, hint: `${g.weak_components} components · density ${g.density}` },
  ]

  return (
    <div className="space-y-5">
      {/* Grouped Bento KPI Strips */}
      <div className="space-y-3">
        <div className="surface-group grid grid-cols-2 divide-x divide-y divide-line md:grid-cols-3 xl:grid-cols-6 xl:divide-y-0">
          {codeMetrics.map((m) => (
            <div key={m.label} className="p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted">{m.label}</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-fg">{m.value}</div>
            </div>
          ))}
        </div>
        <div className="surface-group grid grid-cols-2 divide-x divide-y divide-line md:grid-cols-3 xl:grid-cols-6 xl:divide-y-0">
          {structuralMetrics.map((m) => (
            <div key={m.label} className="p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted">{m.label}</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-fg">{m.value}</div>
              {m.hint && <div className="mt-0.5 truncate text-[11px] text-muted">{m.hint}</div>}
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Language distribution (lines of code)">
          {a.languages.length === 0 ? (
            <p className="text-sm text-muted">No source code detected.</p>
          ) : (
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <div className="h-52 w-52 shrink-0">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={a.languages} dataKey="code" nameKey="language" innerRadius={52} outerRadius={86} stroke="rgb(var(--panel))" strokeWidth={2}>
                      {a.languages.map((l) => <Cell key={l.language} fill={languageColor(l.language)} />)}
                    </Pie>
                    <Tooltip {...tip} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b border-line">
                    <th className="th">Language</th>
                    <th className="th text-right">Files</th>
                    <th className="th text-right">Code</th>
                    <th className="th text-right">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {a.languages.map((l) => (
                    <tr key={l.language}>
                      <td className="td flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: languageColor(l.language) }} />
                        <span>{l.language}</span>
                      </td>
                      <td className="td text-right font-mono text-xs tabular-nums">{l.files}</td>
                      <td className="td text-right font-mono text-xs tabular-nums">{formatNumber(l.code)}</td>
                      <td className="td text-right font-mono text-xs tabular-nums">{l.pct_code}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section title="File types (by file count)">
          <div className="h-60">
            <ResponsiveContainer>
              <BarChart data={a.file_types.slice(0, 10)} margin={{ left: -12 }}>
                <CartesianGrid stroke="rgb(var(--line))" vertical={false} />
                <XAxis dataKey="ext" tick={axis} />
                <YAxis tick={axis} allowDecimals={false} />
                <Tooltip {...tip} cursor={{ fill: 'rgb(var(--raised))' }} />
                <Bar dataKey="files" fill="rgb(var(--accent))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>

        <Section title="Estimated cyclomatic complexity">
          {c.measured_functions === 0 ? (
            <p className="text-sm text-muted">No functions were extracted, so complexity could not be measured.</p>
          ) : (
            <>
              <div className="h-52">
                <ResponsiveContainer>
                  <BarChart data={c.distribution} margin={{ left: -12 }}>
                    <CartesianGrid stroke="rgb(var(--line))" vertical={false} />
                    <XAxis dataKey="bucket" tick={axis} />
                    <YAxis tick={axis} allowDecimals={false} />
                    <Tooltip {...tip} cursor={{ fill: 'rgb(var(--raised))' }} />
                    <Bar dataKey="functions" fill="rgb(var(--teal))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2.5 text-xs text-muted">{formatNumber(c.measured_functions)} functions measured. {c.note}</p>
            </>
          )}
        </Section>

        <Section title="Most complex functions" noPadding>
          {c.top.length === 0 ? (
            <p className="p-4 text-sm text-muted">None.</p>
          ) : (
            <table className="w-full text-[13px]">
              <tbody className="divide-y divide-line">
                {c.top.slice(0, 10).map((f, i) => (
                  <tr key={i}>
                    <td className="td">
                      <div className="font-mono text-xs font-medium text-fg">{f.name}()</div>
                      <div className="truncate font-mono text-[11px] text-muted" title={f.path}>{f.path}:{f.line}</div>
                    </td>
                    <td className="td text-right font-mono text-xs font-semibold tabular-nums text-fg">{f.complexity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        <Section title="Largest files" noPadding>
          <table className="w-full text-[13px]">
            <tbody className="divide-y divide-line">
              {a.largest_files.map((f) => (
                <tr key={f.path}>
                  <td className="td truncate font-mono text-xs text-fg" title={f.path}>{f.path}</td>
                  <td className="td text-right font-mono text-xs tabular-nums">{formatNumber(f.loc)} LOC</td>
                  <td className="td text-right font-mono text-xs text-muted">{formatBytes(f.size)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section title="Most connected modules" noPadding>
          {a.most_connected.length === 0 ? (
            <p className="p-4 text-sm text-muted">No internal dependencies were found.</p>
          ) : (
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-line">
                  <th className="th">File</th>
                  <th className="th text-right">In</th>
                  <th className="th text-right">Out</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {a.most_connected.map((f) => (
                  <tr key={f.path}>
                    <td className="td truncate font-mono text-xs text-fg" title={f.path}>{f.path}</td>
                    <td className="td text-right font-mono text-xs tabular-nums">{f.in}</td>
                    <td className="td text-right font-mono text-xs tabular-nums">{f.out}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>
      </div>

      <p className="text-xs text-muted">
        Lines of code count non-blank, non-comment lines of programming and markup languages. Python docstrings are counted as comments. All values come from this analysis run.
      </p>
    </div>
  )
}
