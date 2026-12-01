import {
  Activity, AlertTriangle, ArrowRight, Code2, FileCode2, Files, GitFork, Layers, Network,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../components/ui'
import { RepositoryGraphPreview } from '../features/overview/RepositoryGraphPreview'
import { formatBytes, formatNumber } from '../utils/format'
import { useAnalysis } from './AnalysisLayout'
import './Overview.css'

const LANGUAGE_SHADES = ['#f5f5f5', '#ceced2', '#aaaab0', '#898990', '#707078', '#55555d', '#a0a0a6', '#7b7b82']

type OverviewPanelProps = {
  id?: string
  icon: LucideIcon
  title: string
  subtitle: string
  className?: string
  action?: ReactNode
  children: ReactNode
}

function OverviewPanel({ id, icon: Icon, title, subtitle, className = '', action, children }: OverviewPanelProps) {
  return (
    <section id={id} className={`overview-panel ${className}`}>
      <header className="overview-panel-header">
        <Icon aria-hidden="true" />
        <div className="overview-panel-heading">
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        {action && <div className="overview-panel-action">{action}</div>}
      </header>
      <div className="overview-panel-body">{children}</div>
    </section>
  )
}

export function Overview() {
  const { id, overview: o } = useAnalysis()
  const totals = o.analytics.totals
  const graph = o.analytics.graph
  const mostConnected = o.analytics.most_connected[0]
  const metrics: { label: string; value: string; detail: string; icon: LucideIcon }[] = [
    { label: 'Files', value: formatNumber(totals.files), detail: `${formatNumber(totals.directories)} directories`, icon: Files },
    { label: 'Lines of code', value: formatNumber(totals.lines_of_code), detail: `${formatNumber(totals.comment_lines)} comments`, icon: Code2 },
    { label: 'Symbols', value: formatNumber(totals.functions + totals.classes), detail: `${formatNumber(totals.functions)} functions · ${formatNumber(totals.classes)} classes`, icon: Layers },
    { label: 'Dependencies', value: formatNumber(graph.edges_verified), detail: `${formatNumber(graph.edges_inferred)} inferred · ${formatNumber(graph.circular_dependency_groups)} cycles`, icon: GitFork },
    {
      label: 'Avg complexity',
      value: o.analytics.complexity.average == null ? '—' : o.analytics.complexity.average.toFixed(2),
      detail: o.analytics.complexity.max == null ? 'Not measured' : `Max CC ${o.analytics.complexity.max}`,
      icon: Activity,
    },
  ]

  const architectureFacts = o.patterns.length > 0
    ? o.patterns.slice(0, 3).map((pattern) => ({
      title: pattern.name,
      detail: pattern.evidence,
      category: pattern.basis,
      icon: Layers,
    }))
    : [
      {
        title: `${formatNumber(graph.circular_dependency_groups)} circular dependency groups`,
        detail: `${formatNumber(o.analytics.circular_dependencies.length)} verified import cycles`,
        category: 'Dependencies',
        icon: GitFork,
      },
      {
        title: `${formatNumber(graph.weak_components)} connected components`,
        detail: `${formatNumber(graph.nodes)} modules in the dependency graph`,
        category: 'Network',
        icon: Network,
      },
      ...(mostConnected ? [{
        title: mostConnected.path,
        detail: `${formatNumber(mostConnected.in)} inbound · ${formatNumber(mostConnected.out)} outbound dependencies`,
        category: 'Most connected',
        icon: Activity,
      }] : []),
    ]

  const issues = o.insights.slice(0, 3)

  return (
    <div className="overview-dashboard">
      {o.meta.warnings.length > 0 && (
        <div className="overview-analysis-warnings" role="status">
          <AlertTriangle aria-hidden="true" />
          <div>{o.meta.warnings.map((warning) => <p key={warning}>{warning}</p>)}</div>
        </div>
      )}

      <section className="overview-metrics" aria-label="Repository metrics">
        {metrics.map(({ label, value, detail, icon: Icon }) => (
          <article className="overview-metric-card" key={label}>
            <div className="overview-metric-label">
              <span>{label}</span>
              <Icon aria-hidden="true" />
            </div>
            <div className="overview-metric-value">{value}</div>
            <p>{detail}</p>
          </article>
        ))}
      </section>

      <div className="overview-main-grid">
        <RepositoryGraphPreview analysisId={id} />

        <OverviewPanel
          icon={Activity}
          title="Language mix"
          subtitle="Based on non-blank, non-comment LOC"
          className="overview-language-panel"
        >
          {o.analytics.languages.length === 0 ? (
            <p className="overview-empty">No source code detected.</p>
          ) : (
            <>
              <div className="overview-language-bar" aria-hidden="true">
                {o.analytics.languages.map((language, index) => (
                  <span
                    key={language.language}
                    style={{ flexBasis: `${language.pct_code}%`, backgroundColor: LANGUAGE_SHADES[index % LANGUAGE_SHADES.length] }}
                  />
                ))}
              </div>
              <ul className="overview-language-list">
                {o.analytics.languages.slice(0, 7).map((language, index) => (
                  <li key={language.language}>
                    <span className="overview-language-dot" style={{ backgroundColor: LANGUAGE_SHADES[index % LANGUAGE_SHADES.length] }} />
                    <span className="overview-language-name">{language.language}</span>
                    <span className="overview-language-count">{formatNumber(language.code)}</span>
                    <span className="overview-language-percent">{language.pct_code}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </OverviewPanel>
      </div>

      <div className="overview-detail-grid">
        <OverviewPanel id="architecture-insights" icon={Layers} title="Architecture insights" subtitle="Static rules and structure analysis">
          {architectureFacts.length === 0 ? (
            <p className="overview-empty">No architecture signals were produced for this repository.</p>
          ) : (
            <ul className="overview-fact-list">
              {architectureFacts.map(({ title, detail, category, icon: Icon }) => (
                <li key={`${category}-${title}`}>
                  <Icon aria-hidden="true" />
                  <div className="overview-fact-copy">
                    <p title={title}>{title}</p>
                    <span title={detail}>{detail}</span>
                  </div>
                  <Badge>{category}</Badge>
                </li>
              ))}
            </ul>
          )}
        </OverviewPanel>

        <OverviewPanel icon={FileCode2} title="Detected technologies" subtitle="From manifests and static analysis">
          {o.technologies.length === 0 ? (
            <p className="overview-empty">No known technologies were detected.</p>
          ) : (
            <ul className="overview-technology-list">
              {o.technologies.slice(0, 4).map((technology) => (
                <li key={technology.name}>
                  <span className="overview-technology-name">{technology.name}</span>
                  <Badge>{technology.category}</Badge>
                  <Badge>{technology.heuristic ? 'heuristic' : 'declared'}</Badge>
                  {technology.evidence[0] && <span className="overview-technology-evidence" title={technology.evidence.join('\n')}>{technology.evidence[0]}</span>}
                </li>
              ))}
            </ul>
          )}
        </OverviewPanel>

        <OverviewPanel
          icon={AlertTriangle}
          title="Potential issues"
          subtitle="Review findings from static analysis"
          action={<Link className="overview-panel-link" to="health">Health details <ArrowRight aria-hidden="true" /></Link>}
        >
          {issues.length === 0 ? (
            <p className="overview-empty">No review findings were produced for this analysis.</p>
          ) : (
            <ul className="overview-issue-list">
              {issues.map((issue) => (
                <li key={issue.id}>
                  <span className={`overview-issue-indicator${issue.severity === 'warning' ? ' is-warning' : ''}`} aria-hidden="true" />
                  <div className="overview-issue-copy">
                    <p>{issue.title}</p>
                    <span>{issue.description}</span>
                  </div>
                  <Badge>{issue.severity === 'warning' ? 'Warning' : 'Info'}</Badge>
                </li>
              ))}
            </ul>
          )}
        </OverviewPanel>
      </div>

      <p className="overview-analysis-meta">
        Analysed {new Date(o.meta.analyzed_at).toLocaleString()} · {formatBytes(totals.size_bytes)} of text analysed · RepoLens {o.meta.repolens_version}
      </p>
    </div>
  )
}
