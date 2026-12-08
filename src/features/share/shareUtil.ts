import { breakEven, incomeReady, recoupmentSchedule, runSummary, type RunInputs } from '../../calc/income'
import { showTotals } from '../../calc/totals'
import { ttrEstimate } from '../../calc/ttr'
import { normLine, normShow } from '../../lib/api'
import { DEFAULT_SETTINGS, type BudgetLine, type Expense, type IncomeLine, type Performance, type Royalty, type Settings, type ShareSections, type Show } from '../../lib/types'
import { orderLines } from '../shows/context'

export const SECTIONS: { key: keyof ShareSections; label: string; hint: string }[] = [
  { key: 'summary', label: 'Summary & top sheet', hint: 'Capitalisation, pre-production and running by department' },
  { key: 'detail', label: 'Line-by-line budget', hint: 'Every line: Qty × Rate × X' },
  { key: 'income', label: 'Income & recoupment', hint: 'Deal, break-even, recoupment schedule, forecast' },
  { key: 'ttr', label: 'Theatre Tax Relief', hint: 'Estimated credit and how it is worked out' },
  { key: 'boxoffice', label: 'Box office', hint: 'Nightly figures entered so far' },
  { key: 'spend', label: 'Spend to date', hint: 'Actuals against budget by department (no suppliers)' },
]

export const DEFAULT_SECTIONS: ShareSections = { summary: true, detail: true, income: true, ttr: true, boxoffice: true, spend: false }

/** 24 random bytes, base64url: 32 characters, not guessable. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function shareUrl(token: string, base = `${location.origin}${location.pathname}`): string {
  return `${base.replace(/#.*$/, '')}#/s/${token}`
}

interface Raw {
  link: { label: string; sections: Partial<ShareSections>; hide_names: boolean }
  show: Show
  settings: Settings | null
  lines: BudgetLine[]
  expenses: Expense[]
  performances: Performance[]
  royalties: Royalty[]
  income_lines: IncomeLine[]
}

/** Turn the RPC payload into the same shapes and figures the owner sees. */
export function sharedView(raw: unknown) {
  const r = raw as Raw
  const show = normShow(r.show)
  const s = r.settings
  const settings: Omit<Settings, 'user_id'> = s
    ? {
        holiday_pct: Number(s.holiday_pct), employer_ni_pct: Number(s.employer_ni_pct), ni_weekly_threshold_pence: Number(s.ni_weekly_threshold_pence),
        pension_pct: Number(s.pension_pct), per_diem_pence: Number(s.per_diem_pence), ttr_rate_pct: Number(s.ttr_rate_pct ?? 40),
        ttr_touring_rate_pct: Number(s.ttr_touring_rate_pct ?? 45), ttr_cap_pct: Number(s.ttr_cap_pct ?? 80),
      }
    : DEFAULT_SETTINGS
  const lines = orderLines((r.lines ?? []).map((l) => normLine({ ...l, notes: null })))
  const expenses = (r.expenses ?? []).map((e) => ({ ...e, net_pence: Number(e.net_pence), vat_pence: Number(e.vat_pence), gross_pence: Number(e.gross_pence), supplier: null, note: null }))
  const performances = (r.performances ?? []).map((p) => ({ ...p, gross_pence: Number(p.gross_pence) }))
  const royalties = (r.royalties ?? []).map((x) => ({ ...x, pct: Number(x.pct) }))
  const incomeLines = (r.income_lines ?? []).map((x) => ({ ...x, amount_pence: Number(x.amount_pence) }))
  const sections: ShareSections = { ...DEFAULT_SECTIONS, spend: false, ...r.link.sections }
  const totals = showTotals(lines, expenses, settings, show)
  const ttr = ttrEstimate(lines, settings, show, performances.length || undefined)
  const runInputs: RunInputs = { show, royalties, otherIncome: incomeLines, preTotal: totals.preTotal, weeklyRunning: totals.weekly, performances, ttrCredit: ttr.towardsRecoup }
  const ready = incomeReady(show)
  const run = ready ? runSummary(runInputs) : null
  return {
    label: r.link.label,
    sections,
    hideNames: r.link.hide_names,
    show, settings, lines, expenses, performances, royalties, incomeLines,
    totals, ttr, runInputs, run,
    breakEven: ready ? breakEven(runInputs) : null,
    schedule: run ? recoupmentSchedule(runInputs, run.recoupable) : [],
  }
}

export type SharedView = ReturnType<typeof sharedView>
