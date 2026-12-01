import {
  ArrowUpRight, FileCode2, Gauge, GitCompare, GitFork, LayoutGrid, Network, Share2, ShieldCheck, Sparkles, Terminal,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LogoMark } from '../components/Logo'
import { Badge, SegmentedControl } from '../components/ui'
import { RepoForm } from '../features/analysis/RepoForm'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import { formatNumber, timeAgo } from '../utils/format'

type DemoMode = 'network' | 'architecture' | 'treemap'

const DEMO_NODES = [
  { id: 'app', label: 'app.py', group: 'core', lang: 'Python', color: '#38bdf8', loc: 340, nx: 155, ny: 135, r: 14, ax: 44, ay: 112 },
  { id: 'router', label: 'router.py', group: 'core', lang: 'Python', color: '#38bdf8', loc: 215, nx: 265, ny: 82, r: 12, ax: 214, ay: 52 },
  { id: 'auth', label: 'auth.ts', group: 'services', lang: 'TypeScript', color: '#818cf8', loc: 185, nx: 278, ny: 192, r: 11, ax: 214, ay: 172 },
  { id: 'models', label: 'models.py', group: 'data', lang: 'Python', color: '#38bdf8', loc: 290, nx: 392, ny: 128, r: 13, ax: 386, ay: 112 },
  { id: 'cache', label: 'cache.go', group: 'infra', lang: 'Go', color: '#2dd4bf', loc: 140, nx: 382, ny: 230, r: 9, ax: 386, ay: 204 },
  { id: 'test_app', label: 'test_app.py', group: 'tests', lang: 'Python', color: '#fbbf24', loc: 110, nx: 68, ny: 198, r: 8, ax: 44, ay: 204 },
] as const

const DEMO_EDGES: { from: string; to: string; kind: 'verified' | 'inferred' }[] = [
  { from: 'app', to: 'router', kind: 'verified' },
  { from: 'app', to: 'auth', kind: 'verified' },
  { from: 'router', to: 'models', kind: 'verified' },
  { from: 'auth', to: 'models', kind: 'verified' },
  { from: 'auth', to: 'cache', kind: 'verified' },
  { from: 'test_app', to: 'app', kind: 'inferred' },
]

