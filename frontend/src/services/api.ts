import type {
  AppConfig, Analysis, Comparison, FileDetail, FilePage, GraphData, Insight, LanguageSupport, Overview, RepoInfo, TreeNode,
} from '../types/api'

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, init)
  } catch {
    throw new ApiError('Cannot reach the RepoLens API. Is the backend running?', 0)
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const body = await res.json()
      if (typeof body.detail === 'string') detail = body.detail
      else if (Array.isArray(body.detail)) detail = body.detail.map((d: { msg: string }) => d.msg).join('; ')
    } catch { /* non-JSON error body */ }
    throw new ApiError(detail, res.status)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const u = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') u.set(k, String(v)) })
  const s = u.toString()
  return s ? `?${s}` : ''
}

export const api = {
  config: () => request<AppConfig>('/api/config'),
  languages: () => request<LanguageSupport[]>('/api/languages'),
  branches: (url: string, token?: string) =>
    request<RepoInfo>(`/api/github/branches${qs({ url })}`, token ? { headers: { 'X-GitHub-Token': token } } : undefined),
  submit: (url: string, branch?: string, token?: string) =>
    request<Analysis>('/api/analyses', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, branch: branch || null, token: token || null }),
    }),
  upload: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<Analysis>('/api/analyses/upload', { method: 'POST', body: form })
  },
  list: () => request<Analysis[]>('/api/analyses'),
  get: (id: string) => request<Analysis>(`/api/analyses/${id}`),
  remove: (id: string) => request<void>(`/api/analyses/${id}`, { method: 'DELETE' }),
  overview: (id: string) => request<Overview>(`/api/analyses/${id}/overview`),
  graph: (id: string, includeInferred = true) => request<GraphData>(`/api/analyses/${id}/graph${qs({ include_inferred: includeInferred })}`),
  tree: (id: string) => request<TreeNode>(`/api/analyses/${id}/tree`),
  files: (id: string, p: { offset?: number; limit?: number; q?: string; language?: string; sort?: string; order?: string }) =>
    request<FilePage>(`/api/analyses/${id}/files${qs(p)}`),
  file: (id: string, path: string) => request<FileDetail>(`/api/analyses/${id}/file${qs({ path })}`),
  insights: (id: string) => request<Insight[]>(`/api/analyses/${id}/insights`),
  compare: (a: string, b: string) => request<Comparison>(`/api/compare${qs({ a, b })}`),
  exportUrl: (id: string, format: 'markdown' | 'json' | 'mermaid' | 'graph') => `${BASE}/api/analyses/${id}/export${qs({ format })}`,
  docsUrl: `${BASE}/api/docs`,
}
