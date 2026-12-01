import { AlertTriangle, CheckCircle2, Info, Loader2, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useToasts } from '../stores/ui'

export function Spinner({ className = '' }: { className?: string }) {
  return <Loader2 className={`h-4 w-4 animate-spin text-muted ${className}`} aria-label="Loading" />
}

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-sm text-muted" role="status">
      <Spinner className="h-5 w-5 text-accent" />
      <span>{label}</span>
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-raised/90 ${className}`} />
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <div className="surface-group grid grid-cols-2 divide-x divide-y divide-line md:grid-cols-3 xl:grid-cols-6 xl:divide-y-0">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="space-y-2 p-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3 w-24" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="card space-y-3 p-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-2.5 w-full rounded-full" />
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
        </div>
        <div className="card space-y-3 p-4 lg:col-span-2">
          <Skeleton className="h-4 w-40" />
          <div className="grid gap-2 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function GraphSkeleton() {
  return (
    <div className="card flex h-[calc(100dvh-160px)] min-h-[420px] flex-col overflow-hidden" aria-hidden="true">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-7 w-44" />
        <Skeleton className="ml-auto h-7 w-36" />
      </div>
      <div className="bg-grid-subtle relative flex flex-1 items-center justify-center">
        <div className="flex items-center gap-2 rounded-full border border-line bg-panel px-4 py-2 text-xs text-muted shadow-sm">
          <Spinner className="h-3.5 w-3.5 text-accent" />
          <span>Preparing dependency graph…</span>
        </div>
      </div>
    </div>
  )
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-accent transition-all duration-300 ease-snappy" style={{ width: `${Math.max(2, value)}%` }} />
    </div>
  )
}

export function Badge({ children, tone = 'neutral', title, className = '' }: {
  children: ReactNode
  tone?: 'neutral' | 'ok' | 'warn' | 'bad' | 'accent' | 'teal' | 'violet'
  title?: string
  className?: string
}) {
  const tones = {
    neutral: 'border-line bg-raised/50 text-muted',
    ok: 'border-ok/30 bg-ok/10 text-ok',
    warn: 'border-warn/30 bg-warn/10 text-warn',
    bad: 'border-bad/30 bg-bad/10 text-bad',
    accent: 'border-accent/30 bg-accent/10 text-accent',
    teal: 'border-teal/30 bg-teal/10 text-teal',
    violet: 'border-violet/30 bg-violet/10 text-violet',
  }
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium leading-none ${tones[tone]} ${className}`}>
      {children}
    </span>
  )
}

export const EdgeBadge = ({ kind, reason }: { kind: string; reason?: string | null }) =>
  kind === 'verified'
    ? <Badge tone="ok" title="Resolved from a static import statement">verified</Badge>
    : <Badge tone="warn" title={reason ?? 'Inferred by heuristics'}>inferred</Badge>

export function StatCard({ label, value, hint, icon, accentColor }: {
  label: string; value: ReactNode; hint?: string; icon?: ReactNode; accentColor?: string
}) {
  return (
    <div className="card relative overflow-hidden p-4 transition-colors hover:border-fg/15">
      {accentColor && <span className="absolute inset-x-0 top-0 h-[2px]" style={{ background: accentColor }} />}
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{label}</span>
        {icon && <span className="text-muted/80">{icon}</span>}
      </div>
      <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-fg">{value}</div>
      {hint && <div className="mt-1 truncate text-xs text-muted">{hint}</div>}
    </div>
  )
}

export function Section({ title, subtitle, action, children, className = '', noPadding = false }: {
  title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string; noPadding?: boolean
}) {
  return (
    <section className={`card overflow-hidden ${className}`}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-[13px] font-semibold tracking-tight text-fg">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className={noPadding ? '' : 'p-4'}>{children}</div>
    </section>
  )
}

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
}

export function SegmentedControl<T extends string>({ value, onChange, options, ariaLabel, size = 'sm' }: {
  value: T
  onChange: (value: T) => void
  options: readonly SegmentedOption<T>[]
  ariaLabel: string
  size?: 'xs' | 'sm'
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex items-center rounded-md border border-line bg-bg p-0.5">
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={`inline-flex items-center gap-1.5 rounded-[5px] font-medium transition-all duration-150 ${
              size === 'xs' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
            } ${active ? 'bg-raised text-fg shadow-sm ring-1 ring-line' : 'text-muted hover:text-fg'}`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function ScoreRing({ score, size = 44, stroke = 3.5 }: { score: number | null; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  const pct = score == null ? 0 : Math.max(0, Math.min(100, score))
  const offset = circ - (pct / 100) * circ
  const color = score == null ? 'rgb(var(--muted))'
    : score >= 80 ? 'rgb(var(--ok))'
      : score >= 60 ? 'rgb(var(--accent))'
        : score >= 40 ? 'rgb(var(--warn))'
          : 'rgb(var(--bad))'
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--line))" strokeWidth={stroke} />
        {score != null && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            className="transition-all duration-500 ease-snappy"
          />
        )}
      </svg>
      <span className="absolute font-mono text-[11px] font-semibold tabular-nums text-fg">{score ?? '—'}</span>
    </div>
  )
}

export function EmptyState({ title, description, action, icon }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-16 text-center">
      {icon && <div className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-raised text-muted">{icon}</div>}
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      {description && <p className="max-w-md text-[13px] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-1.5">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="mx-auto my-12 max-w-md rounded-lg border border-bad/30 bg-bad/5 p-6 text-center" role="alert">
      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-bad/30 bg-bad/10 text-bad">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-fg">Something went wrong</h3>
      <p className="mt-1 text-[13px] text-muted">{message}</p>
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
          <div key={t.id} className="pointer-events-auto card flex items-start gap-2.5 p-3 shadow-xl" role={t.kind === 'error' ? 'alert' : 'status'}>
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
            <p className="flex-1 text-[13px] leading-snug">{t.message}</p>
            <button className="text-muted transition-colors hover:text-fg" onClick={() => dismiss(t.id)} aria-label="Dismiss"><X className="h-4 w-4" /></button>
          </div>
        )
      })}
    </div>
  )
}
