import {
  BarChart3, BookOpen, FolderTree, GitCompare, GitFork, HeartPulse, History,
  LayoutDashboard, Menu, Moon, Network, PanelLeftClose, PanelLeftOpen, Plus, Settings, Sun, X,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useMatch } from 'react-router-dom'
import { useUi } from '../stores/ui'
import { Logo } from './Logo'
import { Toaster } from './ui'

const workspaceNav = [
  { to: '/history', label: 'Analyses', icon: History },
  { to: '/compare', label: 'Compare', icon: GitCompare },
  { to: '/docs', label: 'Docs', icon: BookOpen },
  { to: '/settings', label: 'Settings', icon: Settings },
]

const analysisNav = [
  { path: '', label: 'Overview', icon: LayoutDashboard },
  { path: 'graph', label: 'Graph', icon: Network },
  { path: 'explorer', label: 'Explorer', icon: FolderTree },
  { path: 'dependencies', label: 'Dependencies', icon: GitFork },
  { path: 'analytics', label: 'Analytics', icon: BarChart3 },
  { path: 'health', label: 'Health', icon: HeartPulse },
]

function SidebarLink({ to, end, icon: Icon, label, collapsed, onClick }: {
  to: string; end?: boolean; icon: typeof History; label: string; collapsed: boolean; onClick?: () => void
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        `group flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
          collapsed ? 'justify-center px-0' : ''
        } ${
          isActive
            ? 'bg-raised text-fg ring-1 ring-line'
            : 'text-muted hover:bg-raised/60 hover:text-fg'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={`h-4 w-4 shrink-0 transition-colors ${isActive ? 'text-accent' : 'text-muted group-hover:text-fg'}`} />
          {!collapsed && <span className="truncate">{label}</span>}
        </>
      )}
    </NavLink>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const { theme, setTheme, sidebarCollapsed, toggleSidebar } = useUi()
  const location = useLocation()
  const analysisMatch = useMatch('/analysis/:id/*')
  const analysisId = analysisMatch?.params.id
  const isLanding = location.pathname === '/'
  const [mobileOpen, setMobileOpen] = useState(false)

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
      <div className="flex min-h-full flex-col bg-bg">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-1 focus:text-white">Skip to content</a>
        <header className="sticky top-0 z-40 border-b border-line bg-bg/95">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
            <Link to="/" aria-label="RepoLens home"><Logo size={26} /></Link>
            <nav className="ml-4 hidden items-center gap-1 sm:flex" aria-label="Main">
              {workspaceNav.map(({ to, label }) => (
                <NavLink key={to} to={to} className={({ isActive }) => `btn btn-ghost px-2.5 py-1.5 text-[13px] ${isActive ? 'bg-raised text-fg' : 'text-muted'}`}>
                  {label}
                </NavLink>
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-2">
              <button
                className="btn btn-ghost px-2"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
                title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <Link to="/history" className="btn hidden sm:inline-flex">Analyses</Link>
            </div>
          </div>
        </header>
        <main id="main" className="flex-1">{children}</main>
        <Toaster />
      </div>
    )
  }

  const sidebarContent = (collapsed: boolean, onNavigate?: () => void) => (
    <div className="flex h-full flex-col bg-panel">
      <div className={`flex h-12 shrink-0 items-center border-b border-line ${collapsed ? 'justify-center px-2' : 'justify-between px-3'}`}>
        <Link to="/" aria-label="RepoLens home" onClick={onNavigate}>
          <Logo size={24} compact={collapsed} />
        </Link>
        {!collapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            className="hidden h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-raised hover:text-fg lg:inline-flex"
            aria-label="Collapse sidebar"
            title="Collapse sidebar ([)"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
        <div>
          <Link
            to="/"
            onClick={onNavigate}
            title={collapsed ? 'New analysis' : undefined}
            className={`btn btn-primary w-full ${collapsed ? 'px-0' : 'justify-start px-2.5'} py-1.5 text-xs`}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span>New analysis</span>}
          </Link>
        </div>

        {analysisId && (
          <div>
            {!collapsed && <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted/80">Repository</div>}
            <nav className="space-y-0.5" aria-label="Repository sections">
              {analysisNav.map(({ path, label, icon }) => (
                <SidebarLink
                  key={path}
                  to={path ? `/analysis/${analysisId}/${path}` : `/analysis/${analysisId}`}
                  end={path === ''}
                  icon={icon}
                  label={label}
                  collapsed={collapsed}
                  onClick={onNavigate}
                />
              ))}
            </nav>
          </div>
        )}

        <div>
          {!collapsed && <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted/80">Workspace</div>}
          <nav className="space-y-0.5" aria-label="Workspace">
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

      <div className="shrink-0 border-t border-line p-2.5">
        <div className={`flex items-center ${collapsed ? 'flex-col gap-1.5' : 'justify-between gap-2'}`}>
          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-raised hover:text-fg ${collapsed ? 'justify-center' : 'flex-1'}`}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 shrink-0" /> : <Moon className="h-4 w-4 shrink-0" />}
            {!collapsed && <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>}
          </button>
          {collapsed ? (
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-raised hover:text-fg lg:inline-flex"
              aria-label="Expand sidebar"
              title="Expand sidebar ([)"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          ) : (
            <span className="kbd hidden lg:inline-flex" title="Toggle sidebar">[</span>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-full bg-bg">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-1 focus:text-white">Skip to content</a>

      {/* Desktop collapsible sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 border-r border-line transition-[width] duration-200 ease-snappy lg:block ${
          sidebarCollapsed ? 'w-[56px]' : 'w-[228px]'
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
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-line bg-bg/95 px-4 lg:hidden">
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
