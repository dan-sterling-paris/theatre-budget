import { pct } from '../lib/money'
import type { Settings } from '../lib/types'

export type OnCostSettings = Pick<Settings, 'holiday_pct' | 'employer_ni_pct' | 'ni_weekly_threshold_pence' | 'pension_pct'>

export interface WeeklyOnCosts {
  pay: number
  holiday: number
  employerNi: number
  pension: number
  total: number
}

/**
 * Weekly cost of one person on a weekly fee.
 * - Holiday pay accrues as a % of pay.
 * - Employer's NI is charged on pay + holiday above the weekly secondary threshold.
 * - Pension is a % of pay (simplified: no qualifying-earnings band).
 */
export function weeklyOnCosts(
  weeklyPence: number,
  s: OnCostSettings,
  flags: { holiday: boolean; employer_ni: boolean; pension: boolean },
): WeeklyOnCosts {
  const holiday = flags.holiday ? pct(weeklyPence, s.holiday_pct) : 0
  const niable = weeklyPence + holiday - s.ni_weekly_threshold_pence
  const employerNi = flags.employer_ni && niable > 0 ? pct(niable, s.employer_ni_pct) : 0
  const pension = flags.pension ? pct(weeklyPence, s.pension_pct) : 0
  return { pay: weeklyPence, holiday, employerNi, pension, total: weeklyPence + holiday + employerNi + pension }
}
