import type { BudgetLine } from '../lib/types'
import { weeklyOnCosts, type OnCostSettings, type WeeklyOnCosts } from './oncosts'
import { budgetBasis } from './vat'

export type LineInputs = Pick<
  BudgetLine,
  | 'calc_type' | 'qty' | 'unit_rate_pence' | 'weeks' | 'holiday' | 'employer_ni' | 'pension'
  | 'per_diem_pence' | 'per_diem_days' | 'vat_rate'
>

export interface LineBreakdown {
  /** Ex-VAT cost of the line. */
  net: number
  /** Cost the show bears, after applying its VAT status. */
  cost: number
  /** People lines only: per-person weekly on-costs. */
  weekly?: WeeklyOnCosts
  perDiems?: number
}

export function lineBreakdown(line: LineInputs, s: OnCostSettings, vatRegistered: boolean): LineBreakdown {
  let net: number
  let weekly: WeeklyOnCosts | undefined
  let perDiems: number | undefined
  switch (line.calc_type) {
    case 'fixed':
      net = line.unit_rate_pence
      break
    case 'qty_rate':
      net = Math.round(line.qty * line.unit_rate_pence)
      break
    case 'people': {
      weekly = weeklyOnCosts(line.unit_rate_pence, s, line)
      perDiems = Math.round(line.qty * line.per_diem_pence * line.per_diem_days)
      net = Math.round(line.qty * line.weeks * weekly.total) + perDiems
      break
    }
  }
  return { net, cost: budgetBasis(net, line.vat_rate, vatRegistered), weekly, perDiems }
}

export function lineCost(line: LineInputs, s: OnCostSettings, vatRegistered: boolean): number {
  return lineBreakdown(line, s, vatRegistered).cost
}
