import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api } from '../services/api'
import type { Analysis } from '../types/api'

interface ActiveAnalysisState {
  activeId: string | null
  completedAnalyses: Analysis[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  setActiveAnalysisId: (id: string) => void
  registerCompletedAnalysis: (analysis: Analysis) => void
  syncFromRoute: (id: string | undefined) => void
}

let refreshGeneration = 0

function newestFirst(analyses: Analysis[]): Analysis[] {
  return analyses.sort((a, b) => {
    const timeA = Date.parse(a.finished_at ?? a.created_at) || 0
    const timeB = Date.parse(b.finished_at ?? b.created_at) || 0
    return timeB - timeA
  })
}

export const useActiveAnalysis = create<ActiveAnalysisState>()(
  persist(
    (set, get) => ({
      activeId: null,
      completedAnalyses: [],
      loading: false,
      error: null,
      refresh: async () => {
        const generation = ++refreshGeneration
        set({ loading: true, error: null })
        try {
          const completedAnalyses = newestFirst((await api.list()).filter((analysis) => analysis.status === 'completed'))
          if (generation !== refreshGeneration) return
          const currentId = get().activeId
          const activeId = completedAnalyses.some((analysis) => analysis.id === currentId)
            ? currentId
            : completedAnalyses[0]?.id ?? null
          set({ completedAnalyses, activeId, loading: false })
        } catch (error) {
          if (generation !== refreshGeneration) return
          set({
            completedAnalyses: [],
            loading: false,
            error: error instanceof Error ? error.message : 'Could not load completed analyses.',
          })
        }
      },
      setActiveAnalysisId: (id) => {
        if (get().activeId !== id && get().completedAnalyses.some((analysis) => analysis.id === id)) set({ activeId: id })
      },
      registerCompletedAnalysis: (analysis) => {
        if (analysis.status !== 'completed') return
        const completedAnalyses = newestFirst([
          analysis,
          ...get().completedAnalyses.filter((item) => item.id !== analysis.id),
        ])
        set({ completedAnalyses, activeId: analysis.id, error: null })
      },
      syncFromRoute: (id) => {
        if (id && get().activeId !== id && get().completedAnalyses.some((analysis) => analysis.id === id)) set({ activeId: id })
      },
    }),
    {
      name: 'repolens-active-analysis',
      partialize: (state) => ({ activeId: state.activeId }),
    },
  ),
)
