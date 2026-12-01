export interface NumericComparison {
  difference: number
  percentChange: number | null
}

export function compareNumericValues(
  a: number | null | undefined,
  b: number | null | undefined,
): NumericComparison | null {
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) return null
  const difference = b - a
  return {
    difference,
    percentChange: a === 0 ? (b === 0 ? 0 : null) : (difference / Math.abs(a)) * 100,
  }
}

export function formatComparisonValue(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value)
    ? '—'
    : new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
}

export function formatSignedValue(value: number): string {
  if (value === 0) return '0'
  return `${value > 0 ? '+' : '−'}${formatComparisonValue(Math.abs(value))}`
}

export function formatPercentChange(value: number | null): string {
  if (value == null) return 'n/a (A is 0)'
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`
}
