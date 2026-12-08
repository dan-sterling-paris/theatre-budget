import { timeline, type TimelineShow } from '../lib/timeline'
import { pct, rnd } from '../lib/money'
import type { BudgetLine } from '../lib/types'
import { weeklyOnCosts, type OnCostSettings, type WeeklyOnCosts } from './oncosts'

export type LineInputs = Pick<
  BudgetLine,
  | 'pre_qty' | 'pre_rate_pence' | 'pre_x' | 'run_qty' | 'run_rate_pence' | 'run_x'
  | 'wages' | 'holiday' | 'employer_ni' | 'pension' | 'vat_rate'
>

export type CostShow = TimelineShow & { vat_registered: boolean }

/**
 * The parts of a section's cost. They are each rounded to the penny and always add up:
 * pay + holiday + ni + pension + vat = cost.
 */
export interface CostParts {
  /** Qty × Rate × X. */
  pay: number
  holiday: number
  ni: number
  pension: number
  /** VAT the show can't reclaim (only when not VAT registered). */
  vat: number
}

export const PART_KEYS = ['pay', 'holiday', 'ni', 'pension', 'vat'] as const

export interface SectionCost {
  /** Ex-VAT cost: pay + on-costs. */
  net: number
  /** What the show bears after its VAT status: net + vat. */
  cost: number
  parts: CostParts
  /** Wages lines: per-person weekly on-costs at this rate. */
  weekly?: WeeklyOnCosts
}

export interface LineBreakdown {
  preX: number
  pre: SectionCost
  /** Weekly running cost. */
  week: SectionCost
  runningWeeks: number
  /** Each weekly part × running weeks (so these add up too). */
  runningParts: CostParts
  /** Weekly running × running weeks: the sum of runningParts. */
  running: number
  /** Pre-production + running over the whole run. */
  total: number
}

/** Pre-production X for a line: its own value, or (when blank) the rehearsal weeks, so it moves with the timeline. */
export function preX(line: Pick<BudgetLine, 'pre_x'>, show: TimelineShow): number {
  if (line.pre_x !== null && line.pre_x !== undefined) return Number(line.pre_x)
  return timeline(show).rehearsalWeeks
}

const sumParts = (p: CostParts) => p.pay + p.holiday + p.ni + p.pension + p.vat

function section(qty: number, rate: number, x: number, line: LineInputs, s: OnCostSettings, vatRegistered: boolean): SectionCost {
  const pay = rnd(qty * rate * x)
  let holiday = 0
  let ni = 0
  let pension = 0
  let weekly: WeeklyOnCosts | undefined
  if (line.wages && rate > 0) {
    // On-costs are worked out per person per week, then × No × weeks.
    weekly = weeklyOnCosts(rate, s, line)
    holiday = rnd(qty * x * weekly.holiday)
    ni = rnd(qty * x * weekly.employerNi)
    pension = rnd(qty * x * weekly.pension)
  }
  const net = pay + holiday + ni + pension
  const vat = vatRegistered ? 0 : pct(net, line.vat_rate)
  return { net, cost: net + vat, parts: { pay, holiday, ni, pension, vat }, weekly }
}

export function lineBreakdown(line: LineInputs, s: OnCostSettings, show: CostShow): LineBreakdown {
  const px = preX(line, show)
  const pre = section(Number(line.pre_qty), Number(line.pre_rate_pence), px, line, s, show.vat_registered)
  const week = section(Number(line.run_qty), Number(line.run_rate_pence), Number(line.run_x), line, s, show.vat_registered)
  const runningWeeks = timeline(show).runningWeeks
  const runningParts = Object.fromEntries(PART_KEYS.map((k) => [k, rnd(week.parts[k] * runningWeeks)])) as unknown as CostParts
  const running = sumParts(runningParts)
  return { preX: px, pre, week, runningWeeks, runningParts, running, total: pre.cost + running }
}
