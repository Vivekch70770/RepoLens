import { Moon, Sun } from 'lucide-react'
import { ErrorState, PageLoader, Section } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import { useUi } from '../stores/ui'

export default function SettingsPage() {
  const ui = useUi()
  const cfg = useAsync(() => api.config(), [])

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-fg">Settings</h1>
        <p className="mt-0.5 text-xs text-muted">Configure workspace appearance, graph defaults, session authentication, and inspect server limits.</p>
      </div>

      <Section title="Appearance" subtitle="Choose your preferred interface contrast theme">
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Theme">
          {(['dark', 'light'] as const).map((t) => {
            const active = ui.theme === t
            const Icon = t === 'dark' ? Moon : Sun
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => ui.setTheme(t)}
                className={`flex items-center gap-3 rounded-lg border p-3.5 text-left transition-all ${
                  active ? 'border-accent bg-accent/10 ring-1 ring-accent/40' : 'border-line bg-bg hover:border-fg/20'
                }`}
              >
                <div className={`flex h-9 w-9 items-center justify-center rounded-md border ${
                  t === 'dark' ? 'border-zinc-700 bg-zinc-950 text-zinc-100' : 'border-zinc-300 bg-white text-zinc-900'
                }`}>
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-fg">{t === 'dark' ? 'Dark (Charcoal)' : 'Light (Paper)'}</div>
                  <div className="text-[11px] text-muted">{t === 'dark' ? 'Near-black neutral canvas' : 'High-contrast crisp light surface'}</div>
                </div>
              </button>
            )
          })}
        </div>
      </Section>

      <Section title="Graph defaults">
        <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-fg">
          <input
            type="checkbox"
            className="accent-accent"
            checked={ui.showInferredByDefault}
            onChange={(e) => ui.setShowInferredByDefault(e.target.checked)}
          />
          <span>Show inferred relationships in graphs by default</span>
        </label>
        <p className="mt-1.5 pl-6 text-xs text-muted">
          Inferred edges represent heuristic test-to-module or include links and are always drawn dashed.
        </p>
      </Section>

      <Section title="GitHub token (optional)" subtitle="Only required for private repositories or higher API rate limits">
        <label className="label" htmlFor="tok">Personal access token</label>
        <input
          id="tok"
          type="password"
          className="input font-mono text-xs"
          autoComplete="off"
          value={ui.token}
          onChange={(e) => ui.setToken(e.target.value)}
          placeholder="ghp_…"
        />
        <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-[13px] text-fg">
          <input
            type="checkbox"
            className="accent-accent"
            checked={ui.rememberToken}
            onChange={(e) => ui.setRememberToken(e.target.checked)}
          />
          <span>Remember for this browser session (<code className="font-mono text-xs">sessionStorage</code>)</span>
        </label>
        <p className="mt-2 text-xs text-muted">
          By default the token lives in memory only and disappears on reload. It is never written to <code className="font-mono">localStorage</code>. Use a fine-grained token with read-only access.
        </p>
      </Section>

      <Section title="Server limits" noPadding>
        {cfg.loading ? (
          <div className="p-4"><PageLoader /></div>
        ) : cfg.error ? (
          <div className="p-4"><ErrorState message={cfg.error} onRetry={cfg.reload} /></div>
        ) : cfg.data && (
          <div className="divide-y divide-line text-[13px]">
            {[
              ['Backend version', cfg.data.version],
              ['Max ZIP upload', `${cfg.data.max_upload_mb} MB`],
              ['Max repository size', `${cfg.data.max_repo_mb} MB`],
              ['Max files analysed', cfg.data.max_files.toLocaleString()],
              ['Max graph nodes', cfg.data.max_graph_nodes.toLocaleString()],
              ['Analysis time limit', `${cfg.data.analysis_timeout_sec} s`],
              ['Server-side token configured', cfg.data.server_token_configured ? 'Yes' : 'No'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between px-4 py-2.5">
                <span className="text-muted">{k}</span>
                <span className="font-mono text-xs font-medium text-fg">{v}</span>
              </div>
            ))}
          </div>
        )}
        <p className="border-t border-line bg-bg/40 px-4 py-2.5 text-xs text-muted">
          Limits are configured on the server with <code className="font-mono">REPOLENS_*</code> environment variables.
        </p>
      </Section>
    </div>
  )
}
