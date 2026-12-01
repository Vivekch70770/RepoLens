export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="28" height="28" rx="7" fill="rgb(var(--raised))" stroke="rgb(var(--line))" strokeWidth="1.25" />
      <path d="M10.5 11.5L16 15.5M16 15.5L10.5 21M16 15.5H22" stroke="rgb(var(--teal))" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="10.5" cy="11.5" r="2.1" fill="rgb(var(--accent))" />
      <circle cx="10.5" cy="21" r="2.1" fill="rgb(var(--violet))" />
      <circle cx="16" cy="15.5" r="2.3" fill="rgb(var(--fg))" />
      <circle cx="22" cy="15.5" r="2.2" fill="rgb(var(--teal))" />
    </svg>
  )
}

export function Logo({ size = 24, compact = false }: { size?: number; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold tracking-tight text-fg">
      <LogoMark size={size} />
      {!compact && <span className="text-[14px] font-semibold tracking-tight">RepoLens</span>}
    </span>
  )
}
