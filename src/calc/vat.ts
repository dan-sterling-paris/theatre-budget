import { pct } from '../lib/money'

/**
 * The cost a show actually bears for an ex-VAT amount.
 * VAT-registered shows reclaim VAT, so they budget net. Unregistered shows budget gross.
 */
export function budgetBasis(netPence: number, vatRate: number, vatRegistered: boolean): number {
  return vatRegistered ? netPence : netPence + pct(netPence, vatRate)
}

/** Split a VAT-inclusive amount into net and VAT. */
export function splitGross(grossPence: number, vatRate: number): { net: number; vat: number } {
  const net = Math.round(grossPence / (1 + vatRate / 100))
  return { net, vat: grossPence - net }
}

/** What an expense counts as against the budget for this show. */
export function expenseBasis(e: { net_pence: number; gross_pence: number }, vatRegistered: boolean): number {
  return vatRegistered ? e.net_pence : e.gross_pence
}
