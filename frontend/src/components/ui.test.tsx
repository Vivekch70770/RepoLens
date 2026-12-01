import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Badge, EdgeBadge, EmptyState, ProgressBar, StatCard } from './ui'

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
})
