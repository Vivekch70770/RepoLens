import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { useUi } from '../stores/ui'
import { AppShell } from './AppShell'
import { Badge, EdgeBadge, EmptyState, ProgressBar, ScoreRing, SegmentedControl, StatCard } from './ui'

describe('ui components', () => {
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

  it('renders collapsible sidebar in workspace routes and toggles dark/light theme', () => {
    useUi.setState({ theme: 'dark', sidebarCollapsed: false })
    render(
      <MemoryRouter initialEntries={['/analysis/test-id/graph']}>
        <AppShell>
          <div>Graph content</div>
        </AppShell>
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Graph' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(useUi.getState().sidebarCollapsed).toBe(true)

    const themeButtons = screen.getAllByRole('button', { name: /Switch to light mode/i })
    fireEvent.click(themeButtons[0])
    expect(useUi.getState().theme).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
