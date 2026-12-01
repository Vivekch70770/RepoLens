import { AlertTriangle, CheckCircle2, Info, Loader2, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useToasts } from '../stores/ui'

export function Spinner({ className = '' }: { className?: string }) {
  return <Loader2 className={`h-4 w-4 animate-spin text-muted ${className}`} aria-label="Loading" />
}

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return <div className="flex items-center justify-center gap-2 py-20 text-muted" role="status"><Spinner /> {label}</div>
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-raised ${className}`} />
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${Math.max(2, value)}%` }} />
    </div>
  )
}

export function Badge({ children, tone = 'neutral', title }: { children: ReactNode; tone?: 'neutral' | 'ok' | 'warn' | 'bad' | 'accent' | 'teal'; title?: string }) {
  const tones = {
    neutral: 'border-line text-muted', ok: 'border-ok/40 text-ok', warn: 'border-warn/40 text-warn', bad: 'border-bad/40 text-bad',
    accent: 'border-accent/40 text-accent', teal: 'border-teal/40 text-teal',
  }
  return <span title={title} className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium leading-none ${tones[tone]}`}>{children}</span>
}

export const EdgeBadge = ({ kind, reason }: { kind: string; reason?: string | null }) =>
  kind === 'verified' ? <Badge tone="ok" title="Resolved from a static import statement">verified</Badge>
    : <Badge tone="warn" title={reason ?? 'Inferred by heuristics'}>inferred</Badge>

export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  )
}

export function Section({ title, action, children, className = '' }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      <header className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </header>
      <div className="p-4">{children}</div>
    </section>
  )
}

export function EmptyState({ title, description, action, icon }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
      {icon && <div className="text-muted">{icon}</div>}
      <h3 className="text-base font-semibold">{title}</h3>
      {description && <p className="max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="mx-auto my-16 max-w-md rounded-lg border border-bad/40 bg-bad/5 p-6 text-center" role="alert">
      <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-bad" />
      <p className="text-sm">{message}</p>
      {onRetry && <button className="btn mt-4" onClick={onRetry}>Try again</button>}
    </div>
  )
}

export function Toaster() {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2" aria-live="polite">
      {toasts.map((t) => {
        const Icon = t.kind === 'error' ? AlertTriangle : t.kind === 'success' ? CheckCircle2 : Info
        const color = t.kind === 'error' ? 'text-bad' : t.kind === 'success' ? 'text-ok' : 'text-accent'
        return (
          <div key={t.id} className="pointer-events-auto card flex items-start gap-2 p-3 shadow-lg" role={t.kind === 'error' ? 'alert' : 'status'}>
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
            <p className="flex-1 text-[13px]">{t.message}</p>
            <button className="text-muted hover:text-fg" onClick={() => dismiss(t.id)} aria-label="Dismiss"><X className="h-4 w-4" /></button>
          </div>
        )
      })}
    </div>
  )
}
