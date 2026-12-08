import { timeline, type TimelineShow } from '../lib/timeline'
import { rnd } from '../lib/money'
import type { BudgetLine } from '../lib/types'
import { weeklyOnCosts, type OnCostSettings, type WeeklyOnCosts } from './oncosts'
import { budgetBasis } from './vat'

export type LineInputs = Pick<
  BudgetLine,
  | 'pre_qty' | 'pre_rate_pence' | 'pre_x' | 'run_qty' | 'run_rate_pence' | 'run_x'
  | 'wages' | 'holiday' | 'employer_ni' | 'pension' | 'vat_rate'
>

export type CostShow = TimelineShow & { vat_registered: boolean }

export interface SectionCost {
  net: number
  /** What the show bears after its VAT status. */
  cost: number
  /** Wages lines: per-person weekly on-costs at this rate. */
  weekly?: WeeklyOnCosts
}

export interface LineBreakdown {
  preX: number
  pre: SectionCost
  /** Weekly running cost. */
  week: SectionCost
  runningWeeks: number
  /** Weekly running × running weeks. */
  running: number
  /** Pre-production + running over the whole run. */
  total: number
}

/** Pre-production X for a line: its own value, or (when blank) the rehearsal weeks, so it moves with the timeline. */
export function preX(line: Pick<BudgetLine, 'pre_x'>, show: TimelineShow): number {
  if (line.pre_x !== null && line.pre_x !== undefined) return Number(line.pre_x)
  return timeline(show).rehearsalWeeks
}

function section(qty: number, rate: number, x: number, line: LineInputs, s: OnCostSettings, vatRegistered: boolean): SectionCost {
  let net: number
  let weekly: WeeklyOnCosts | undefined
  if (line.wages && rate > 0) {
    weekly = weeklyOnCosts(rate, s, line)
    net = rnd(qty * x * weekly.total)
  } else {
    net = rnd(qty * rate * x)
  }
  return { net, cost: budgetBasis(net, line.vat_rate, vatRegistered), weekly }
}

export function lineBreakdown(line: LineInputs, s: OnCostSettings, show: CostShow): LineBreakdown {
  const px = preX(line, show)
  const pre = section(Number(line.pre_qty), Number(line.pre_rate_pence), px, line, s, show.vat_registered)
  const week = section(Number(line.run_qty), Number(line.run_rate_pence), Number(line.run_x), line, s, show.vat_registered)
  const runningWeeks = timeline(show).runningWeeks
  const running = rnd(week.cost * runningWeeks)
  return { preX: px, pre, week, runningWeeks, running, total: pre.cost + running }
}
