import { GitBranch, KeyRound, Search, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Spinner } from '../../components/ui'
import { api } from '../../services/api'
import { useToasts, useUi } from '../../stores/ui'
import { looksLikeGithubUrl } from '../../utils/format'

export function RepoForm({ compact = false }: { compact?: boolean }) {
  const nav = useNavigate()
  const push = useToasts((s) => s.push)
  const { token, setToken } = useUi()
  const [url, setUrl] = useState('')
  const [branch, setBranch] = useState('')
  const [branches, setBranches] = useState<string[]>([])
  const [showToken, setShowToken] = useState(false)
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
    } finally { setBusy(null) }
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    if (!valid) { push('error', 'Enter a GitHub URL like https://github.com/owner/repo.'); return }
    setBusy('submit')
    try {
      const a = await api.submit(url.trim(), branch || undefined, token || undefined)
      nav(`/analysis/${a.id}`)
    } catch (e) {
      push('error', e instanceof Error ? e.message : 'Could not start the analysis.')
      setBusy(null)
    }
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
    <form onSubmit={submit} className={`card ${compact ? 'p-4' : 'p-5'} text-left`} aria-label="Analyse a repository">
      <label htmlFor="repo-url" className="label">GitHub repository URL</label>
      <div className="flex gap-2">
        <input id="repo-url" className="input font-mono" placeholder="https://github.com/owner/repo" value={url} spellCheck={false} autoComplete="off"
          onChange={(e) => { setUrl(e.target.value); setBranches([]) }} />
        <button type="submit" className="btn btn-primary shrink-0" disabled={busy !== null || !url.trim()}>
          {busy === 'submit' ? <Spinner className="text-white" /> : <Search className="h-4 w-4" />} Analyse
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="min-w-[180px] flex-1">
          <label htmlFor="branch" className="label">Branch (optional)</label>
          {branches.length > 0 ? (
            <select id="branch" className="input" value={branch} onChange={(e) => setBranch(e.target.value)}>
              {branches.map((b) => <option key={b}>{b}</option>)}
            </select>
          ) : (
            <input id="branch" className="input font-mono" placeholder="default branch" value={branch} onChange={(e) => setBranch(e.target.value)} />
          )}
        </div>
        <button type="button" className="btn" onClick={loadBranches} disabled={!valid || busy !== null}>
          {busy === 'branches' ? <Spinner /> : <GitBranch className="h-4 w-4" />} Load branches
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setShowToken((v) => !v)} aria-expanded={showToken}>
          <KeyRound className="h-4 w-4" /> Private repo
        </button>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()} disabled={busy !== null}>
          {busy === 'upload' ? <Spinner /> : <Upload className="h-4 w-4" />} Upload ZIP
        </button>
        <input ref={fileRef} type="file" accept=".zip,application/zip" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {showToken && (
        <div className="mt-3">
          <label htmlFor="token" className="label">GitHub token (read-only scope is enough)</label>
          <input id="token" type="password" className="input font-mono" autoComplete="off" placeholder="ghp_…" value={token} onChange={(e) => setToken(e.target.value)} />
          <p className="mt-1 text-xs text-muted">Held in memory only, sent to the RepoLens backend for this request, never stored. Not required for public repositories.</p>
        </div>
      )}
    </form>
  )
}
