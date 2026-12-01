import {
  ArrowDown, ArrowRight, ArrowUpRight, FileCode2, Gauge, GitCompare, GitFork, Github, LayoutGrid, Menu, Network, Share2, ShieldCheck, Sparkles, Terminal, X,
} from 'lucide-react'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { LogoMark } from '../components/Logo'
import { GalaxyNetwork } from '../components/landing/GalaxyNetwork'
import { Badge } from '../components/ui'
import { PixelMosaic } from '../components/landing/PixelMosaic'
import { PixelWordmark } from '../components/landing/PixelWordmark'
import { RepoForm } from '../features/analysis/RepoForm'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import { formatNumber, timeAgo } from '../utils/format'
import './Landing.css'

type DemoMode = 'network' | 'architecture' | 'treemap' | 'explorer' | 'analytics'

const DEMO_NODES = [
  { id: 'app', label: 'app.py', group: 'core', lang: 'Python', color: '#dce4e9', nx: 155, ny: 135, r: 10, ax: 44, ay: 112 },
  { id: 'router', label: 'router.py', group: 'core', lang: 'Python', color: '#b8c5ce', nx: 265, ny: 82, r: 8, ax: 214, ay: 52 },
  { id: 'auth', label: 'auth.ts', group: 'services', lang: 'TypeScript', color: '#eef1f3', nx: 278, ny: 192, r: 7.5, ax: 214, ay: 172 },
  { id: 'models', label: 'models.py', group: 'data', lang: 'Python', color: '#c4d0d7', nx: 392, ny: 128, r: 8, ax: 386, ay: 112 },
  { id: 'cache', label: 'cache.go', group: 'infra', lang: 'Go', color: '#94a4ae', nx: 382, ny: 230, r: 6, ax: 386, ay: 204 },
  { id: 'test_app', label: 'test_app.py', group: 'tests', lang: 'Python', color: '#aebbc4', nx: 68, ny: 198, r: 5.5, ax: 44, ay: 204 },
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
    <div className="lp-preview">
      <div className="lp-preview-top">
        <div className="lp-preview-title">
          <span className="lp-live-dot" />
          <span className="font-mono">repository / structure</span>
          <span className="lp-sample-label">illustrative preview</span>
        </div>
        <div className="lp-view-tabs" role="group" aria-label="Repository views">
          {([
            ['network', 'Network', Share2],
            ['architecture', 'Architecture', GitFork],
            ['treemap', 'Treemap', LayoutGrid],
            ['explorer', 'Explorer', FileCode2],
            ['analytics', 'Analytics', Gauge],
          ] as const).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              className="lp-view-tab"
              onClick={() => setMode(value)}
            >
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={`lp-preview-stage lp-preview-${mode}`}>
        {mode === 'treemap' ? (
          <svg viewBox="0 0 500 280" className="h-full w-full" role="img" aria-label="Demonstration treemap preview">
            <rect x="14" y="14" width="286" height="252" rx="4" fill="rgb(var(--panel))" stroke="rgb(var(--line))" />
            <rect x="15" y="15" width="284" height="20" rx="3" fill="rgb(var(--raised))" />
            <text x="23" y="29" fontSize="10" fontFamily="JetBrains Mono, monospace" fill="rgb(var(--fg))">core/</text>

            <rect x="20" y="41" width="150" height="218" rx="3" fill="#dce4e9" fillOpacity="0.13" stroke="#dce4e9" strokeOpacity="0.5"
              onMouseEnter={() => setHoverId('app')} className="cursor-pointer" />
            <text x="28" y="59" fontSize="11" fontWeight="600" fill="rgb(var(--fg))">app.py</text>

            <rect x="176" y="41" width="118" height="122" rx="3" fill="#b8c5ce" fillOpacity="0.13" stroke="#b8c5ce" strokeOpacity="0.45"
              onMouseEnter={() => setHoverId('router')} className="cursor-pointer" />
            <text x="184" y="59" fontSize="11" fontWeight="600" fill="rgb(var(--fg))">router.py</text>

            <rect x="176" y="169" width="118" height="90" rx="3" fill="#eef1f3" fillOpacity="0.12" stroke="#eef1f3" strokeOpacity="0.45"
              onMouseEnter={() => setHoverId('auth')} className="cursor-pointer" />
            <text x="184" y="187" fontSize="11" fontWeight="600" fill="rgb(var(--fg))">auth.ts</text>

            <rect x="308" y="14" width="178" height="164" rx="4" fill="rgb(var(--panel))" stroke="rgb(var(--line))" />
            <rect x="309" y="15" width="176" height="20" rx="3" fill="rgb(var(--raised))" />
            <text x="317" y="29" fontSize="10" fontFamily="JetBrains Mono, monospace" fill="rgb(var(--fg))">data/</text>
            <rect x="314" y="41" width="166" height="131" rx="3" fill="#c4d0d7" fillOpacity="0.12" stroke="#c4d0d7" strokeOpacity="0.45"
              onMouseEnter={() => setHoverId('models')} className="cursor-pointer" />
            <text x="322" y="59" fontSize="11" fontWeight="600" fill="rgb(var(--fg))">models.py</text>

            <rect x="308" y="186" width="178" height="80" rx="4" fill="rgb(var(--panel))" stroke="rgb(var(--line))" />
            <rect x="314" y="192" width="90" height="68" rx="3" fill="#94a4ae" fillOpacity="0.14" stroke="#94a4ae" strokeOpacity="0.45"
              onMouseEnter={() => setHoverId('cache')} className="cursor-pointer" />
            <text x="321" y="210" fontSize="10.5" fontWeight="600" fill="rgb(var(--fg))">cache.go</text>
            <rect x="410" y="192" width="70" height="68" rx="3" fill="#aebbc4" fillOpacity="0.12" stroke="#aebbc4" strokeOpacity="0.45"
              onMouseEnter={() => setHoverId('test_app')} className="cursor-pointer" />
            <text x="417" y="210" fontSize="10" fontWeight="600" fill="rgb(var(--fg))">test_app</text>
          </svg>
        ) : mode === 'network' || mode === 'architecture' ? (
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
                  strokeWidth={activeEdge ? 1.35 : 0.9}
                  strokeDasharray={e.kind === 'inferred' ? '5 4' : undefined}
                  strokeOpacity={activeEdge ? 0.9 : 0.28}
                  markerEnd={mode === 'architecture' ? (e.kind === 'verified' ? 'url(#demo-arrow)' : 'url(#demo-arrow-warn)') : undefined}
                  className={mode === 'network' ? 'lp-network-link' : undefined}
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
                      fontSize="10"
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
                </g>
              )
            })}
          </svg>
        ) : mode === 'explorer' ? (
          <div className="lp-explorer-preview" role="img" aria-label="Illustrative code explorer with a repository file tree and source preview">
            <div className="lp-file-tree">
              <span className="lp-tree-heading">PROJECT</span>
              <span className="lp-tree-row lp-tree-folder">⌄ &nbsp;src</span>
              <span className="lp-tree-row lp-tree-file lp-tree-active">◇ &nbsp;app.py</span>
              <span className="lp-tree-row lp-tree-file">◇ &nbsp;router.py</span>
              <span className="lp-tree-row lp-tree-folder">⌄ &nbsp;tests</span>
              <span className="lp-tree-row lp-tree-file">◇ &nbsp;test_app.py</span>
            </div>
            <div className="lp-code-preview">
              <div className="lp-code-header"><span>src / app.py</span><span>Python</span></div>
              <pre><code><span className="lp-code-muted">from</span> core <span className="lp-code-muted">import</span> router{'\n\n'}app = create_app(){'\n'}app.include_router(router){'\n\n'}<span className="lp-code-muted">if</span> __name__ == <span className="lp-code-string">"__main__"</span>:{'\n'}    app.run()</code></pre>
              <div className="lp-symbol-note"><span className="lp-live-dot" />Symbols and references are linked to source</div>
            </div>
          </div>
        ) : (
          <div className="lp-analytics-preview" role="img" aria-label="Illustrative repository analytics charts">
            <div className="lp-chart-card">
              <span className="lp-chart-title">Complexity distribution</span>
              <div className="lp-chart-bars" aria-hidden="true">
                {[38, 57, 48, 76, 63, 90, 53, 69, 43, 61, 35, 51, 72, 46, 58, 31, 65, 42].map((height, index) => (
                  <i key={index} style={{ height: `${height}%` }} />
                ))}
              </div>
              <div className="lp-chart-axis"><span>LOW</span><span>COMPLEXITY</span><span>HIGH</span></div>
            </div>
            <div className="lp-chart-card lp-chart-secondary">
              <span className="lp-chart-title">Language composition</span>
              <div className="lp-language-chart" aria-hidden="true"><i /><i /><i /><i /></div>
              <div className="lp-language-legend"><span>Python</span><span>TypeScript</span><span>Go</span><span>Other</span></div>
            </div>
          </div>
        )}

        {(mode === 'network' || mode === 'architecture') && active && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-md border border-line bg-panel/95 px-2.5 py-1.5 text-[11px] shadow-lg">
            <span className="font-mono font-semibold text-fg">{active.group}/{active.label}</span>
            <span className="mx-1.5 text-muted">·</span>
            <span className="text-muted">{active.lang}</span>
          </div>
        )}
      </div>

      <div className="lp-preview-footer">
        <div className="lp-legend">
          <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-accent" />Verified import</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 border-t-2 border-dashed border-warn" />Inferred heuristic</span>
        </div>
        <span>Illustrative sample data — your analysis is computed from source.</span>
      </div>
    </div>
  )
}

