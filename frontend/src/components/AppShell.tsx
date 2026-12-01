import { BookOpen, GitCompare, History, Moon, Settings, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useUi } from '../stores/ui'
import { Logo } from './Logo'
import { Toaster } from './ui'

const nav = [
  { to: '/history', label: 'Analyses', icon: History },
  { to: '/compare', label: 'Compare', icon: GitCompare },
  { to: '/docs', label: 'Docs', icon: BookOpen },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function AppShell({ children }: { children: ReactNode }) {
  const { theme, setTheme } = useUi()
  return (
    <div className="flex min-h-full flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-1 focus:text-white">Skip to content</a>
      <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-12 max-w-[1500px] items-center gap-4 px-4">
          <Link to="/" aria-label="RepoLens home"><Logo /></Link>
          <nav className="ml-4 flex items-center gap-1" aria-label="Main">
            {nav.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={({ isActive }) => `btn btn-ghost px-2.5 ${isActive ? 'bg-raised text-fg' : 'text-muted'}`}>
                <Icon className="h-4 w-4" /><span className="hidden sm:inline">{label}</span>
              </NavLink>
            ))}
          </nav>
          <button className="btn btn-ghost ml-auto px-2" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <Toaster />
    </div>
  )
}
