export function pct(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return '—'
  return `${(x * 100).toFixed(digits)}%`
}

export function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return '—'
  return x.toFixed(digits)
}

export function usd(x: number): string {
  if (!Number.isFinite(x)) return '—'
  return x.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
}

export function signedPct(x: number, digits = 2): string {
  const v = pct(x, digits)
  return x > 0 ? `+${v}` : v
}

export function clsx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}
