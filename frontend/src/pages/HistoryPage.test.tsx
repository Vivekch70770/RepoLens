import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../services/api'
import { useActiveAnalysis } from '../stores/activeAnalysis'
import type { Analysis } from '../types/api'
import HistoryPage from './HistoryPage'

function completedAnalysis(id: string, name: string, createdAt: string): Analysis {
  return {
    id,
    name,
    source_type: 'github',
    source: `https://github.com/${name}`,
    branch: 'main',
    commit_sha: `${id}1234567890`,
    status: 'completed',
    stage: 'completed',
    progress: 100,
    error: null,
    created_at: createdAt,
    finished_at: createdAt,
    summary: { files: 10, lines_of_code: 100, functions: 2, health_score: 80, top_languages: ['TypeScript'] },
  }
}

describe('analysis history', () => {
  afterEach(() => vi.restoreAllMocks())

  it('moves active context to a remaining analysis after deleting the active run', async () => {
    const flask = completedAnalysis('flask-run', 'pallets/flask', '2026-01-02T00:00:00Z')
    const express = completedAnalysis('express-run', 'expressjs/express', '2026-01-01T00:00:00Z')
    vi.spyOn(api, 'list')
      .mockResolvedValueOnce([flask, express])
      .mockResolvedValue([express])
    const remove = vi.spyOn(api, 'remove').mockResolvedValue(undefined)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    useActiveAnalysis.setState({
      activeId: flask.id,
      completedAnalyses: [flask, express],
      loading: false,
      error: null,
    })

    render(<MemoryRouter><HistoryPage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete pallets/flask' }))

    await waitFor(() => expect(useActiveAnalysis.getState().activeId).toBe(express.id))
    expect(remove).toHaveBeenCalledWith(flask.id)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete pallets/flask' })).not.toBeInTheDocument())
  })
})
