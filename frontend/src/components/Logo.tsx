export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <g stroke="rgb(var(--teal))" strokeWidth="1.6" strokeLinecap="round"><path d="M9 11l5 4M14 15l-5 6M14 15h6" /></g>
      <g fill="rgb(var(--accent))"><circle cx="9" cy="11" r="2.2" /><circle cx="9" cy="21" r="2.2" /><circle cx="14" cy="15" r="2.2" /><circle cx="20" cy="15" r="2.2" fill="rgb(var(--teal))" /></g>
      <circle cx="18" cy="14" r="9" stroke="rgb(var(--fg))" strokeWidth="1.8" />
      <path d="M24.5 20.5l5 5" stroke="rgb(var(--fg))" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold tracking-tight">
      <LogoMark size={size} />
      <span className="text-[15px]">RepoLens</span>
    </span>
  )
}
