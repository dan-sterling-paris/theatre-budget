const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' })
const gbpWhole = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 })

/** Format integer pence as £1,234.56 (or £1,235 with whole=true). */
export function formatGBP(pence: number, whole = false): string {
  return (whole ? gbpWhole : gbp).format(pence / 100)
}

/** Parse user input like "£1,234.5" or "1234" into integer pence. Returns null if not a number. */
export function parseGBP(input: string): number | null {
  const cleaned = input.replace(/[£,\s]/g, '')
  if (cleaned === '' || cleaned === '-') return null
  const n = Number(cleaned)
  if (!Number.isFinite(n)) return null
  return Math.round(n * 100)
}

/** Pence to a plain editable string: 123456 -> "1234.56", 120000 -> "1200". */
export function penceToInput(pence: number): string {
  if (!pence) return ''
  return pence % 100 === 0 ? String(pence / 100) : (pence / 100).toFixed(2)
}

export function pct(value: number, percent: number): number {
  return Math.round((value * percent) / 100)
}
