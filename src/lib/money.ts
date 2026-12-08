const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' })
const gbpWhole = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 })

/** Format integer pence as £1,234.56 (or £1,235 with whole=true). */
export function formatGBP(pence: number, whole = false): string {
  // -0 would print as "-£0".
  return (whole ? gbpWhole : gbp).format((pence || 0) / 100)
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

/** Round half away from zero, as Excel's ROUND does, so exports agree to the penny. */
export function rnd(x: number): number {
  return Math.sign(x) * Math.round(Math.abs(x))
}

export function pct(value: number, percent: number): number {
  return rnd((value * percent) / 100)
}
