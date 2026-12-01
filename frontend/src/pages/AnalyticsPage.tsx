import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Section, StatCard } from '../components/ui'
import { formatBytes, formatNumber, languageColor } from '../utils/format'
import { useAnalysis } from './AnalysisLayout'

const tip = { contentStyle: { background: 'rgb(var(--panel))', border: '1px solid rgb(var(--line))', borderRadius: 6, fontSize: 12 }, itemStyle: { color: 'rgb(var(--fg))' }, labelStyle: { color: 'rgb(var(--muted))' } }
const axis = { stroke: 'rgb(var(--muted))', fontSize: 11 }

export default function AnalyticsPage() {
  const { overview: o } = useAnalysis()
  const a = o.analytics
  const t = a.totals
  const c = a.complexity
  const g = a.graph
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <StatCard label="Total files" value={formatNumber(t.files)} />
        <StatCard label="Directories" value={formatNumber(t.directories)} />
        <StatCard label="Lines of code" value={formatNumber(t.lines_of_code)} />
        <StatCard label="Comment lines" value={formatNumber(t.comment_lines)} />
        <StatCard label="Blank lines" value={formatNumber(t.blank_lines)} />
        <StatCard label="Size" value={formatBytes(t.size_bytes)} />
        <StatCard label="Functions" value={formatNumber(t.functions)} />
        <StatCard label="Classes" value={formatNumber(t.classes)} />
        <StatCard label="Avg complexity" value={c.average ?? '—'} hint={c.max != null ? `max ${c.max}` : 'not measured'} />
        <StatCard label="Graph nodes" value={formatNumber(g.nodes)} hint={`avg degree ${g.avg_degree}`} />
        <StatCard label="Edges" value={formatNumber(g.edges_verified + g.edges_inferred)} hint={`${g.edges_verified} verified · ${g.edges_inferred} inferred`} />
        <StatCard label="Circular groups" value={g.circular_dependency_groups} hint={`${g.weak_components} components · density ${g.density}`} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Language distribution (lines of code)">
          {a.languages.length === 0 ? <p className="text-muted">No source code detected.</p> : (
            <div className="flex items-center gap-4">
              <div className="h-56 w-56 shrink-0"><ResponsiveContainer><PieChart><Pie data={a.languages} dataKey="code" nameKey="language" innerRadius={50} outerRadius={90} stroke="rgb(var(--panel))">
                {a.languages.map((l) => <Cell key={l.language} fill={languageColor(l.language)} />)}</Pie><Tooltip {...tip} /></PieChart></ResponsiveContainer></div>
              <table className="w-full text-[13px]"><thead><tr><th className="th">Language</th><th className="th text-right">Files</th><th className="th text-right">Code</th><th className="th text-right">%</th></tr></thead>
                <tbody>{a.languages.map((l) => <tr key={l.language} className="border-t border-line"><td className="td"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: languageColor(l.language) }} />{l.language}</td>
                  <td className="td text-right tabular-nums">{l.files}</td><td className="td text-right tabular-nums">{formatNumber(l.code)}</td><td className="td text-right tabular-nums">{l.pct_code}</td></tr>)}</tbody></table>
            </div>
          )}
        </Section>
        <Section title="File types (by file count)">
          <div className="h-60"><ResponsiveContainer><BarChart data={a.file_types.slice(0, 10)} margin={{ left: -10 }}><CartesianGrid stroke="rgb(var(--line))" vertical={false} />
            <XAxis dataKey="ext" tick={axis} /><YAxis tick={axis} allowDecimals={false} /><Tooltip {...tip} cursor={{ fill: 'rgb(var(--raised))' }} /><Bar dataKey="files" fill="rgb(var(--accent))" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </Section>
        <Section title="Estimated cyclomatic complexity">
          {c.measured_functions === 0 ? <p className="text-muted">No functions were extracted, so complexity could not be measured.</p> : (
            <>
              <div className="h-48"><ResponsiveContainer><BarChart data={c.distribution} margin={{ left: -10 }}><CartesianGrid stroke="rgb(var(--line))" vertical={false} />
                <XAxis dataKey="bucket" tick={axis} /><YAxis tick={axis} allowDecimals={false} /><Tooltip {...tip} cursor={{ fill: 'rgb(var(--raised))' }} /><Bar dataKey="functions" fill="rgb(var(--teal))" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div>
              <p className="mt-2 text-xs text-muted">{formatNumber(c.measured_functions)} functions measured. {c.note}</p>
            </>
          )}
        </Section>
        <Section title="Most complex functions">
          {c.top.length === 0 ? <p className="text-muted">None.</p> : (
            <table className="w-full text-[13px]"><tbody>{c.top.slice(0, 10).map((f, i) => (
              <tr key={i} className="border-t border-line first:border-0"><td className="td"><div className="font-mono text-xs">{f.name}()</div><div className="truncate font-mono text-[11px] text-muted" title={f.path}>{f.path}:{f.line}</div></td><td className="td text-right tabular-nums">{f.complexity}</td></tr>
            ))}</tbody></table>
          )}
        </Section>
        <Section title="Largest files">
          <table className="w-full text-[13px]"><tbody>{a.largest_files.map((f) => (
            <tr key={f.path} className="border-t border-line first:border-0"><td className="td truncate font-mono text-xs" title={f.path}>{f.path}</td><td className="td text-right tabular-nums">{formatNumber(f.loc)} LOC</td><td className="td text-right text-muted">{formatBytes(f.size)}</td></tr>
          ))}</tbody></table>
        </Section>
        <Section title="Most connected modules">
          {a.most_connected.length === 0 ? <p className="text-muted">No internal dependencies were found.</p> : (
            <table className="w-full text-[13px]"><thead><tr><th className="th">File</th><th className="th text-right">In</th><th className="th text-right">Out</th></tr></thead>
              <tbody>{a.most_connected.map((f) => <tr key={f.path} className="border-t border-line"><td className="td truncate font-mono text-xs" title={f.path}>{f.path}</td><td className="td text-right tabular-nums">{f.in}</td><td className="td text-right tabular-nums">{f.out}</td></tr>)}</tbody></table>
          )}
        </Section>
      </div>
      <p className="text-xs text-muted">Lines of code count non-blank, non-comment lines of programming and markup languages. Python docstrings are counted as comments. All values come from this analysis run.</p>
    </div>
  )
}
