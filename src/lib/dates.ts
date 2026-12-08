/** Whole weeks between two ISO dates, rounded up. Null if either is missing. */
export function weeksBetween(from: string | null, to: string | null): number | null {
  if (!from || !to) return null
  const ms = new Date(to).getTime() - new Date(from).getTime()
  if (!Number.isFinite(ms) || ms < 0) return null
  return Math.max(1, Math.ceil((ms / 86400000 + 1) / 7))
}

export const today = () => new Date().toISOString().slice(0, 10)

export function shortDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
