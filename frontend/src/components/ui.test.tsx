import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../services/api'
import { useActiveAnalysis } from '../stores/activeAnalysis'
import { useUi } from '../stores/ui'
import type { Analysis } from '../types/api'
import { AppShell } from './AppShell'
import { Badge, EdgeBadge, EmptyState, ProgressBar, ScoreRing, SegmentedControl, StatCard } from './ui'

const completedAnalysis: Analysis = {
  id: 'test-id',
  name: 'pallets/flask',
  source_type: 'github',
  source: 'https://github.com/pallets/flask',
  branch: 'main',
  commit_sha: '1234567890abcdef',
  status: 'completed',
  stage: 'completed',
  progress: 100,
  error: null,
  created_at: '2026-01-01T00:00:00Z',
  finished_at: '2026-01-01T00:01:00Z',
  summary: { files: 10, lines_of_code: 100, functions: 2, health_score: 80, top_languages: ['Python'] },
}

describe('ui components', () => {
  afterEach(() => vi.restoreAllMocks())

  it('renders stat cards and badges', () => {
    render(<StatCard label="Files" value="27" hint="16 directories" />)
    expect(screen.getByText('Files')).toBeInTheDocument()
    expect(screen.getByText('27')).toBeInTheDocument()
    render(<Badge tone="ok">declared</Badge>)
    expect(screen.getByText('declared')).toBeInTheDocument()
  })

  it('distinguishes verified from inferred edges', () => {
    render(<><EdgeBadge kind="verified" /><EdgeBadge kind="inferred" reason="naming" /></>)
    expect(screen.getByText('verified')).toBeInTheDocument()
    expect(screen.getByText('inferred')).toHaveAttribute('title', 'naming')
  })

  it('exposes progress semantics and empty state', () => {
    render(<ProgressBar value={40} />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
    render(<EmptyState title="Nothing here" description="Try again" />)
    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument()
  })

  it('renders ScoreRing and SegmentedControl interactions', () => {
    const onChange = vi.fn()
    render(
      <>
        <ScoreRing score={88} />
        <SegmentedControl
          ariaLabel="Mode"
          value="network"
          onChange={onChange}
          options={[
            { value: 'network', label: 'Network' },
            { value: 'architecture', label: 'Architecture' },
            { value: 'treemap', label: 'Treemap' },
          ]}
        />
      </>,
    )
    expect(screen.getByText('88')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Treemap' }))
    expect(onChange).toHaveBeenCalledWith('treemap')
  })

  it('keeps repository navigation available on workspace routes and toggles dark/light theme', async () => {
    vi.spyOn(api, 'list').mockResolvedValue([completedAnalysis])
    useActiveAnalysis.setState({ activeId: null, completedAnalyses: [], loading: false, error: null })
    useUi.setState({ theme: 'dark', sidebarCollapsed: false })
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/settings']}>
          <AppShell>
            <div>Settings content</div>
          </AppShell>
        </MemoryRouter>,
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.getByRole('link', { name: 'Graph' })).toHaveAttribute('href', '/analysis/test-id/graph')
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/analysis/test-id')
    expect(screen.getByRole('combobox', { name: 'Active repository' })).toHaveValue('test-id')
    expect(screen.getByText('Settings content')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(useUi.getState().sidebarCollapsed).toBe(true)

    const themeButtons = screen.getAllByRole('button', { name: /Switch to light mode/i })
    fireEvent.click(themeButtons[0])
    expect(useUi.getState().theme).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('clears deleted context and offers a new analysis when none remain', async () => {
    vi.spyOn(api, 'list').mockResolvedValue([])
    useActiveAnalysis.setState({ activeId: 'deleted-id', completedAnalyses: [], loading: false, error: null })
    useUi.setState({ sidebarCollapsed: false })
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/settings']}>
          <AppShell><div>Settings content</div></AppShell>
        </MemoryRouter>,
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(useActiveAnalysis.getState().activeId).toBeNull()
    expect(screen.queryByRole('link', { name: 'Graph' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'No active repository' })).getByRole('link', { name: 'New analysis' }))
      .toHaveAttribute('href', '/')
  })
})
