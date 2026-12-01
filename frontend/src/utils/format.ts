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
  Python: '#3776ab', JavaScript: '#e0b400', TypeScript: '#3b82f6', Java: '#e76f00', Go: '#00add8', Rust: '#c2410c',
  C: '#64748b', 'C++': '#be185d', HTML: '#e34c26', CSS: '#7c3aed', SCSS: '#c6538c', JSON: '#94a3b8', Markdown: '#64748b',
  YAML: '#cb171e', Shell: '#4eaa25', Vue: '#41b883', Svelte: '#ff3e00', 'C#': '#7c4dff', Kotlin: '#a97bff', PHP: '#777bb4',
}
export const languageColor = (lang: string | null | undefined): string => (lang && LANGUAGE_COLORS[lang]) || '#6b7280'
