import {
  BarChart3, BookOpen, ChevronDown, FolderTree, GitBranch, GitCommitHorizontal, GitCompare, GitFork, HeartPulse, History,
  LayoutDashboard, LayoutGrid, Menu, Moon, Network, PanelLeftClose, PanelLeftOpen, Plus, Settings, Sun, X,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useMatch, useNavigate } from 'react-router-dom'
import { useActiveAnalysis } from '../stores/activeAnalysis'
import { useGraphUi } from '../stores/graph'
import { useUi } from '../stores/ui'
import type { Analysis } from '../types/api'
import { PixelMosaic } from './landing/PixelMosaic'
import { Logo } from './Logo'
import { Toaster } from './ui'
import './AppShell.css'

const workspaceNav = [
  { to: '/history', label: 'Analyses', icon: History },
  { to: '/compare', label: 'Compare', icon: GitCompare },
  { to: '/docs', label: 'Docs', icon: BookOpen },
  { to: '/settings', label: 'Settings', icon: Settings },
]

const analysisNav: {
  path: string
  label: string
  icon: typeof History
  graphMode?: 'network' | 'architecture' | 'treemap'
}[] = [
  { path: '', label: 'Overview', icon: LayoutDashboard },
  { path: 'graph', label: 'Graph', icon: Network, graphMode: 'network' },
  { path: 'graph?mode=architecture', label: 'Architecture', icon: GitFork, graphMode: 'architecture' },
  { path: 'graph?mode=treemap', label: 'Treemap', icon: LayoutGrid, graphMode: 'treemap' },
  { path: 'explorer', label: 'Explorer', icon: FolderTree },
  { path: 'dependencies', label: 'Dependencies', icon: GitFork },
  { path: 'analytics', label: 'Analytics', icon: BarChart3 },
  { path: 'health', label: 'Health', icon: HeartPulse },
]

function analysisRunLabel(analysis: Analysis): string {
  const timestamp = Date.parse(analysis.finished_at ?? analysis.created_at)
  const run = Number.isNaN(timestamp) ? 'run date unavailable' : new Date(timestamp).toLocaleString()
  const details = [
    analysis.branch ? `branch ${analysis.branch}` : null,
    analysis.commit_sha ? `commit ${analysis.commit_sha.slice(0, 7)}` : null,
    `run ${run}`,
  ].filter(Boolean)
  return `${analysis.name} · ${details.join(' · ')}`
}

