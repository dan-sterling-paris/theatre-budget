import { useOutletContext } from 'react-router-dom'
import type { BreakEven, RunInputs, RunSummary } from '../../calc/income'
import type { ShowTotals } from '../../calc/totals'
import type { Ttr } from '../../calc/ttr'
import type { BudgetLine, Expense, IncomeLine, Performance, Royalty, Settings, Show } from '../../lib/types'

export interface ShowCtx {
  show: Show
  lines: BudgetLine[]
  expenses: Expense[]
  performances: Performance[]
  royalties: Royalty[]
  incomeLines: IncomeLine[]
  settings: Omit<Settings, 'user_id'>
  totals: ShowTotals
  /** Theatre Tax Relief estimate. */
  ttr: Ttr
  runInputs: RunInputs
  /** Forecast: entered box office + projection for the rest. */
  run: RunSummary | null
  breakEven: BreakEven | null
  quickAdd: (lineId?: string) => void
  enterBoxOffice: (perfId?: string) => void
}

export const useShowCtx = () => useOutletContext<ShowCtx>()

/** Department order follows the master list; company/custom-only departments go last. */
export function orderLines(lines: BudgetLine[]): BudgetLine[] {
  const deptRank = new Map<string, number>()
  for (const l of lines) {
    if (l.source !== 'master') continue
    const r = deptRank.get(l.department)
    if (r === undefined || l.sort_order < r) deptRank.set(l.department, l.sort_order)
  }
  const rank = (d: string) => deptRank.get(d) ?? 1e9
  return [...lines].sort(
    (a, b) =>
      rank(a.department) - rank(b.department) ||
      a.department.localeCompare(b.department) ||
      a.sort_order - b.sort_order ||
      (a.source === 'company' ? 0 : 1) - (b.source === 'company' ? 0 : 1) ||
      a.name.localeCompare(b.name),
  )
}

export function departmentsOf(lines: BudgetLine[]): string[] {
  return [...new Set(orderLines(lines).map((l) => l.department))]
}
