import { pct } from '../lib/money'
import { timeline } from '../lib/timeline'
import type { BudgetLine, Expense, Show } from '../lib/types'
import { lineBreakdown, type CostShow, type LineBreakdown } from './lineCost'
import type { OnCostSettings } from './oncosts'
import { expenseBasis } from './vat'

export interface LineTotals { line: BudgetLine; b: LineBreakdown; pre: number; weekly: number; budget: number; actual: number; remaining: number }
export interface DeptTotals { department: string; lines: LineTotals[]; pre: number; weekly: number; budget: number; actual: number; remaining: number }
export interface ShowTotals {
  departments: DeptTotals[]
  /** Pre-production before contingency. */
  preSubtotal: number
  contingency: number
  /** Pre-production including contingency: the amount to recoup. */
  preTotal: number
  weekly: number
  runningWeeks: number
  running: number
  /** Everything over the run: pre-production + contingency + running. */
  total: number
  /** Pre-production + contingency + reserve weeks of running. */
  capitalisation: number
  actual: number
  unallocated: number
  remaining: number
}

export type TotalsShow = CostShow & Pick<Show, 'contingency_pct' | 'reserve_weeks'>

export function showTotals(lines: BudgetLine[], expenses: Expense[], s: OnCostSettings, show: TotalsShow): ShowTotals {
  const spentByLine = new Map<string, number>()
  let unallocated = 0
  for (const e of expenses) {
    const v = expenseBasis(e, show.vat_registered)
    if (e.budget_line_id) spentByLine.set(e.budget_line_id, (spentByLine.get(e.budget_line_id) ?? 0) + v)
    else unallocated += v
  }

  const depts = new Map<string, DeptTotals>()
  for (const line of lines) {
    const actual = spentByLine.get(line.id) ?? 0
    // Lines not budgeted carry no budget, but spend logged against them still counts.
    if (line.decision !== 'include' && actual === 0) continue
    const b = lineBreakdown(line, s, show)
    const on = line.decision === 'include'
    const pre = on ? b.pre.cost : 0
    const weekly = on ? b.week.cost : 0
    const budget = on ? b.total : 0
    let d = depts.get(line.department)
    if (!d) {
      d = { department: line.department, lines: [], pre: 0, weekly: 0, budget: 0, actual: 0, remaining: 0 }
      depts.set(line.department, d)
    }
    d.lines.push({ line, b, pre, weekly, budget, actual, remaining: budget - actual })
    d.pre += pre
    d.weekly += weekly
    d.budget += budget
    d.actual += actual
    d.remaining = d.budget - d.actual
  }

  const departments = [...depts.values()]
  const sum = (f: (d: DeptTotals) => number) => departments.reduce((a, d) => a + f(d), 0)
  const preSubtotal = sum((d) => d.pre)
  const contingency = pct(preSubtotal, show.contingency_pct)
  const preTotal = preSubtotal + contingency
  const weekly = sum((d) => d.weekly)
  const runningWeeks = timeline(show).runningWeeks
  const running = sum((d) => d.lines.reduce((a, l) => a + (l.line.decision === 'include' ? l.b.running : 0), 0))
  const total = preTotal + running
  const capitalisation = preTotal + Math.round(weekly * Number(show.reserve_weeks))
  const actual = sum((d) => d.actual) + unallocated
  return { departments, preSubtotal, contingency, preTotal, weekly, runningWeeks, running, total, capitalisation, actual, unallocated, remaining: total - actual }
}
