import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../services/api'
import type { Analysis } from '../types/api'
import { useActiveAnalysis } from './activeAnalysis'

function analysis(id: string, createdAt: string, status: Analysis['status'] = 'completed'): Analysis {
  return {
    id,
    name: 'pallets/flask',
    source_type: 'github',
    source: 'https://github.com/pallets/flask',
    branch: 'main',
    commit_sha: `${id}1234567890`,
    status,
    stage: status === 'completed' ? 'completed' : 'failed',
    progress: status === 'completed' ? 100 : 0,
    error: null,
    created_at: createdAt,
    finished_at: status === 'completed' ? createdAt : null,
    summary: { files: 10, lines_of_code: 100, functions: 2, health_score: 80, top_languages: ['Python'] },
  }
}

describe('active analysis store', () => {
  beforeEach(() => {
    localStorage.clear()
    useActiveAnalysis.setState({ activeId: null, completedAnalyses: [], loading: false, error: null })
    vi.restoreAllMocks()
  })

  it('persists only the active analysis identifier', () => {
    useActiveAnalysis.setState({ completedAnalyses: [analysis('flask-run', '2026-01-01T00:00:00Z')] })
    useActiveAnalysis.getState().setActiveAnalysisId('flask-run')

    const persisted = localStorage.getItem('repolens-active-analysis') ?? ''
    expect(persisted).toContain('"activeId":"flask-run"')
    expect(persisted).not.toContain('token')
    expect(persisted).not.toContain('github.com')
  })

  it('restores a valid active id and falls back when that analysis is unavailable', async () => {
    const list = vi.spyOn(api, 'list').mockResolvedValue([
      analysis('failed-run', '2026-02-01T00:00:00Z', 'failed'),
      analysis('express-run', '2026-01-02T00:00:00Z'),
      analysis('flask-run', '2026-01-01T00:00:00Z'),
    ])
    useActiveAnalysis.setState({ activeId: 'flask-run' })

    await useActiveAnalysis.getState().refresh()
    expect(useActiveAnalysis.getState().activeId).toBe('flask-run')
    expect(useActiveAnalysis.getState().completedAnalyses.map(({ id }) => id)).toEqual(['express-run', 'flask-run'])

    useActiveAnalysis.setState({ activeId: 'deleted-run' })
    await useActiveAnalysis.getState().refresh()
    expect(useActiveAnalysis.getState().activeId).toBe('express-run')
    expect(list).toHaveBeenCalledTimes(2)
  })

  it('uses a completed analysis visited by direct URL as the active context', () => {
    useActiveAnalysis.setState({ completedAnalyses: [analysis('flask-run', '2026-01-01T00:00:00Z')] })
    useActiveAnalysis.getState().syncFromRoute('flask-run')
    expect(useActiveAnalysis.getState().activeId).toBe('flask-run')
    useActiveAnalysis.getState().syncFromRoute('failed-run')
    expect(useActiveAnalysis.getState().activeId).toBe('flask-run')
  })

  it('hides unverified analyses if the history request is unavailable but keeps the saved id', async () => {
    vi.spyOn(api, 'list').mockRejectedValue(new Error('API unavailable'))
    useActiveAnalysis.setState({
      activeId: 'flask-run',
      completedAnalyses: [analysis('flask-run', '2026-01-01T00:00:00Z')],
    })

    await useActiveAnalysis.getState().refresh()

    expect(useActiveAnalysis.getState().activeId).toBe('flask-run')
    expect(useActiveAnalysis.getState().completedAnalyses).toEqual([])
    expect(useActiveAnalysis.getState().error).toBe('API unavailable')
  })
})
