import {
  Activity, Archive, ArrowDown, ArrowLeftRight, ArrowUp, BarChart3, CalendarDays, ChevronRight, Code2,
  FileCode2, FolderTree, GitBranch, GitCommit, Github, Layers, Package, ShieldCheck,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { Badge, EmptyState, ErrorState, PageLoader, ScoreRing } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import type { Analysis, CompareSide, Comparison } from '../types/api'
import { formatNumber, languageColor } from '../utils/format'
import { compareNumericValues, formatComparisonValue, formatPercentChange, formatSignedValue } from './compare-utils'

interface NumericMetric {
  label: string
  icon: LucideIcon
  value: (side: CompareSide) => number | null
  unit?: string
}

const metrics: NumericMetric[] = [
  { label: 'Files', icon: FileCode2, value: (side) => side.files },
  { label: 'Lines of code', icon: Code2, value: (side) => side.lines_of_code },
  { label: 'Functions', icon: Activity, value: (side) => side.functions },
  { label: 'Classes', icon: Layers, value: (side) => side.classes },
  { label: 'Average complexity', icon: BarChart3, value: (side) => side.avg_complexity, unit: 'CC' },
  { label: 'Internal dependencies', icon: FolderTree, value: (side) => side.dependency_edges },
  { label: 'External packages', icon: Package, value: (side) => side.external_packages },
]

const detailRows: { label: string; get: (side: CompareSide) => string | number | null }[] = [
  { label: 'Files', get: (side) => side.files },
  { label: 'Directories', get: (side) => side.directories },
  { label: 'Lines of code', get: (side) => side.lines_of_code },
  { label: 'Comment lines', get: (side) => side.comment_lines },
  { label: 'Functions', get: (side) => side.functions },
  { label: 'Classes', get: (side) => side.classes },
  { label: 'Average complexity', get: (side) => side.avg_complexity },
  { label: 'Max complexity', get: (side) => side.max_complexity },
  { label: 'Internal dependency edges', get: (side) => side.dependency_edges },
  { label: 'Circular dependency groups', get: (side) => side.circular_groups },
  { label: 'External packages', get: (side) => side.external_packages },
  { label: 'README', get: (side) => side.has_readme ? 'Yes' : 'No' },
  { label: 'Extra documentation', get: (side) => side.has_docs ? 'Yes' : 'No' },
  { label: 'License file', get: (side) => side.has_license ? 'Yes' : 'No' },
  { label: 'Test files', get: (side) => side.test_files },
  { label: 'Test / source file ratio', get: (side) => side.test_ratio },
  { label: 'Health indicators score', get: (side) => side.health_score },
]

const tooltipStyle = {
  contentStyle: {
    background: 'rgb(var(--panel))',
    border: '1px solid rgb(var(--line))',
    borderRadius: 8,
    fontSize: 12,
  },
  itemStyle: { color: 'rgb(var(--fg))' },
  labelStyle: { color: 'rgb(var(--muted))' },
}

function analysisDate(analysis: Analysis): string | null {
  const date = new Date(analysis.finished_at ?? analysis.created_at)
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString()
}

function selectedHealth(analysis: Analysis | undefined, side: CompareSide): number | null {
  return side.health_score ?? analysis?.summary?.health_score ?? null
}

function formatDetailValue(value: string | number | null): string {
  if (typeof value === 'string') return value
  return formatComparisonValue(value)
}

function RepositorySelector({
  label,
  value,
  analyses,
  onChange,
}: {
  label: string
  value: string
  analyses: Analysis[]
  onChange: (value: string) => void
}) {
  return (
    <label className="card min-w-0 p-3.5 transition-colors hover:border-fg/20">
      <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</span>
      <select
        className="input h-10 w-full min-w-0 text-xs font-medium text-fg"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {analyses.map((analysis) => (
          <option key={analysis.id} value={analysis.id}>
            {analysis.name}{analysis.branch ? ` · ${analysis.branch}` : ''}
          </option>
        ))}
      </select>
    </label>
  )
}

function RepositoryIdentity({ analysis }: { analysis: Analysis }) {
  const Icon = analysis.source_type === 'github' ? Github : Archive
  const timestamp = analysisDate(analysis)
  const languages = analysis.summary?.top_languages ?? []

  return (
    <article className="card flex min-w-0 items-center justify-between gap-4 p-4 transition-colors hover:border-fg/20">
      <div className="flex min-w-0 items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-raised text-fg">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate font-mono text-sm font-semibold text-fg" title={analysis.name}>{analysis.name}</h2>
            {languages.slice(0, 3).map((language) => (
              <Badge key={language} title={`Detected language: ${language}`}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: languageColor(language) }} />
                {language}
              </Badge>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
            {analysis.branch && (
              <span className="inline-flex items-center gap-1" title={`Branch ${analysis.branch}`}>
                <GitBranch className="h-3 w-3" aria-hidden="true" />
                <span className="max-w-32 truncate">{analysis.branch}</span>
              </span>
            )}
            {analysis.commit_sha && (
              <span className="inline-flex items-center gap-1 font-mono" title={`Commit ${analysis.commit_sha}`}>
                <GitCommit className="h-3 w-3" aria-hidden="true" />
                {analysis.commit_sha.slice(0, 7)}
              </span>
            )}
            {timestamp && (
              <span className="inline-flex items-center gap-1" title={`Analysis completed ${timestamp}`}>
                <CalendarDays className="h-3 w-3" aria-hidden="true" />
                {timestamp}
              </span>
            )}
          </div>
          {analysis.summary && (
            <p className="mt-1 font-mono text-[10px] text-muted">
              {formatNumber(analysis.summary.files)} files · {formatNumber(analysis.summary.lines_of_code)} LOC
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-center gap-1" title="RepoLens health indicators score">
        <ScoreRing score={analysis.summary?.health_score ?? null} size={58} stroke={4.5} />
        <span className="text-[9px] uppercase tracking-wide text-muted">Health / 100</span>
      </div>
    </article>
  )
}

function MetricBarRow({ metric, a, b }: { metric: NumericMetric; a: CompareSide; b: CompareSide }) {
  const Icon = metric.icon
  const valueA = metric.value(a)
  const valueB = metric.value(b)
  const max = Math.max(valueA ?? 0, valueB ?? 0)
  const barWidth = (value: number | null) => value == null || max === 0 ? 0 : Math.max(1.5, (value / max) * 100)

  return (
    <div className="grid grid-cols-[minmax(104px,145px)_minmax(0,1fr)_70px] items-center gap-x-3 py-1.5 sm:grid-cols-[minmax(135px,170px)_minmax(0,1fr)_88px]">
      <div className="flex min-w-0 items-center gap-2 text-xs text-muted">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{metric.label}</span>
      </div>
      <div className="space-y-1.5" aria-label={`${metric.label}: ${a.name} ${formatComparisonValue(valueA)}, ${b.name} ${formatComparisonValue(valueB)}`}>
        {[{ name: a.name, value: valueA, fill: 'bg-muted/80' }, { name: b.name, value: valueB, fill: 'bg-fg' }].map((series) => (
          <div key={series.name} className="h-2 overflow-hidden rounded-full bg-raised" title={`${series.name}: ${formatComparisonValue(series.value)}`}>
            <div
              className={`h-full rounded-full transition-[width] duration-300 ${series.fill}`}
              style={{ width: `${barWidth(series.value)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="text-right font-mono text-[10px] tabular-nums text-fg">
        <div>{formatComparisonValue(valueA)}</div>
        <div>{formatComparisonValue(valueB)}</div>
      </div>
    </div>
  )
}

function DifferencePanel({ a, b }: { a: CompareSide; b: CompareSide }) {
  const deltas = metrics.map((metric) => ({
    ...metric,
    comparison: compareNumericValues(metric.value(a), metric.value(b)),
  }))

  return (
    <section id="comparison-differences" className="card p-4">
      <header className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-semibold text-fg">Differences (B − A)</h2>
          <p className="mt-0.5 text-[10px] text-muted">Absolute and relative change from Repository A</p>
        </div>
        <ArrowLeftRight className="h-4 w-4 text-muted" aria-hidden="true" />
      </header>
      <ul className="space-y-2">
        {deltas.map(({ label, comparison, unit }) => {
          const Icon = comparison == null || comparison.difference === 0
            ? undefined
            : comparison.difference > 0 ? ArrowUp : ArrowDown
          return (
            <li key={label} className="flex items-start gap-2 text-[11px]">
              {Icon ? <Icon className="mt-0.5 h-3 w-3 shrink-0 text-muted" aria-hidden="true" /> : <span className="mt-0.5 h-3 w-3 shrink-0" />}
              <span className="min-w-0 flex-1 truncate text-muted">{label}</span>
              {comparison == null ? (
                <span className="shrink-0 text-right text-muted">Not measured</span>
              ) : (
                <span className="shrink-0 text-right font-mono tabular-nums text-fg">
                  {formatSignedValue(comparison.difference)}{unit ? ` ${unit}` : ''}
                  <span className="ml-1 text-muted">({formatPercentChange(comparison.percentChange)})</span>
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function HealthComparison({ a, b, nameA, nameB }: {
  a: number | null
  b: number | null
  nameA: string
  nameB: string
}) {
  const delta = compareNumericValues(a, b)

  return (
    <section id="health-comparison" className="card p-4">
      <header className="mb-3 flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-muted" aria-hidden="true" />
        <div>
          <h2 className="text-[13px] font-semibold text-fg">Health comparison</h2>
          <p className="text-[10px] text-muted">RepoLens health indicators · out of 100</p>
        </div>
      </header>
      <div className="space-y-3">
        {[
          { name: nameA, score: a },
          { name: nameB, score: b },
        ].map(({ name, score }) => (
          <div key={name}>
            <div className="mb-1 flex items-center justify-between gap-3 text-[10px]">
              <span className="truncate text-muted" title={name}>{name}</span>
              <span className="shrink-0 font-mono tabular-nums text-fg">{score == null ? 'Not measured' : `${formatComparisonValue(score)} / 100`}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-raised">
              {score != null && (
                <div className="h-full rounded-full bg-ok transition-[width] duration-300" style={{ width: `${Math.min(100, Math.max(0, score))}%` }} />
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 border-t border-line pt-2 text-[10px] text-muted">
        {delta == null ? 'Health change is unavailable because a score was not measured.' : `Change (B − A): ${formatSignedValue(delta.difference)} points.`}
        {' '}Scores summarize indicators and are not a guarantee of code quality.
      </p>
    </section>
  )
}

function LanguageDistribution({ comparison }: { comparison: Comparison }) {
  const languages = comparison.languages

  return (
    <section id="language-distribution" className="card p-4">
      <header className="mb-3">
        <h2 className="text-[13px] font-semibold text-fg">Language distribution</h2>
        <p className="mt-0.5 text-[10px] text-muted">Share of analyzed code lines · colors identify languages</p>
      </header>
      {languages.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted">No language distribution was recorded.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <LanguageDonut name={comparison.a.name} languages={languages} side="a" />
            <LanguageDonut name={comparison.b.name} languages={languages} side="b" />
          </div>
          <div className="mt-3 max-h-36 overflow-auto rounded-lg border border-line">
            <table className="w-full text-[10px]">
              <thead className="sticky top-0 bg-panel text-muted">
                <tr>
                  <th className="px-2 py-1.5 text-left font-medium">Language</th>
                  <th className="px-2 py-1.5 text-right font-medium">{comparison.a.name}</th>
                  <th className="px-2 py-1.5 text-right font-medium">{comparison.b.name}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {languages.map((language) => (
                  <tr key={language.language}>
                    <td className="px-2 py-1.5 text-fg">
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: languageColor(language.language) }} />
                      {language.language}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono tabular-nums text-muted">{language.a.toFixed(1)}%</td>
                    <td className="px-2 py-1.5 text-right font-mono tabular-nums text-muted">{language.b.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

function LanguageDonut({ name, languages, side }: {
  name: string
  languages: Comparison['languages']
  side: 'a' | 'b'
}) {
  const data = languages
    .map((language) => ({ language: language.language, share: language[side] }))
    .filter((language) => Number.isFinite(language.share) && language.share > 0)
  const top = [...data].sort((a, b) => b.share - a.share)[0]

  return (
    <div className="min-w-0 rounded-lg border border-line bg-bg/60 p-2">
      <div className="truncate text-center text-[10px] font-medium text-muted" title={name}>{name}</div>
      {data.length === 0 ? (
        <div className="flex h-32 items-center justify-center text-[10px] text-muted">No code share</div>
      ) : (
        <div className="relative mx-auto mt-1 h-32 w-full max-w-[148px]" role="img" aria-label={`${name} language distribution`}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} dataKey="share" nameKey="language" innerRadius="68%" outerRadius="92%" paddingAngle={1} stroke="rgb(var(--panel))" strokeWidth={2}>
                {data.map((language) => <Cell key={language.language} fill={languageColor(language.language)} />)}
              </Pie>
              <Tooltip
                {...tooltipStyle}
                formatter={(value) => [`${Number(value).toFixed(1)}%`, 'Code']}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="max-w-[90px] truncate text-[10px] font-medium text-fg" title={top.language}>{top.language}</span>
            <span className="font-mono text-xs font-semibold tabular-nums text-fg">{top.share.toFixed(1)}%</span>
          </div>
        </div>
      )}
    </div>
  )
}

function ComplexityComparison({ a, b }: { a: CompareSide; b: CompareSide }) {
  const data = [
    { metric: 'Average', a: a.avg_complexity, b: b.avg_complexity },
    { metric: 'Maximum', a: a.max_complexity, b: b.max_complexity },
  ]
  const measured = data.some((row) => row.a != null || row.b != null)

  return (
    <section id="complexity-comparison" className="card p-4">
      <header className="mb-2">
        <h2 className="text-[13px] font-semibold text-fg">Complexity comparison</h2>
        <p className="mt-0.5 text-[10px] text-muted">Estimated cyclomatic complexity · lower is not inherently better</p>
      </header>
      {!measured ? (
        <p className="py-10 text-center text-xs text-muted">Complexity was not measured in either analysis.</p>
      ) : (
        <>
          <div className="h-44 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="rgb(var(--line))" vertical={false} />
                <XAxis dataKey="metric" tick={{ fill: 'rgb(var(--muted))', fontSize: 10 }} />
                <YAxis tick={{ fill: 'rgb(var(--muted))', fontSize: 9 }} allowDecimals />
                <Tooltip
                  {...tooltipStyle}
                  formatter={(value) => [value == null ? 'Not measured' : `${formatComparisonValue(Number(value))} CC`, 'Complexity']}
                />
                <Legend wrapperStyle={{ fontSize: 10, color: 'rgb(var(--muted))' }} />
                <Bar dataKey="a" name={a.name} fill="rgb(var(--muted))" radius={[3, 3, 0, 0]} />
                <Bar dataKey="b" name={b.name} fill="rgb(var(--fg))" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-[10px] text-muted">
            Only repository-level average and maximum values are available; percentile distributions are not part of this comparison data.
          </p>
        </>
      )}
    </section>
  )
}

function StructuralSummary({ a, b }: { a: CompareSide; b: CompareSide }) {
  const rows = [
    { label: 'Directories', icon: FolderTree, a: a.directories, b: b.directories },
    { label: 'Internal dependency edges', icon: Layers, a: a.dependency_edges, b: b.dependency_edges },
    { label: 'Circular dependency groups', icon: Activity, a: a.circular_groups, b: b.circular_groups },
    { label: 'External packages', icon: Package, a: a.external_packages, b: b.external_packages },
  ]

  return (
    <section id="structural-summary" className="card p-4">
      <header className="mb-2">
        <h2 className="text-[13px] font-semibold text-fg">Structural summary</h2>
        <p className="mt-0.5 text-[10px] text-muted">Repository counts from static analysis</p>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[260px] text-[11px]">
          <thead>
            <tr className="border-b border-line text-[9px] uppercase tracking-wide text-muted">
              <th className="py-2 text-left font-medium">Metric</th>
              <th className="px-2 py-2 text-right font-medium" title={a.name}>{a.name}</th>
              <th className="py-2 text-right font-medium" title={b.name}>{b.name}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ label, icon: Icon, a: valueA, b: valueB }) => (
              <tr key={label}>
                <td className="py-2 text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {label}
                  </span>
                </td>
                <td className="px-2 py-2 text-right font-mono tabular-nums text-fg">{formatNumber(valueA)}</td>
                <td className="py-2 text-right font-mono tabular-nums text-fg">{formatNumber(valueB)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function DetailedMetrics({ a, b }: { a: CompareSide; b: CompareSide }) {
  return (
    <section id="detailed-metrics" className="card overflow-hidden">
      <header className="border-b border-line px-4 py-3">
        <h2 className="text-[13px] font-semibold text-fg">Detailed metrics</h2>
        <p className="mt-0.5 text-[10px] text-muted">Complete comparison of the available repository indicators</p>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-[12px]">
          <thead>
            <tr className="border-b border-line">
              <th className="th">Metric</th>
              <th className="th text-right font-mono">{a.name}</th>
              <th className="th text-right font-mono">{b.name}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {detailRows.map((row) => (
              <tr key={row.label} className="transition-colors hover:bg-raised/40">
                <td className="td text-muted">{row.label}</td>
                <td className="td text-right font-mono text-[11px] tabular-nums text-fg">{formatDetailValue(row.get(a))}</td>
                <td className="td text-right font-mono text-[11px] tabular-nums text-fg">{formatDetailValue(row.get(b))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default function ComparePage() {
  const list = useAsync(() => api.list(), [])
  const analyses = useMemo(
    () => (list.data ?? [])
      .filter((analysis) => analysis.status === 'completed')
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    [list.data],
  )
  const [analysisAId, setAnalysisAId] = useState('')
  const [analysisBId, setAnalysisBId] = useState('')
  const defaultAId = analyses[0]?.id ?? ''
  const defaultBId = analyses.find((analysis) => analysis.id !== defaultAId)?.id ?? ''

  useEffect(() => {
    if (!analysisAId && defaultAId) setAnalysisAId(defaultAId)
    if (!analysisBId && defaultBId) setAnalysisBId(defaultBId)
  }, [analysisAId, analysisBId, defaultAId, defaultBId])

  const comparisonRequested = Boolean(analysisAId && analysisBId && analysisAId !== analysisBId)
  const comparisonRequest = useAsync(
    () => comparisonRequested ? api.compare(analysisAId, analysisBId) : Promise.resolve(null),
    [analysisAId, analysisBId],
  )
  const analysisA = analyses.find((analysis) => analysis.id === analysisAId)
  const analysisB = analyses.find((analysis) => analysis.id === analysisBId)

  if (list.loading && !list.data) return <PageLoader label="Loading analyses…" />
  if (list.error) return <div className="p-6"><ErrorState message={list.error} onRetry={list.reload} /></div>

  return (
    <div className="mx-auto max-w-[1500px] space-y-4 px-4 py-5 sm:px-6 lg:py-6">
      <div className="space-y-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[11px] text-muted">
          <Link to="/history" className="transition-colors hover:text-fg">Analyses</Link>
          <ChevronRight className="h-3 w-3" aria-hidden="true" />
          <span className="text-fg">Compare</span>
        </nav>
        <header className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-panel text-fg">
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-fg">Compare repositories</h1>
            <p className="mt-0.5 text-xs text-muted">Compare measured size, structure, complexity and health across analysis runs.</p>
          </div>
        </header>
      </div>

      {analyses.length < 2 ? (
        <div className="card">
          <EmptyState
            icon={<ArrowLeftRight className="h-5 w-5" />}
            title="Two completed analyses are needed"
            description="Analyse at least two repositories, then compare their measured results here."
            action={<Link className="btn btn-primary" to="/">Analyse a repository</Link>}
          />
        </div>
      ) : (
        <>
          <section aria-label="Repository selection" className="grid items-center gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <RepositorySelector label="Repository A" value={analysisAId} analyses={analyses} onChange={setAnalysisAId} />
            <button
              type="button"
              onClick={() => {
                setAnalysisAId(analysisBId)
                setAnalysisBId(analysisAId)
              }}
              className="btn mx-auto h-9 w-10 p-0 md:mx-0"
              aria-label="Swap repositories"
              title="Swap repositories"
            >
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <RepositorySelector label="Repository B" value={analysisBId} analyses={analyses} onChange={setAnalysisBId} />
          </section>

          {analysisA && analysisB && (
            <section aria-label="Selected repositories" className="grid gap-3 lg:grid-cols-2">
              <RepositoryIdentity analysis={analysisA} />
              <RepositoryIdentity analysis={analysisB} />
            </section>
          )}

          {analysisAId === analysisBId ? (
            <p className="rounded-lg border border-warn/30 bg-warn/5 px-3 py-2 text-xs text-warn" role="status">
              Choose two different analyses to compare.
            </p>
          ) : (
            <>
              <nav aria-label="Comparison sections" className="flex gap-1 overflow-x-auto border-b border-line">
                {[
                  ['Overview', '#comparison-overview'],
                  ['Detailed metrics', '#detailed-metrics'],
                  ['Language mix', '#language-distribution'],
                  ['Complexity', '#complexity-comparison'],
                  ['Dependencies', '#structural-summary'],
                ].map(([label, href], index) => (
                  <a
                    key={href}
                    href={href}
                    className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-[11px] font-medium transition-colors ${
                      index === 0 ? 'border-fg text-fg' : 'border-transparent text-muted hover:text-fg'
                    }`}
                  >
                    {index === 0 && <BarChart3 className="h-3 w-3" aria-hidden="true" />}
                    {label}
                  </a>
                ))}
              </nav>

              {comparisonRequest.loading && comparisonRequested && <PageLoader label="Computing comparison…" />}
              {comparisonRequest.error && <ErrorState message={comparisonRequest.error} onRetry={comparisonRequest.reload} />}
              {comparisonRequest.data && !comparisonRequest.loading && (
                <ComparisonDashboard comparison={comparisonRequest.data} analysisA={analysisA} analysisB={analysisB} />
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

function ComparisonDashboard({
  comparison,
  analysisA,
  analysisB,
}: {
  comparison: Comparison
  analysisA: Analysis | undefined
  analysisB: Analysis | undefined
}) {
  return (
    <div className="space-y-4">
      <div id="comparison-overview" className="grid scroll-mt-4 gap-3 xl:grid-cols-12">
        <section id="metric-comparison" className="card p-4 xl:col-span-8">
          <header className="mb-2 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[13px] font-semibold text-fg">Key metric comparison</h2>
              <p className="mt-0.5 text-[10px] text-muted">Bar length is relative to the larger measured value in each row.</p>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted">
              <span className="inline-flex items-center gap-1.5" title={comparison.a.name}>
                <span className="h-2 w-2 rounded-sm bg-muted/80" />
                <span className="max-w-32 truncate">{comparison.a.name}</span>
              </span>
              <span className="inline-flex items-center gap-1.5" title={comparison.b.name}>
                <span className="h-2 w-2 rounded-sm bg-fg" />
                <span className="max-w-32 truncate">{comparison.b.name}</span>
              </span>
            </div>
          </header>
          <div className="divide-y divide-line">
            {metrics.map((metric) => <MetricBarRow key={metric.label} metric={metric} a={comparison.a} b={comparison.b} />)}
          </div>
          <p className="mt-2 border-t border-line pt-2 text-[10px] text-muted">
            Values are descriptive; larger or smaller measurements are not automatically better or worse.
          </p>
        </section>

        <div className="grid content-start gap-3 xl:col-span-4">
          <DifferencePanel a={comparison.a} b={comparison.b} />
          <HealthComparison
            a={selectedHealth(analysisA, comparison.a)}
            b={selectedHealth(analysisB, comparison.b)}
            nameA={comparison.a.name}
            nameB={comparison.b.name}
          />
        </div>
      </div>

      <div className="grid scroll-mt-4 gap-3 lg:grid-cols-2 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <LanguageDistribution comparison={comparison} />
        </div>
        <div className="xl:col-span-3">
          <ComplexityComparison a={comparison.a} b={comparison.b} />
        </div>
        <div className="xl:col-span-4">
          <StructuralSummary a={comparison.a} b={comparison.b} />
        </div>
      </div>

      <DetailedMetrics a={comparison.a} b={comparison.b} />
    </div>
  )
}
