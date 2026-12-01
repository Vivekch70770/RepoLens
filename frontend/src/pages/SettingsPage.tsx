import { Section, ErrorState, PageLoader } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'
import { useUi } from '../stores/ui'

export default function SettingsPage() {
  const ui = useUi()
  const cfg = useAsync(() => api.config(), [])
  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-6">
      <h1 className="text-lg font-semibold">Settings</h1>
      <Section title="Appearance">
        <div className="flex gap-2" role="radiogroup" aria-label="Theme">
          {(['dark', 'light'] as const).map((t) => (
            <button key={t} role="radio" aria-checked={ui.theme === t} className={`btn ${ui.theme === t ? 'btn-primary' : ''}`} onClick={() => ui.setTheme(t)}>{t === 'dark' ? 'Dark' : 'Light'}</button>
          ))}
        </div>
      </Section>
      <Section title="Graph">
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={ui.showInferredByDefault} onChange={(e) => ui.setShowInferredByDefault(e.target.checked)} />Show inferred relationships in graphs by default</label>
      </Section>
      <Section title="GitHub token (optional)">
        <p className="mb-3 text-[13px] text-muted">Only needed for private repositories or to avoid GitHub API rate limits. Public repositories never require a token.</p>
        <label className="label" htmlFor="tok">Personal access token</label>
        <input id="tok" type="password" className="input font-mono" autoComplete="off" value={ui.token} onChange={(e) => ui.setToken(e.target.value)} placeholder="ghp_…" />
        <label className="mt-3 flex items-center gap-2 text-[13px]"><input type="checkbox" checked={ui.rememberToken} onChange={(e) => ui.setRememberToken(e.target.checked)} />Remember for this browser session (sessionStorage)</label>
        <p className="mt-2 text-xs text-muted">By default the token lives in memory and disappears on reload. It is never written to localStorage. Use a fine-grained token with read-only access.</p>
      </Section>
      <Section title="Server limits">
        {cfg.loading ? <PageLoader /> : cfg.error ? <ErrorState message={cfg.error} onRetry={cfg.reload} /> : cfg.data && (
          <dl className="grid grid-cols-2 gap-y-1.5 text-[13px]">
            <dt className="text-muted">Backend version</dt><dd>{cfg.data.version}</dd>
            <dt className="text-muted">Max ZIP upload</dt><dd>{cfg.data.max_upload_mb} MB</dd>
            <dt className="text-muted">Max repository size</dt><dd>{cfg.data.max_repo_mb} MB</dd>
            <dt className="text-muted">Max files analysed</dt><dd>{cfg.data.max_files.toLocaleString()}</dd>
            <dt className="text-muted">Max graph nodes</dt><dd>{cfg.data.max_graph_nodes.toLocaleString()}</dd>
            <dt className="text-muted">Analysis time limit</dt><dd>{cfg.data.analysis_timeout_sec} s</dd>
            <dt className="text-muted">Server-side token configured</dt><dd>{cfg.data.server_token_configured ? 'Yes' : 'No'}</dd>
          </dl>
        )}
        <p className="mt-3 text-xs text-muted">Limits are configured on the server with REPOLENS_* environment variables.</p>
      </Section>
    </div>
  )
}
