import { create } from 'zustand'
import type { Granularity } from '../features/graph/view'

export type GraphMode = 'network' | 'architecture' | 'treemap'
export type NetworkColorBy = 'monochrome' | 'language' | 'module'
export type NetworkSizeBy = 'degree' | 'loc'
export type TreemapMetric = 'loc' | 'size'
export type TreemapColorBy = 'monochrome' | 'language' | 'complexity'

interface GraphUiState {
  mode: GraphMode
  granularity: Granularity
  depth: number
  showInferred: boolean
  query: string
  languages: string[] // hidden languages
  hideTests: boolean
  collapsed: string[]
  expandedFolders: string[]
  expandedModules: string[]
  selected: string | null
  highlightConnected: boolean
  focusMode: boolean
  layout: 'LR' | 'TB' | 'GRID'
  networkColorBy: NetworkColorBy
  networkSizeBy: NetworkSizeBy
  treemapMetric: TreemapMetric
  treemapColorBy: TreemapColorBy
  treemapPath: string
  set: (p: Partial<Omit<GraphUiState, 'set' | 'toggleCollapse' | 'toggleExpandedFolder' | 'toggleExpandedModule' | 'toggleLanguage' | 'reset'>>) => void
  toggleCollapse: (folder: string) => void
  toggleExpandedFolder: (folder: string) => void
  toggleExpandedModule: (module: string) => void
  toggleLanguage: (lang: string) => void
  reset: () => void
}

const initial = {
  mode: 'network' as GraphMode,
  granularity: 'files' as Granularity,
  depth: 2,
  showInferred: true,
  query: '',
  languages: [] as string[],
  hideTests: false,
  collapsed: [] as string[],
  expandedFolders: [] as string[],
  selected: null as string | null,
  highlightConnected: true,
  focusMode: false,
  layout: 'LR' as const,
  networkColorBy: 'monochrome' as NetworkColorBy,
  networkSizeBy: 'degree' as NetworkSizeBy,
  treemapMetric: 'loc' as TreemapMetric,
  treemapColorBy: 'monochrome' as TreemapColorBy,
  treemapPath: '',
  expandedModules: [] as string[],
}

export const useGraphUi = create<GraphUiState>((set) => ({
  ...initial,
  set: (p) => set(p),
  toggleCollapse: (folder) => set((s) => ({
    collapsed: s.collapsed.includes(folder) ? s.collapsed.filter((f) => f !== folder) : [...s.collapsed, folder],
  })),
  toggleExpandedFolder: (folder) => set((s) => ({
    expandedFolders: s.expandedFolders.includes(folder) ? s.expandedFolders.filter((f) => f !== folder) : [...s.expandedFolders, folder],
  })),
  toggleExpandedModule: (module) => set((s) => ({
    expandedModules: s.expandedModules.includes(module)
      ? s.expandedModules.filter((item) => item !== module)
      : [...s.expandedModules, module],
  })),
  toggleLanguage: (lang) => set((s) => ({
    languages: s.languages.includes(lang) ? s.languages.filter((l) => l !== lang) : [...s.languages, lang],
  })),
  reset: () => set(initial),
}))