function DemoPreview() {
  const [mode, setMode] = useState<DemoMode>('network')
  const [hoverId, setHoverId] = useState<string | null>('router')

  const nodeMap = new Map<string, (typeof DEMO_NODES)[number]>(DEMO_NODES.map((n) => [n.id, n]))
  const active = hoverId ? nodeMap.get(hoverId) ?? null : null
  const connectedIds = new Set<string>(hoverId ? [hoverId] : [])
  if (hoverId) {
    for (const e of DEMO_EDGES) {
      if (e.from === hoverId || e.to === hoverId) {
        connectedIds.add(e.from)
        connectedIds.add(e.to)
      }
    }
  }

  return (
    <div className="surface-group shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-teal" />
          <span className="font-mono text-xs font-medium text-fg">sample-service/architecture</span>
          <Badge tone="violet">Demo preview</Badge>
        </div>
        <SegmentedControl
          size="xs"
          ariaLabel="Preview visualization mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'network', label: 'Network', icon: <Share2 className="h-3 w-3" /> },
            { value: 'architecture', label: 'Architecture', icon: <GitFork className="h-3 w-3" /> },
            { value: 'treemap', label: 'Treemap', icon: <LayoutGrid className="h-3 w-3" /> },
          ]}
        />
      </div>

      <div className="bg-grid-subtle relative h-[280px] w-full bg-bg">
        {mode === 'treemap' ? (
          <svg viewBox="0 0 500 280" className="h-full w-full" role="img" aria-label="Demonstration treemap preview">
            <rect x="14" y="14" width="286" height="252" rx="4" fill="rgb(var(--panel))" stroke="rgb(var(--line))" />
            <rect x="15" y="15" width="284" height="20" rx="3" fill="rgb(var(--raised))" />
            <text x="23" y="29" fontSize="10" fontFamily="JetBrains Mono, monospace" fill="rgb(var(--fg))">core/</text>

            <rect x="20" y="41" width="150" height="218" rx="3" fill="#38bdf8" fillOpacity="0.22" stroke="#38bdf8" strokeOpacity="0.65"
              onMouseEnter={() => setHoverId('app')} className="cursor-pointer" />
            <text x="28" y="59" fontSize="11" fontWeight="600" fill="rgb(var(--fg))">app.py</text>
            <text x="28" y="73" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fill="rgb(var(--muted))">340 LOC</text>

            <rect x="176" y="41" width="118" height="122" rx="3" fill="#38bdf8" fillOpacity="0.2" stroke="#38bdf8" strokeOpacity="0.6"
              onMouseEnter={() => setHoverId('router')} className="cursor-pointer" />
            <text x="184" y="59" fontSize="11" fontWeight="600" fill="rgb(var(--fg))">router.py</text>
            <text x="184" y="73" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fill="rgb(var(--muted))">215 LOC</text>

            <rect x="176" y="169" width="118" height="90" rx="3" fill="#818cf8" fillOpacity="0.24" stroke="#818cf8" strokeOpacity="0.65"
              onMouseEnter={() => setHoverId('auth')} className="cursor-pointer" />
            <text x="184" y="187" fontSize="11" fontWeight="600" fill="rgb(var(--fg))">auth.ts</text>
            <text x="184" y="201" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fill="rgb(var(--muted))">185 LOC</text>

            <rect x="308" y="14" width="178" height="164" rx="4" fill="rgb(var(--panel))" stroke="rgb(var(--line))" />
            <rect x="309" y="15" width="176" height="20" rx="3" fill="rgb(var(--raised))" />
            <text x="317" y="29" fontSize="10" fontFamily="JetBrains Mono, monospace" fill="rgb(var(--fg))">data/</text>
            <rect x="314" y="41" width="166" height="131" rx="3" fill="#38bdf8" fillOpacity="0.2" stroke="#38bdf8" strokeOpacity="0.6"
              onMouseEnter={() => setHoverId('models')} className="cursor-pointer" />
            <text x="322" y="59" fontSize="11" fontWeight="600" fill="rgb(var(--fg))">models.py</text>
            <text x="322" y="73" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fill="rgb(var(--muted))">290 LOC</text>

            <rect x="308" y="186" width="178" height="80" rx="4" fill="rgb(var(--panel))" stroke="rgb(var(--line))" />
            <rect x="314" y="192" width="90" height="68" rx="3" fill="#2dd4bf" fillOpacity="0.22" stroke="#2dd4bf" strokeOpacity="0.6"
              onMouseEnter={() => setHoverId('cache')} className="cursor-pointer" />
            <text x="321" y="210" fontSize="10.5" fontWeight="600" fill="rgb(var(--fg))">cache.go</text>
            <rect x="410" y="192" width="70" height="68" rx="3" fill="#fbbf24" fillOpacity="0.18" stroke="#fbbf24" strokeOpacity="0.55"
              onMouseEnter={() => setHoverId('test_app')} className="cursor-pointer" />
            <text x="417" y="210" fontSize="10" fontWeight="600" fill="rgb(var(--fg))">test_app</text>
          </svg>
        ) : (
          <svg viewBox="0 0 500 280" className="h-full w-full" role="img" aria-label="Demonstration graph preview">
            <defs>
              <marker id="demo-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0 0L8 4L0 8z" fill="rgb(var(--accent))" />
              </marker>
              <marker id="demo-arrow-warn" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0 0L8 4L0 8z" fill="rgb(var(--warn))" />
              </marker>
            </defs>

            {DEMO_EDGES.map((e, i) => {
              const s = nodeMap.get(e.from)!
              const t = nodeMap.get(e.to)!
              const activeEdge = !hoverId || e.from === hoverId || e.to === hoverId
              const x1 = mode === 'network' ? s.nx : s.ax + 98
              const y1 = mode === 'network' ? s.ny : s.ay + 18
              const x2 = mode === 'network' ? t.nx : t.ax
              const y2 = mode === 'network' ? t.ny : t.ay + 18
              const mx = (x1 + x2) / 2
              const d = mode === 'network' ? `M${x1} ${y1} L${x2} ${y2}` : `M${x1} ${y1} C${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
              return (
                <path
                  key={i}
                  d={d}
                  fill="none"
                  stroke={e.kind === 'verified' ? 'rgb(var(--accent))' : 'rgb(var(--warn))'}
                  strokeWidth={activeEdge ? 1.7 : 1.1}
                  strokeDasharray={e.kind === 'inferred' ? '5 4' : undefined}
                  strokeOpacity={activeEdge ? 0.85 : 0.16}
                  markerEnd={mode === 'architecture' ? (e.kind === 'verified' ? 'url(#demo-arrow)' : 'url(#demo-arrow-warn)') : undefined}
                />
              )
            })}

            {DEMO_NODES.map((n) => {
              const dimmed = hoverId !== null && !connectedIds.has(n.id)
              const selected = hoverId === n.id
              if (mode === 'network') {
                return (
                  <g
                    key={n.id}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoverId(n.id)}
                    opacity={dimmed ? 0.22 : 1}
                  >
                    {selected && <circle cx={n.nx} cy={n.ny} r={n.r + 5} fill={n.color} fillOpacity="0.22" />}
                    <circle cx={n.nx} cy={n.ny} r={n.r} fill={n.color} stroke={selected ? 'rgb(var(--fg))' : 'none'} strokeWidth={1.6} />
                    <text
                      x={n.nx}
                      y={n.ny + n.r + 13}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontFamily="Inter Variable, system-ui, sans-serif"
                      fontWeight={selected ? '600' : '500'}
                      fill={selected ? 'rgb(var(--fg))' : 'rgb(var(--muted))'}
                    >
                      {n.label}
                    </text>
                  </g>
                )
              }
              return (
                <g
                  key={n.id}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverId(n.id)}
                  opacity={dimmed ? 0.24 : 1}
                >
                  <rect
                    x={n.ax}
                    y={n.ay}
                    width="98"
                    height="36"
                    rx="6"
                    fill="rgb(var(--panel))"
                    stroke={selected ? 'rgb(var(--accent))' : 'rgb(var(--line))'}
                    strokeWidth={selected ? 1.6 : 1}
                  />
                  <circle cx={n.ax + 12} cy={n.ay + 14} r="3.5" fill={n.color} />
                  <text x={n.ax + 21} y={n.ay + 17} fontSize="10.5" fontWeight="600" fill="rgb(var(--fg))">{n.label}</text>
                  <text x={n.ax + 12} y={n.ay + 29} fontSize="9" fontFamily="JetBrains Mono, monospace" fill="rgb(var(--muted))">{n.loc} LOC</text>
                </g>
              )
            })}
          </svg>
        )}

        {active && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-md border border-line bg-panel/95 px-2.5 py-1.5 text-[11px] shadow-lg">
            <span className="font-mono font-semibold text-fg">{active.group}/{active.label}</span>
            <span className="mx-1.5 text-muted">·</span>
            <span className="text-muted">{active.lang} · {active.loc} LOC</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-panel px-3.5 py-2 text-[11px] text-muted">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-accent" />Verified import</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 border-t-2 border-dashed border-warn" />Inferred heuristic</span>
        </div>
        <span>Demonstration preview — illustrative sample data only</span>
      </div>
    </div>
  )
}

const CAPABILITIES = [
  {
    icon: Network,
    title: 'Three synchronized graph modes',
    text: 'Explore repositories as an Obsidian-style force network, a structured hierarchical architecture map, or a drill-down squarified treemap.',
  },
  {
    icon: FileCode2,
    title: 'Code explorer with symbol links',
    text: 'Browse the repository tree, read syntax-highlighted files with automatic secret redaction, and jump straight to functions and classes.',
  },
  {
    icon: Gauge,
    title: 'Computed metrics & complexity',
    text: 'Lines of code, language breakdown, cyclomatic complexity distributions, and verified circular dependencies computed directly from source.',
  },
  {
    icon: ShieldCheck,
    title: 'Static-only security model',
    text: 'Repositories are treated as untrusted input. Code is never executed, packages are never installed, and ZIP uploads are sandboxed.',
  },
  {
    icon: GitCompare,
    title: 'Side-by-side comparison',
    text: 'Benchmark two analyses across file counts, complexity, test ratios, documentation coverage, and language distribution.',
  },
  {
    icon: Terminal,
    title: 'Exportable open formats',
    text: 'Export Markdown architecture reports, Mermaid diagrams, structured JSON bundles, and high-resolution PNG or SVG graphs.',
  },
]

export function Landing() {
  const recent = useAsync(() => api.list().catch(() => []), [])
  const completedRecent = (recent.data ?? []).filter((a) => a.status === 'completed').slice(0, 3)

  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="relative border-b border-line bg-bg">
        <div className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 lg:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 text-xs text-muted">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              <span>Open-source static architecture intelligence</span>
            </div>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-fg sm:text-5xl lg:text-[52px] lg:leading-[1.08]">
              Map any codebase into clear, interactive architecture.
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-[15px] leading-relaxed text-muted sm:text-base">
              Paste a GitHub repository URL or drop a ZIP archive. RepoLens statically parses imports, modules, complexity, and health indicators—without ever executing repository code.
            </p>
            <div className="mx-auto mt-8 max-w-2xl">
              <RepoForm />
            </div>
            <p className="mt-3 text-xs text-muted">
              Full static import resolution for Python, JavaScript, and TypeScript. Basic analysis for Go, Rust, Java, C, and C++.{' '}
              <Link className="font-medium text-accent hover:underline" to="/docs">Supported languages</Link>
            </p>
          </div>

          {completedRecent.length > 0 && (
            <div className="mx-auto mt-8 max-w-2xl">
              <div className="mb-2 flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-muted">
                <span>Recent analyses</span>
                <Link to="/history" className="inline-flex items-center gap-1 normal-case text-accent hover:underline">
                  View all <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="surface-group divide-y divide-line">
                {completedRecent.map((a) => (
                  <Link
                    key={a.id}
                    to={`/analysis/${a.id}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors hover:bg-raised"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-ok" />
                      <span className="truncate font-mono font-medium text-fg">{a.name}</span>
                      {a.branch && <Badge>{a.branch}</Badge>}
                    </div>
                    <div className="flex shrink-0 items-center gap-3 text-muted">
                      {a.summary && <span className="hidden font-mono sm:inline">{formatNumber(a.summary.files)} files · {formatNumber(a.summary.lines_of_code)} LOC</span>}
                      <span>{timeAgo(a.created_at)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Interactive Graph Preview */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)]">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-accent">Architecture visualization</div>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
              Verified imports separated from heuristic guesses.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Every edge in RepoLens is labelled by how it was discovered. Static import statements render as verified dependencies, while test-to-source naming or heuristic links are marked inferred—never fabricated or hidden.
            </p>
            <dl className="mt-6 space-y-3 border-t border-line pt-5 text-xs">
              <div className="flex items-start gap-3">
                <dt className="w-24 shrink-0 font-mono font-medium text-fg">Network</dt>
                <dd className="text-muted">Force-directed module constellations with zoom-aware labels and neighbor focus.</dd>
              </div>
              <div className="flex items-start gap-3">
                <dt className="w-24 shrink-0 font-mono font-medium text-fg">Architecture</dt>
                <dd className="text-muted">Balanced directional DAG with expandable folder groups and cycle detection.</dd>
              </div>
              <div className="flex items-start gap-3">
                <dt className="w-24 shrink-0 font-mono font-medium text-fg">Treemap</dt>
                <dd className="text-muted">Nested directory sizing by LOC or bytes with complexity heat coloring.</dd>
              </div>
            </dl>
          </div>
          <DemoPreview />
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6" aria-label="Capabilities">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-teal">Built for engineers</div>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-fg">Understand unfamiliar repositories in minutes.</h2>
          </div>
          <Link to="/docs" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
            Read the methodology <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="surface-group grid divide-y divide-line sm:grid-cols-2 sm:divide-x lg:grid-cols-3">
          {CAPABILITIES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="p-5 transition-colors hover:bg-raised/40">
              <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-md border border-line bg-raised text-accent">
                <Icon className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-semibold text-fg">{title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-line bg-panel/50">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-muted sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2.5">
            <LogoMark size={20} />
            <span className="font-medium text-fg">RepoLens</span>
            <span>·</span>
            <span>Open-source static code analysis (MIT)</span>
          </div>
          <nav className="flex flex-wrap items-center gap-4" aria-label="Footer">
            <Link to="/history" className="hover:text-fg">Analyses</Link>
            <Link to="/compare" className="hover:text-fg">Compare</Link>
            <Link to="/docs" className="hover:text-fg">Documentation</Link>
            <Link to="/settings" className="hover:text-fg">Settings</Link>
            <a href={api.docsUrl} target="_blank" rel="noreferrer" className="hover:text-fg">OpenAPI</a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
