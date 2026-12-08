import { PART_KEYS, type CostParts } from '../calc/lineCost'
import type { ShowTotals } from '../calc/totals'
import { formatGBP } from '../lib/money'
import type { Settings } from '../lib/types'
import type { accountCodes } from '../master/masterText'

export type DetailKind = 'line' | 'part' | 'total' | 'subtotal' | 'grand'

/** One row of the line-by-line budget. Money in pence; blank cells are undefined. */
export interface DetailRow {
  kind: DetailKind
  account?: string
  department?: string
  detail: string
  preQty?: number
  preRate?: number
  preX?: number
  pre?: number
  runQty?: number
  runRate?: number
  runX?: number
  weekly?: number
  over?: number
  actual?: number
  remaining?: number
  ttr?: string
  /** For a VAT row: the rate shown in the Rate columns. */
  rateNote?: string
}

/**
 * The line-by-line budget with its working shown, so every column adds up:
 *   Line row:   Qty × Rate × X = Pay
 *   Part rows:  + Holiday pay / Employer's NI / Pension, each as Qty × weekly amount per person × X = Total,
 *               and VAT at its rate on the line's net cost
 *   Total row:  = the line's total (only when there are parts)
 * Department sub-totals and the grand total are sums of the rows above them.
 */
export function detailRows(
  totals: ShowTotals,
  codes: ReturnType<typeof accountCodes>,
  settings: Pick<Settings, 'holiday_pct' | 'employer_ni_pct' | 'ni_weekly_threshold_pence' | 'pension_pct'>,
): DetailRow[] {
  const label: Record<Exclude<keyof CostParts, 'pay'>, (vat: number) => string> = {
    holiday: () => `+ Holiday pay ${settings.holiday_pct}%`,
    ni: () => `+ Employer's NI ${settings.employer_ni_pct}%`,
    pension: () => `+ Pension ${settings.pension_pct}%`,
    vat: (v) => `+ VAT ${v}% (not reclaimable)`,
  }
  const rows: DetailRow[] = []
  let grand = { pre: 0, weekly: 0, over: 0, actual: 0, remaining: 0 }
  for (const dt of totals.departments) {
    const sub = { pre: 0, weekly: 0, over: 0, actual: 0, remaining: 0 }
    for (const l of dt.lines) {
      const ln = l.line
      const on = ln.decision === 'include'
      const { pre, week, runningParts } = l.b
      const hasPre = on && ln.pre_rate_pence > 0
      const hasRun = on && ln.run_rate_pence > 0
      const extras = on ? (PART_KEYS.filter((k) => k !== 'pay' && (pre.parts[k] || week.parts[k] || runningParts[k])) as Exclude<keyof CostParts, 'pay'>[]) : []
      const account = codes.line.get(ln.id)
      rows.push({
        kind: 'line', account, department: dt.department,
        detail: `${ln.name}${on ? '' : ' (not budgeted)'}`,
        preQty: hasPre ? Number(ln.pre_qty) : undefined, preRate: hasPre ? ln.pre_rate_pence : undefined, preX: hasPre ? l.b.preX : undefined,
        pre: on && pre.parts.pay ? pre.parts.pay : undefined,
        runQty: hasRun ? Number(ln.run_qty) : undefined, runRate: hasRun ? ln.run_rate_pence : undefined, runX: hasRun ? Number(ln.run_x) : undefined,
        weekly: on && week.parts.pay ? week.parts.pay : undefined,
        over: on && runningParts.pay ? runningParts.pay : undefined,
        actual: extras.length ? undefined : l.actual || undefined,
        remaining: extras.length ? undefined : l.remaining,
        ttr: on && ln.ttr && l.pre ? `${Math.round(Number(ln.ttr_uk_pct))}%` : '–',
      })
      const perWeek = { holiday: 'holiday', ni: 'employerNi', pension: 'pension' } as const
      for (const k of extras) {
        // On-costs read like any budget line: Qty × (per person, per week) × X = Total.
        const wk = k === 'vat' ? null : perWeek[k]
        const preOn = wk && pre.parts[k] && pre.weekly
        const runOn = wk && week.parts[k] && week.weekly
        rows.push({
          kind: 'part', detail: label[k](ln.vat_rate),
          preQty: preOn ? Number(ln.pre_qty) : undefined, preRate: preOn ? pre.weekly![wk] : undefined, preX: preOn ? l.b.preX : undefined,
          runQty: runOn ? Number(ln.run_qty) : undefined, runRate: runOn ? week.weekly![wk] : undefined, runX: runOn ? Number(ln.run_x) : undefined,
          rateNote: k === 'vat' ? `${ln.vat_rate}%` : undefined,
          pre: pre.parts[k] || undefined, weekly: week.parts[k] || undefined, over: runningParts[k] || undefined,
        })
      }
      if (extras.length) {
        rows.push({
          kind: 'total', detail: `= ${ln.name}`,
          pre: on ? pre.cost : undefined, weekly: on ? week.cost : undefined, over: on ? l.b.running : undefined,
          actual: l.actual || undefined, remaining: l.remaining,
        })
      }
      sub.pre += l.pre
      sub.weekly += l.weekly
      sub.over += on ? l.b.running : 0
      sub.actual += l.actual
      sub.remaining += l.remaining
    }
    rows.push({ kind: 'subtotal', account: codes.dept.get(dt.department), detail: `Sub-total ${dt.department}`, ...sub })
    grand = { pre: grand.pre + sub.pre, weekly: grand.weekly + sub.weekly, over: grand.over + sub.over, actual: grand.actual + sub.actual, remaining: grand.remaining + sub.remaining }
  }
  rows.push({ kind: 'grand', detail: 'TOTAL', ...grand })
  return rows
}

/** Money with pence, so the columns visibly add up. */
export const money = (p: number | undefined) => (p === undefined ? '' : formatGBP(p))
export const qtyText = (n: number | undefined) => (n === undefined ? '' : String(Math.round(n * 100) / 100))
