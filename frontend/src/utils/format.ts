export function formatNumber(n: number | null | undefined): string {
  return n == null ? '—' : new Intl.NumberFormat('en-US').format(n)
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let v = bytes / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++ }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86400)} d ago`
}

/** Client-side hint only; the server performs the authoritative validation. */
export function looksLikeGithubUrl(raw: string): boolean {
  return /^(https:\/\/)?(www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(\.git)?(\/tree\/.+)?\/?$/.test(raw.trim())
}

export function basename(path: string): string {
  return path.split('/').pop() ?? path
}

export const LANGUAGE_COLORS: Record<string, string> = {
  Python: '#38bdf8', JavaScript: '#facc15', TypeScript: '#818cf8', Java: '#fb923c', Go: '#2dd4bf', Rust: '#f97316',
  C: '#94a3b8', 'C++': '#f472b6', HTML: '#f87171', CSS: '#a78bfa', SCSS: '#e879f9', JSON: '#a1a1aa', Markdown: '#71717a',
  YAML: '#fb7185', Shell: '#34d399', Vue: '#34d399', Svelte: '#fb923c', 'C#': '#a78bfa', Kotlin: '#c084fc', PHP: '#818cf8',
}
export const languageColor = (lang: string | null | undefined): string => (lang && LANGUAGE_COLORS[lang]) || '#6b7280'

const MODULE_PALETTE = [
  '#818cf8', '#2dd4bf', '#a78bfa', '#34d399', '#fbbf24', '#38bdf8', '#f472b6', '#fb923c', '#c084fc', '#4ade80',
]

export function moduleColor(key: string | null | undefined): string {
  if (!key) return '#71717a'
  let hash = 0
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0
  return MODULE_PALETTE[Math.abs(hash) % MODULE_PALETTE.length]
}

export function complexityColor(cc: number): string {
  if (cc <= 5) return '#34d399'
  if (cc <= 10) return '#2dd4bf'
  if (cc <= 20) return '#fbbf24'
  return '#f87171'
}
