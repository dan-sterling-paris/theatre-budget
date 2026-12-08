import { pct } from '../lib/money'
import type { BudgetLine, Expense } from '../lib/types'
import { lineCost } from './lineCost'
import type { OnCostSettings } from './oncosts'
import { expenseBasis } from './vat'

export interface LineTotals { line: BudgetLine; budget: number; actual: number; remaining: number }
export interface DeptTotals { department: string; lines: LineTotals[]; budget: number; actual: number; remaining: number }
export interface ShowTotals {
  departments: DeptTotals[]
  subtotal: number
  contingency: number
  total: number
  actual: number
  /** Spend not linked to any line. */
  unallocated: number
  remaining: number
}

export function showTotals(
  lines: BudgetLine[],
  expenses: Expense[],
  s: OnCostSettings,
  show: { vat_registered: boolean; contingency_pct: number },
): ShowTotals {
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
    // Skipped lines carry no budget, but any spend logged against them still counts.
    if (line.decision !== 'include' && actual === 0) continue
    const budget = line.decision === 'include' ? lineCost(line, s, show.vat_registered) : 0
    let d = depts.get(line.department)
    if (!d) {
      d = { department: line.department, lines: [], budget: 0, actual: 0, remaining: 0 }
      depts.set(line.department, d)
    }
    d.lines.push({ line, budget, actual, remaining: budget - actual })
    d.budget += budget
    d.actual += actual
    d.remaining = d.budget - d.actual
  }

  const departments = [...depts.values()]
  const subtotal = departments.reduce((a, d) => a + d.budget, 0)
  const contingency = pct(subtotal, show.contingency_pct)
  const total = subtotal + contingency
  const actual = departments.reduce((a, d) => a + d.actual, 0) + unallocated
  return { departments, subtotal, contingency, total, actual, unallocated, remaining: total - actual }
}