function SidebarLink({ to, end, icon: Icon, label, collapsed, onClick, activeOverride }: {
  to: string; end?: boolean; icon: typeof History; label: string; collapsed: boolean; onClick?: () => void; activeOverride?: boolean
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      className={({ isActive }) => `app-sidebar-link${(activeOverride ?? isActive) ? ' is-active' : ''}${collapsed ? ' is-collapsed' : ''}`}
    >
      <Icon aria-hidden="true" />
      {!collapsed && <span className="truncate">{label}</span>}
    </NavLink>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const { theme, setTheme, sidebarCollapsed, toggleSidebar } = useUi()
  const graphMode = useGraphUi((state) => state.mode)
  const completedAnalyses = useActiveAnalysis((state) => state.completedAnalyses)
  const activeId = useActiveAnalysis((state) => state.activeId)
  const refreshAnalyses = useActiveAnalysis((state) => state.refresh)
  const setActiveAnalysisId = useActiveAnalysis((state) => state.setActiveAnalysisId)
  const syncFromRoute = useActiveAnalysis((state) => state.syncFromRoute)
  const activeLoading = useActiveAnalysis((state) => state.loading)
  const activeError = useActiveAnalysis((state) => state.error)
  const location = useLocation()
  const navigate = useNavigate()
  const analysisMatch = useMatch('/analysis/:id/*')
  const routedAnalysisId = analysisMatch?.params.id
  const activeAnalysis = completedAnalyses.find((analysis) => analysis.id === activeId)
  const analysisId = activeAnalysis?.id
  const isLanding = location.pathname === '/'
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    void refreshAnalyses()
  }, [refreshAnalyses])

  useEffect(() => {
    syncFromRoute(routedAnalysisId)
  }, [routedAnalysisId, completedAnalyses, syncFromRoute])

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (isLanding) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return
      if (e.key === '[' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        toggleSidebar()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isLanding, toggleSidebar])

  if (isLanding) {
    return (
      <div className="landing-shell">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-1 focus:text-white">Skip to content</a>
        <main id="main">{children}</main>
        <Toaster />
      </div>
    )
  }

  const sidebarContent = (collapsed: boolean, onNavigate?: () => void) => (
    <div className={`app-sidebar-panel${collapsed ? ' is-collapsed' : ''}`}>
      <div className={`app-sidebar-brand-row${collapsed ? ' is-collapsed' : ''}`}>
        <Link to="/" aria-label="RepoLens home" onClick={onNavigate}>
          <Logo size={24} compact={collapsed} />
        </Link>
        <div className="flex items-center gap-1">
          <Link
            to="/"
            onClick={onNavigate}
            className="app-sidebar-new-analysis"
            aria-label="New analysis"
            title="New analysis"
          >
            <Plus aria-hidden="true" />
            {!collapsed && <span>New</span>}
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="app-sidebar-collapse hidden lg:inline-flex"
              aria-label="Collapse sidebar"
              title="Collapse sidebar ([)"
            >
              <PanelLeftClose aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="app-sidebar-scroll">
        <div>
          {activeAnalysis ? (
            <section className={`app-active-repository${collapsed ? ' is-collapsed' : ''}`} aria-label="Active repository">
              {!collapsed && <label className="app-active-repository-label" htmlFor={`active-repository-${onNavigate ? 'mobile' : 'desktop'}`}>Active repository</label>}
              <div className={`app-active-repository-control${collapsed ? ' is-collapsed' : ''}`}>
                <GitBranch aria-hidden="true" />
                <select
                  id={`active-repository-${onNavigate ? 'mobile' : 'desktop'}`}
                  className={`app-active-repository-select${collapsed ? ' is-collapsed' : ''}`}
                  aria-label="Active repository"
                  title={analysisRunLabel(activeAnalysis)}
                  value={activeAnalysis.id}
                  onChange={(event) => {
                    const id = event.target.value
                    setActiveAnalysisId(id)
                    navigate(`/analysis/${id}`)
                    onNavigate?.()
                  }}
                >
                  {completedAnalyses.map((analysis) => (
                    <option key={analysis.id} value={analysis.id}>{analysisRunLabel(analysis)}</option>
                  ))}
                </select>
                <ChevronDown aria-hidden="true" />
              </div>
              {!collapsed && (
                <div className="app-active-repository-meta">
                  {activeAnalysis.branch && <span><GitBranch aria-hidden="true" />{activeAnalysis.branch}</span>}
                  {activeAnalysis.commit_sha && <span><GitCommitHorizontal aria-hidden="true" />{activeAnalysis.commit_sha.slice(0, 7)}</span>}
                </div>
              )}
            </section>
          ) : !collapsed ? (
            <section className="app-active-repository-empty" aria-label="No active repository">
              <p>{activeError ? 'Saved repository context is unavailable.' : activeLoading ? 'Checking saved analyses…' : 'No completed analysis selected.'}</p>
              <Link to="/" onClick={onNavigate} className="btn-monochrome app-active-repository-action">
                <Plus aria-hidden="true" /> New analysis
              </Link>
            </section>
          ) : null}

          {analysisId && (
            <nav className="app-sidebar-nav" aria-label="Repository sections">
              {analysisNav.map(({ path, label, icon, graphMode: itemMode }) => (
                <SidebarLink
                  key={path}
                  to={path ? `/analysis/${analysisId}/${path}` : `/analysis/${analysisId}`}
                  end={path === ''}
                  icon={icon}
                  label={label}
                  collapsed={collapsed}
                  onClick={onNavigate}
                  activeOverride={itemMode ? location.pathname === `/analysis/${analysisId}/graph` && graphMode === itemMode : undefined}
                />
              ))}
            </nav>
          )}

          <div className="app-sidebar-workspace">
            {!collapsed && <div className="app-sidebar-label">Workspace</div>}
            <nav className="app-sidebar-nav" aria-label="Workspace">
              {workspaceNav.map(({ to, label, icon }) => (
                <SidebarLink
                  key={to}
                  to={to}
                  icon={icon}
                  label={label}
                  collapsed={collapsed}
                  onClick={onNavigate}
                />
              ))}
            </nav>
          </div>
        </div>
      </div>

      <div className="app-sidebar-mosaic" aria-hidden="true"><PixelMosaic /></div>

      <div className="app-sidebar-footer">
        <div className={`flex items-center ${collapsed ? 'flex-col gap-1.5' : 'justify-between gap-2'}`}>
          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            className={`app-sidebar-theme${collapsed ? ' is-collapsed' : ''}`}
          >
            {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            {!collapsed && <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>}
          </button>
          {collapsed ? (
            <button
              type="button"
              onClick={toggleSidebar}
              className="app-sidebar-collapse hidden lg:inline-flex"
              aria-label="Expand sidebar"
              title="Expand sidebar ([)"
            >
              <PanelLeftOpen aria-hidden="true" />
            </button>
          ) : <span className="app-sidebar-kbd hidden lg:inline-flex" title="Toggle sidebar">[</span>}
        </div>
      </div>
    </div>
  )

  return (
    <div className="app-shell flex min-h-full bg-bg">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-1 focus:text-white">Skip to content</a>

      {/* Desktop collapsible sidebar */}
      <aside
        className={`app-sidebar sticky top-0 hidden h-screen shrink-0 border-r transition-[width] duration-200 ease-snappy lg:block ${
          sidebarCollapsed ? 'w-[56px]' : 'w-[210px]'
        }`}
        aria-label="Application navigation"
      >
        {sidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside className="relative z-10 h-full w-64 border-r border-line shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-2.5 top-2.5 z-20 rounded-md p-1 text-muted hover:bg-raised hover:text-fg"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="app-mobile-header sticky top-0 z-30 flex h-12 items-center justify-between border-b px-4 lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-muted hover:bg-raised hover:text-fg"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <Link to="/" aria-label="RepoLens home"><Logo size={22} /></Link>
          </div>
          <button
            type="button"
            className="btn btn-ghost px-2"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <main id="main" className="min-w-0 flex-1">{children}</main>
      </div>
      <Toaster />
    </div>
  )
}
