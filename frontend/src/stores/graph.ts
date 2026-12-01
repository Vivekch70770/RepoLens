import { create } from 'zustand'
import type { Granularity } from '../features/graph/view'

interface GraphUiState {
  granularity: Granularity
  depth: number
  showInferred: boolean
  query: string
  languages: string[] // hidden languages
  hideTests: boolean
  collapsed: string[]
  selected: string | null
  highlightConnected: boolean
  set: (p: Partial<Omit<GraphUiState, 'set' | 'toggleCollapse' | 'toggleLanguage'>>) => void
  toggleCollapse: (folder: string) => void
  toggleLanguage: (lang: string) => void
  reset: () => void
}

const initial = { granularity: 'files' as Granularity, depth: 2, showInferred: true, query: '', languages: [] as string[], hideTests: false, collapsed: [] as string[], selected: null as string | null, highlightConnected: true }

export const useGraphUi = create<GraphUiState>((set) => ({
  ...initial,
  set: (p) => set(p),
  toggleCollapse: (folder) => set((s) => ({ collapsed: s.collapsed.includes(folder) ? s.collapsed.filter((f) => f !== folder) : [...s.collapsed, folder] })),
  toggleLanguage: (lang) => set((s) => ({ languages: s.languages.includes(lang) ? s.languages.filter((l) => l !== lang) : [...s.languages, lang] })),
  reset: () => set(initial),
}))
