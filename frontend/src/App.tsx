import { Suspense, lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { PageLoader } from './components/ui'
import { AnalysisLayout } from './pages/AnalysisLayout'
import { Landing } from './pages/Landing'
import { NotFound } from './pages/NotFound'
import { Overview } from './pages/Overview'

const GraphPage = lazy(() => import('./pages/GraphPage'))
const ExplorerPage = lazy(() => import('./pages/ExplorerPage'))
const DependenciesPage = lazy(() => import('./pages/DependenciesPage'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'))
const HealthPage = lazy(() => import('./pages/HealthPage'))
const ComparePage = lazy(() => import('./pages/ComparePage'))
const HistoryPage = lazy(() => import('./pages/HistoryPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const DocsPage = lazy(() => import('./pages/DocsPage'))

export default function App() {
  return (
    <AppShell>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/analysis/:id" element={<AnalysisLayout />}>
            <Route index element={<Overview />} />
            <Route path="graph" element={<GraphPage />} />
            <Route path="explorer" element={<ExplorerPage />} />
            <Route path="dependencies" element={<DependenciesPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="health" element={<HealthPage />} />
          </Route>
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </AppShell>
  )
}
