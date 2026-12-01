import { ArrowRight, GitBranch, KeyRound, Search, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Spinner } from '../../components/ui'
import { api } from '../../services/api'
import { useToasts, useUi } from '../../stores/ui'
import { looksLikeGithubUrl } from '../../utils/format'

const EXAMPLES = [
  { label: 'pallets/flask', url: 'https://github.com/pallets/flask', lang: 'Python' },
  { label: 'tiangolo/fastapi', url: 'https://github.com/tiangolo/fastapi', lang: 'Python' },
  { label: 'vitejs/vite', url: 'https://github.com/vitejs/vite', lang: 'TypeScript' },
  { label: 'expressjs/express', url: 'https://github.com/expressjs/express', lang: 'JavaScript' },
]

export function RepoForm({ compact = false, showExamples = true }: { compact?: boolean; showExamples?: boolean }) {
  const nav = useNavigate()
  const push = useToasts((s) => s.push)
  const { token, setToken } = useUi()
  const [url, setUrl] = useState('')
  const [branch, setBranch] = useState('')
  const [branches, setBranches] = useState<string[]>([])
  const [showToken, setShowToken] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [busy, setBusy] = useState<'branches' | 'submit' | 'upload' | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const valid = looksLikeGithubUrl(url)

  async function loadBranches() {
    setBusy('branches')
    try {
      const info = await api.branches(url.trim(), token || undefined)
      setBranches(info.branches)
      setBranch(info.default_branch)
      push('info', `${info.branches.length} branch${info.branches.length === 1 ? '' : 'es'} found${info.private ? ' (private repository)' : ''}.`)
    } catch (e) {
      push('error', e instanceof Error ? e.message : 'Could not load branches.')
    } finally {
      setBusy(null)
    }
  }

  async function submitUrl(targetUrl: string, targetBranch?: string) {
    if (!looksLikeGithubUrl(targetUrl)) {
      push('error', 'Enter a GitHub URL like https://github.com/owner/repo.')
      return
    }
    setBusy('submit')
    try {
      const a = await api.submit(targetUrl.trim(), targetBranch || undefined, token || undefined)
      nav(`/analysis/${a.id}`)
    } catch (e) {
      push('error', e instanceof Error ? e.message : 'Could not start the analysis.')
      setBusy(null)
    }
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    await submitUrl(url, branch)
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    setBusy('upload')
    try {
      const a = await api.upload(file)
      nav(`/analysis/${a.id}`)
    } catch (e) {
      push('error', e instanceof Error ? e.message : 'Upload failed.')
      setBusy(null)
    }
  }

  return (
    <form
      onSubmit={submit}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragOver(false)
        const file = e.dataTransfer.files?.[0]
        if (file) void onFile(file)
      }}
      className={`card text-left transition-colors ${compact ? 'p-4' : 'p-4 sm:p-5'} ${dragOver ? 'border-accent ring-2 ring-accent/25' : ''}`}
      aria-label="Analyse a repository"
    >
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
          <input
            id="repo-url"
            className="input h-9 pl-9 font-mono text-[13px]"
            placeholder="https://github.com/owner/repo"
            aria-label="GitHub repository URL"
            value={url}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => { setUrl(e.target.value); setBranches([]) }}
          />
        </div>
        <button type="submit" className="btn btn-primary h-9 shrink-0 px-4 text-[13px]" disabled={busy !== null || !url.trim()}>
          {busy === 'submit' ? <Spinner className="text-current" /> : <ArrowRight className="h-4 w-4" />}
          <span>Analyse repository</span>
        </button>
      </div>

      {showExamples && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="mr-1 text-[11px] text-muted">Try:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => {
                setUrl(ex.url)
                setBranches([])
                setBranch('')
              }}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                url === ex.url
                  ? 'border-accent/60 bg-accent/10 text-fg'
                  : 'border-line bg-bg text-muted hover:border-fg/20 hover:text-fg'
              }`}
            >
              <span>{ex.label}</span>
              <span className="text-[10px] text-muted/70">{ex.lang}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <div className="min-w-[160px] flex-1">
          {branches.length > 0 ? (
            <select id="branch" aria-label="Branch" className="input h-8 py-1 text-xs" value={branch} onChange={(e) => setBranch(e.target.value)}>
              {branches.map((b) => <option key={b}>{b}</option>)}
            </select>
          ) : (
            <input
              id="branch"
              aria-label="Branch (optional)"
              className="input h-8 py-1 font-mono text-xs"
              placeholder="Branch (default)"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
            />
          )}
        </div>
        <button type="button" className="btn h-8 px-2.5 text-xs" onClick={loadBranches} disabled={!valid || busy !== null}>
          {busy === 'branches' ? <Spinner /> : <GitBranch className="h-3.5 w-3.5 text-muted" />}
          <span>Branches</span>
        </button>
        <button type="button" className="btn btn-ghost h-8 px-2.5 text-xs" onClick={() => setShowToken((v) => !v)} aria-expanded={showToken}>
          <KeyRound className="h-3.5 w-3.5" />
          <span>Token</span>
        </button>
        <button type="button" className="btn h-8 px-2.5 text-xs" onClick={() => fileRef.current?.click()} disabled={busy !== null}>
          {busy === 'upload' ? <Spinner /> : <Upload className="h-3.5 w-3.5 text-muted" />}
          <span>Upload ZIP</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".zip,application/zip"
          hidden
          onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }}
        />
      </div>

      {showToken && (
        <div className="mt-3 rounded-md border border-line bg-bg p-3">
          <label htmlFor="token" className="label">GitHub personal access token (optional, read-only)</label>
          <input
            id="token"
            type="password"
            className="input h-8 font-mono text-xs"
            autoComplete="off"
            placeholder="ghp_…"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <p className="mt-1.5 text-[11px] text-muted">
            Held in memory only (unless session persistence is enabled in Settings), sent to the RepoLens backend for this request, never stored.
          </p>
        </div>
      )}
    </form>
  )
}
