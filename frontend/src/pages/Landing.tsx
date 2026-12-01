import { FileCode2, Gauge, GitCompare, Network, ShieldCheck, Workflow } from 'lucide-react'
import { Link } from 'react-router-dom'
import { LogoMark } from '../components/Logo'
import { RepoForm } from '../features/analysis/RepoForm'

const features = [
  { icon: Network, title: 'Interactive architecture graph', text: 'Files, folders and modules as an explorable dependency map. Verified imports are separated from inferred relationships.' },
  { icon: FileCode2, title: 'Repository explorer', text: 'Browse the tree, preview highlighted code and see each file’s dependencies, functions and classes.' },
  { icon: Gauge, title: 'Metrics from real analysis', text: 'Lines of code, language mix, estimated complexity, circular dependencies — computed, never made up.' },
  { icon: Workflow, title: 'Rule-based insights', text: 'Potentially unused modules, tight coupling, large files. Heuristics are always labelled as heuristics.' },
  { icon: GitCompare, title: 'Compare repositories', text: 'Put two analyses side by side: size, languages, complexity, documentation and testing indicators.' },
  { icon: ShieldCheck, title: 'Safe by design', text: 'Static analysis only. Repository code is never executed and dependencies are never installed.' },
]

function Illustration() {
  const nodes = [[70, 60, 'api'], [200, 30, 'routes'], [200, 100, 'service'], [340, 60, 'models'], [340, 130, 'utils']] as const
  const edges = [[0, 1], [0, 2], [1, 2], [2, 3], [2, 4], [3, 4]]
  return (
    <svg viewBox="0 0 430 170" className="w-full" role="img" aria-label="Illustration of a dependency graph">
      <defs><marker id="ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" fill="rgb(var(--muted))" /></marker></defs>
      {edges.map(([a, b], i) => (
        <line key={i} x1={nodes[a][0] + 38} y1={nodes[a][1]} x2={nodes[b][0] - 38} y2={nodes[b][1]} stroke="rgb(var(--muted))" strokeWidth="1.2"
          strokeDasharray={i === 5 ? '4 3' : undefined} markerEnd="url(#ar)" />
      ))}
      {nodes.map(([x, y, l]) => (
        <g key={l}><rect x={x - 38} y={y - 14} width="76" height="28" rx="6" fill="rgb(var(--raised))" stroke="rgb(var(--accent))" strokeOpacity="0.6" />
          <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fill="rgb(var(--fg))" fontFamily="JetBrains Mono, monospace">{l}</text></g>
      ))}
    </svg>
  )
}

export function Landing() {
  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 pt-16">
      <section className="text-center">
        <div className="mb-4 flex justify-center"><LogoMark size={52} /></div>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Turn repositories into<br /><span className="text-accent">interactive architecture maps.</span></h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-muted">Paste a public GitHub repository or upload a ZIP. RepoLens statically analyses the code and shows how it fits together, so you can understand an unfamiliar codebase in minutes.</p>
        <div className="mx-auto mt-8 max-w-2xl"><RepoForm /></div>
        <p className="mt-3 text-xs text-muted">Python, JavaScript and TypeScript get full analysis. Java, C, C++, Go and Rust get basic analysis. See <Link className="text-accent hover:underline" to="/docs">supported languages</Link>.</p>
      </section>

      <section className="mt-16 grid items-center gap-8 md:grid-cols-2">
        <div>
          <h2 className="text-xl font-semibold">See the structure, not just the files</h2>
          <p className="mt-2 text-muted">Solid edges are verified imports resolved from source. Dashed edges are inferred relationships (for example a test file that appears to cover a module) and are labelled as such everywhere in the interface.</p>
        </div>
        <div className="card p-3"><Illustration /><p className="text-center text-[11px] text-muted">Illustration only — not real analysis data</p></div>
      </section>

      <section className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Features">
        {features.map(({ icon: Icon, title, text }) => (
          <div key={title} className="card p-4">
            <Icon className="mb-2 h-5 w-5 text-teal" />
            <h3 className="font-semibold">{title}</h3>
            <p className="mt-1 text-[13px] text-muted">{text}</p>
          </div>
        ))}
      </section>
    </div>
  )
}