function ScanDemo() {
  const steps = [
    { file: 'src/app.py', label: 'Reading source files', state: 'done' },
    { file: 'core/router.py', label: 'Resolving imports', state: 'active' },
    { file: 'tests/test_app.py', label: 'Mapping relationships', state: 'pending' },
  ]

  return (
    <aside className="lp-scan-demo" aria-label="Illustrative repository scanning animation">
      <div className="lp-scan-heading"><span className="lp-scan-mark"><Sparkles aria-hidden="true" /></span><span>From source to structure</span></div>
      <div className="lp-scan-line"><span />STATIC ANALYSIS <span className="lp-scan-status">SCANNING</span></div>
      <div className="lp-scan-steps">
        {steps.map((step) => (
          <div key={step.file} className={`lp-scan-step lp-scan-${step.state}`}>
            <span className="lp-scan-indicator">{step.state === 'done' ? '✓' : step.state === 'active' ? '' : '·'}</span>
            <span className="lp-scan-file">{step.file}</span>
            <span className="lp-scan-label">{step.label}</span>
          </div>
        ))}
      </div>
      <div className="lp-scan-progress" aria-hidden="true"><span /></div>
      <p>Illustrative flow. Repository code is parsed, never executed.</p>
    </aside>
  )
}

const CAPABILITIES = [
  {
    icon: Network,
    title: 'Network, architecture and treemap',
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
  const rootRef = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const reveals = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'))
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion || !('IntersectionObserver' in window)) {
      reveals.forEach((element) => element.setAttribute('data-visible', ''))
      return
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.setAttribute('data-visible', '')
        observer.unobserve(entry.target)
      })
    }, { threshold: 0.12 })
    reveals.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  function navigateWithinPage(event: MouseEvent<HTMLDivElement>) {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]')
    if (!link || !rootRef.current) return
    const section = rootRef.current.querySelector<HTMLElement>(link.getAttribute('href') || '')
    if (!section) return
    event.preventDefault()
    setMenuOpen(false)
    section.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    })
  }

  return (
    <div ref={rootRef} className="landing-page" onClick={navigateWithinPage}>
      <header className="lp-nav">
        <Link to="/" className="lp-brand" aria-label="RepoLens home">
          <LogoMark size={25} /><span>RepoLens</span>
        </Link>
        <nav className="lp-nav-links" aria-label="Main navigation">
          <a href="#visualizations">Product</a>
          <a href="#features">Capabilities</a>
          <Link to="/docs">Docs</Link>
        </nav>
        <div className="lp-nav-actions">
          <a className="lp-nav-github" href="https://github.com/Vivekch70770/RepoLens" target="_blank" rel="noreferrer">
            <Github aria-hidden="true" /><span>GitHub</span>
          </a>
          <Link to="/history" className="lp-nav-history">Analyses</Link>
          <a className="lp-nav-cta" href="#repository">Analyze a repo <ArrowRight aria-hidden="true" /></a>
          <button
            type="button"
            className="lp-menu-toggle"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
        {menuOpen && (
          <nav className="lp-mobile-menu" aria-label="Mobile navigation">
            <a href="#visualizations">Product <ArrowRight aria-hidden="true" /></a>
            <a href="#features">Capabilities <ArrowRight aria-hidden="true" /></a>
            <Link to="/docs">Documentation <ArrowRight aria-hidden="true" /></Link>
            <Link to="/history">Your analyses <ArrowRight aria-hidden="true" /></Link>
            <a href="https://github.com/Vivekch70770/RepoLens" target="_blank" rel="noreferrer">GitHub <Github aria-hidden="true" /></a>
          </nav>
        )}
      </header>

      <div className="lp-main">
        <section className="lp-hero" id="top">
          <div className="lp-container">
            <div className="lp-hero-layout">
              <div className="lp-hero-copy">
                <div className="lp-eyebrow"><span className="lp-eyebrow-mark"><Sparkles aria-hidden="true" /></span>STATIC REPOSITORY INTELLIGENCE</div>
                <h1>See beyond<br />the code.</h1>
                <p>Turn any repository into a living map of its architecture, dependencies, and health.</p>
                <div className="lp-hero-panel" aria-label="Analyze a GitHub repository or ZIP archive">
                  <PixelMosaic />
                  <div className="lp-panel-label"><span>REPOLENS / SOURCE MAP</span><span>01 — ANALYZE</span></div>
                  <div className="lp-panel-content">
                    <div className="lp-form-panel" id="repository">
                      <RepoForm />
                    </div>
                  </div>
                  <div className="lp-panel-foot"><span>STATIC BY DESIGN</span><span>YOUR CODE IS NEVER EXECUTED</span></div>
                </div>
                <p className="lp-language-note">
                  Full import resolution for Python, JavaScript and TypeScript.{' '}
                  <Link to="/docs">Explore supported languages <ArrowUpRight aria-hidden="true" /></Link>
                </p>
              </div>
              <div className="lp-hero-visual" role="group" aria-label="Repository scanning and dependency graph preview">
                <div className="lp-galaxy-caption"><span className="lp-live-dot" />DEPENDENCY NETWORK <span>LIVE PREVIEW</span></div>
                <GalaxyNetwork />
                <ScanDemo />
              </div>
            </div>

            {completedRecent.length > 0 && (
              <div className="lp-recent lp-reveal" data-reveal>
                <div className="lp-recent-label">
                  <span>Pick up where you left off</span>
                  <Link to="/history">View all analyses <ArrowUpRight aria-hidden="true" /></Link>
                </div>
                <div className="lp-recent-list">
                  {completedRecent.map((analysis) => (
                    <Link key={analysis.id} to={`/analysis/${analysis.id}`} className="lp-recent-item">
                      <span className="lp-live-dot" />
                      <span className="lp-recent-name">{analysis.name}</span>
                      {analysis.branch && <Badge>{analysis.branch}</Badge>}
                      <span className="lp-recent-time">{timeAgo(analysis.created_at)}</span>
                      {analysis.summary && <span className="lp-recent-summary">{formatNumber(analysis.summary.files)} files · {formatNumber(analysis.summary.lines_of_code)} LOC</span>}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
          <a className="lp-scroll-hint" href="#visualizations"><span>SCROLL TO EXPLORE</span><ArrowDown aria-hidden="true" /></a>
        </section>

        <section className="lp-section lp-visualizations" id="visualizations">
          <div className="lp-container">
            <div className="lp-section-heading lp-reveal" data-reveal>
              <div className="lp-eyebrow">A REPOSITORY, REVEALED</div>
              <h2>One codebase.<br /><span>Five ways to see it.</span></h2>
              <p>Move from the shape of the whole system to the detail inside a single file. Every view is grounded in the code.</p>
            </div>
            <div className="lp-reveal" data-reveal><DemoPreview /></div>
            <div className="lp-view-list" aria-label="Repository views">
              {[
                ['01', 'Network', 'Follow verified imports between modules.'],
                ['02', 'Architecture', 'Read direction, hierarchy and cycles.'],
                ['03', 'Treemap', 'See directory shape and complexity.'],
                ['04', 'Explorer', 'Open source with linked symbols.'],
                ['05', 'Analytics', 'Inspect language and health signals.'],
              ].map(([index, title, description]) => (
                <div key={title} className="lp-view-item lp-reveal" data-reveal>
                  <span className="lp-view-index">{index}</span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section lp-method" id="approach">
          <div className="lp-container lp-method-layout">
            <div className="lp-section-heading lp-reveal" data-reveal>
              <div className="lp-eyebrow">STATIC ANALYSIS, NOT EXECUTION</div>
              <h2>Clarity from the source.<br /><span>Nothing hidden.</span></h2>
              <p>RepoLens examines source and project structure, then gives you traceable relationships—not a black-box summary.</p>
            </div>
            <div className="lp-method-list">
              {[
                ['01', 'Connect a repository', 'Paste a public or private GitHub URL, choose a branch, or upload a ZIP archive.'],
                ['02', 'Resolve what can be proven', 'Imports found in source are distinguished from links inferred by static heuristics.'],
                ['03', 'Explore with context', 'Move between the graph, architecture, treemap, source explorer and computed analytics.'],
              ].map(([index, title, description]) => (
                <article key={index} className="lp-method-item lp-reveal" data-reveal>
                  <span>{index}</span>
                  <div><h3>{title}</h3><p>{description}</p></div>
                  <ArrowUpRight aria-hidden="true" />
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section lp-features" id="features" aria-label="Capabilities">
          <div className="lp-container">
            <div className="lp-features-heading lp-reveal" data-reveal>
              <div><div className="lp-eyebrow">BUILT FOR THE WAY ENGINEERS THINK</div><h2>Get the whole picture.<br /><span>Keep the evidence.</span></h2></div>
              <Link to="/docs" className="lp-text-link">Read the methodology <ArrowUpRight aria-hidden="true" /></Link>
            </div>
            <div className="lp-capability-grid">
              {CAPABILITIES.map(({ icon: Icon, title, text }, index) => (
                <article key={title} className="lp-capability lp-reveal" data-reveal>
                  <span className="lp-capability-index">0{index + 1}</span>
                  <Icon aria-hidden="true" />
                  <h3>{title}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-final-cta">
          <PixelMosaic scene="bloom" />
          <div className="lp-final-cta-content lp-reveal" data-reveal>
            <div className="lp-eyebrow">MAKE THE UNFAMILIAR FAMILIAR</div>
            <h2>Your next repository,<br />understood.</h2>
            <a className="lp-nav-cta lp-final-button" href="#repository">Explore a codebase <ArrowRight aria-hidden="true" /></a>
          </div>
        </section>
      </div>

      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-intro">
            <Link to="/" className="lp-footer-brand" aria-label="RepoLens home"><LogoMark size={24} /><span>RepoLens</span></Link>
            <p>Static code analysis. Open source under the MIT license.</p>
          </div>
          <PixelWordmark text="RepoLens" />
          <div className="lp-footer-bottom">
            <span>SEE THE SHAPE OF YOUR CODE.</span>
            <nav aria-label="Footer navigation">
              <Link to="/history">Analyses</Link>
              <Link to="/compare">Compare</Link>
              <Link to="/docs">Documentation</Link>
              <Link to="/settings">Settings</Link>
              <a href={api.docsUrl} target="_blank" rel="noreferrer">OpenAPI</a>
            </nav>
            <span>© RepoLens</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
