import { breakEven, incomeReady, recoupmentSchedule, runSummary, type BreakEven, type RecoupRow, type RunInputs, type RunSummary } from '../calc/income'
import type { ShowTotals } from '../calc/totals'
import type { Ttr } from '../calc/ttr'
import { accountCodes } from '../master/masterText'
import { timeline, type Timeline } from '../lib/timeline'
import type { BudgetLine, Expense, IncomeLine, Performance, Royalty, Settings, Show } from '../lib/types'

export interface ExportData {
  show: Show
  settings: Omit<Settings, 'user_id'>
  t: Timeline
  /** Budgeted lines in department order. */
  lines: BudgetLine[]
  totals: ShowTotals
  ttr: Ttr
  expenses: Expense[]
  performances: Performance[]
  royalties: Royalty[]
  incomeLines: IncomeLine[]
  runInputs: RunInputs
  run: RunSummary | null
  breakEven: BreakEven | null
  schedule: RecoupRow[]
  codes: ReturnType<typeof accountCodes>
  generated: string
}

export function exportData(ctx: {
  show: Show; settings: Omit<Settings, 'user_id'>; lines: BudgetLine[]; totals: ShowTotals; ttr: Ttr; expenses: Expense[]
  performances: Performance[]; royalties: Royalty[]; incomeLines: IncomeLine[]; runInputs: RunInputs
}): ExportData {
  const lines = ctx.lines.filter((l) => l.decision === 'include')
  const ready = incomeReady(ctx.show)
  const run = ready ? runSummary(ctx.runInputs) : null
  return {
    show: ctx.show,
    settings: ctx.settings,
    t: timeline(ctx.show),
    lines,
    totals: ctx.totals,
    ttr: ctx.ttr,
    expenses: ctx.expenses,
    performances: ctx.performances,
    royalties: ctx.royalties,
    incomeLines: ctx.incomeLines,
    runInputs: ctx.runInputs,
    run,
    breakEven: ready ? breakEven(ctx.runInputs) : null,
    schedule: run ? recoupmentSchedule(ctx.runInputs, run.recoupable) : [],
    // Codes follow every line in the show, budgeted or not, so they match the app.
    codes: accountCodes(ctx.lines),
    generated: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
  }
}
